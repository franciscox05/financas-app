import { t } from '../i18n'
import { useEffect, useMemo, useState } from 'react'
import { useToast } from '../context/toastContext'
import { today } from '../lib/dates'
import { createTransaction, listAccounts, listCategories } from '../lib/db'
import { parseExpenseAmount } from '../lib/expenseInput'
import { createRepayment, listEntries, setEntryForgiveness, setEntryTarget } from '../lib/friendsDb'
import { createSharedEntry, retireDeclinedEntry } from '../lib/linkedDb'
import { isSharedGuardError } from '../lib/linkedLogic'
import { notifyPendingChanged } from '../lib/pendingEvents'
import { balanceOf, coveredBy, forgivenessEntry, openItems, suggestedRepayment } from '../lib/ledgerMath'
import { ptDate } from '../lib/format'
import { defaultCategoryId, giftCategoryId, repaymentGap } from '../lib/repaymentInput'
import { currencySymbol, eur } from '../lib/format'
import { focusRing, inputClass, labelClass } from './ui/styles'
import { errorText } from '../lib/errorText'

// Última categoria usada para a diferença oferecida, por tipo (só conveniência
// deste aparelho; se faltar, giftCategoryId escolhe "Outros Ganhos/Gastos").
const GIFT_CATEGORY_KEY = 'stingy.giftCategory.'
function readGiftCategory(type) {
  try {
    return localStorage.getItem(GIFT_CATEGORY_KEY + type)
  } catch {
    return null
  }
}
function rememberGiftCategory(type, id) {
  try {
    localStorage.setItem(GIFT_CATEGORY_KEY + type, id)
  } catch {
    // sem localStorage: fica só a escolha desta vez
  }
}

const OPTIONS = [
  {
    value: 'bank',
    titleKey: 'sheet.intoYourAccount',
    hintKey: 'sheet.intoYourAccountHint',
  },
  { value: 'offset', titleKey: 'sheet.offset', hintKey: 'sheet.offsetHint' },
]

// `prefill` (opcional) repete os valores de uma devolução contestada.
export default function RepaymentSheet({ friend, balance, entries = [], prefill, onDone, onCancel, onStale }) {
  const toast = useToast()
  const suggestion = suggestedRepayment(balance)
  const kind = prefill?.kind ?? suggestion?.kind
  const [amount, setAmount] = useState(
    prefill
      ? String(prefill.amount).replace('.', ',')
      : suggestion
        ? String(suggestion.amount).replace('.', ',')
        : '',
  )
  const [settlement, setSettlement] = useState(prefill?.settlement ?? 'bank')
  const [note, setNote] = useState(prefill?.note ?? '')
  const [occurredOn, setOccurredOn] = useState(prefill?.occurredOn || today())
  const [accounts, setAccounts] = useState([])
  const [categories, setCategories] = useState([])
  const [loadingLists, setLoadingLists] = useState(true)
  const [listsFailed, setListsFailed] = useState(false)
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  // Dívida que este pagamento paga primeiro ('' = as mais antigas, por ordem).
  const [targetId, setTargetId] = useState('')
  // Com uma dívida escolhida e um valor maior do que ela falta: o que sobra paga as outras
  // dívidas (false) ou fica para quem recebeu, como ganho/gasto (true).
  const [restToGift, setRestToGift] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // O que fazer com a diferença quando o valor não bate certo com o que faltava:
  //  - a mais: 'gift' (fica para quem recebeu: conta como ganho/gasto do mês) ou
  //    'owe' (a diferença fica em dívida no outro sentido);
  //  - a menos: 'forgive' (ficam quites) ou 'owe' (o resto continua em dívida).
  const [gapChoice, setGapChoice] = useState({ extra: 'gift', short: 'owe' })
  const [giftCategory, setGiftCategory] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.all([listAccounts(), listCategories()])
      .then(([accs, cats]) => {
        if (cancelled) return
        setAccounts(accs)
        setCategories(cats)
        setAccountId(accs.find((a) => a.id === prefill?.accountId)?.id ?? accs[0]?.id ?? '')
        setCategoryId(
          cats.find((c) => c.id === prefill?.categoryId)?.id ?? (kind ? defaultCategoryId(cats, kind) : ''),
        )
        const giftType = kind === 'repaid_to_me' ? 'income' : 'expense'
        setGiftCategory(giftCategoryId(cats, giftType, readGiftCategory(giftType)))
      })
      .catch(() => {
        if (!cancelled) setListsFailed(true)
      })
      .finally(() => {
        if (!cancelled) setLoadingLists(false)
      })
    return () => {
      cancelled = true
    }
  }, [kind, prefill])

  const type = kind === 'repaid_to_me' ? 'income' : 'expense'
  // A devolução na conta conta sempre como "Recebido de volta"/"Pagaste a amigos" no Balanço,
  // por isso só se oferece a categoria de empréstimos (se existir); com uma categoria normal
  // contava como ganho ou gasto e a ficha e o Balanço deixavam de bater.
  const categoryOptions = useMemo(() => {
    return categories.filter((c) => c.type === type && c.is_lending)
  }, [categories, type])
  const giftOptions = useMemo(
    () => categories.filter((c) => c.type === type && !c.is_lending),
    [categories, type],
  )

  if (!kind) return null

  const shared = friend.status === 'connected'
  const parsed = parseExpenseAmount(amount)
  // Só faz sentido comparar com o saldo quando a devolução vai no sentido dele
  // (uma devolução contestada reenviada pode ir no sentido contrário).
  // O que este dinheiro paga, coisa a coisa (das mais antigas, ou a que escolheres primeiro),
  // para se ver "Pia do cão 6,20 € + … e sobram 13,10 €" em vez de só um saldo.
  const open = openItems(entries)
  // Só dívidas verdadeiras podem ser escolhidas (não o crédito de um pagamento a mais).
  const debtItems = (kind === 'repaid_to_me' ? open.owesMe : open.iOwe).filter(
    (i) => i.entry.kind === 'paid_for_them' || i.entry.kind === 'paid_for_me',
  )
  const chosen = debtItems.find((i) => i.entry.id === targetId)
  const ordered = chosen ? [chosen, ...(kind === 'repaid_to_me' ? open.owesMe : open.iOwe).filter((i) => i !== chosen)] : kind === 'repaid_to_me' ? open.owesMe : open.iOwe
  // Com uma dívida escolhida, "o que faltava" é o dessa dívida quando se paga a menos ou
  // quando o que sobra fica como ganho; senão é o saldo todo.
  const EPS = 0.005
  const chosenLeft = chosen ? chosen.left : 0
  const otherDebtsExist = Boolean(chosen) && Math.abs(balance) > chosenLeft + EPS
  const exceedsChosen = Boolean(chosen) && parsed !== null && parsed > chosenLeft + EPS
  const showRestChoice = otherDebtsExist && exceedsChosen
  const forcedGift = showRestChoice && restToGift
  const gapBase = chosen && (forcedGift || (parsed !== null && parsed <= chosenLeft + EPS)) ? chosenLeft : balance
  const gap = parsed === null || suggestion?.kind !== kind ? null : repaymentGap(gapBase, parsed)
  const extra = gap?.extra ?? 0
  const short = gap?.short ?? 0
  const covered = gap && parsed > 0 ? coveredBy(ordered, forcedGift ? Math.min(parsed, chosenLeft) : parsed) : null
  const giftNow = forcedGift || (extra > 0 && gapChoice.extra === 'gift')
  const forgiveNow = short > 0 && gapChoice.short === 'forgive'
  // Oferta com dinheiro numa conta precisa de uma categoria de ganho/gasto normal.
  const giftBlocked = giftNow && settlement === 'bank' && !loadingLists && !giftCategory

  let bankProblem = ''
  if (!loadingLists) {
    if (listsFailed) bankProblem = t('sheet.accountsFailed')
    else if (accounts.length === 0) bankProblem = t('sheet.noAccounts')
    else if (categoryOptions.length === 0) {
      // Sem categoria de empréstimos/devoluções, a devolução ia para uma categoria normal e
      // contava como ganho/gasto (e duas vezes no caso de pagares a um amigo).
      bankProblem = t('sheet.noLendingCategory')
    }
  }
  const bankBlocked = settlement === 'bank' && (loadingLists || bankProblem !== '')

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    if (parsed === null) {
      setError(t('qe.err.amount'))
      return
    }
    // A nota é opcional: sem ela fica "Devolução de/a <nome>".
    const finalNote = note.trim() || t(kind === 'repaid_to_me' ? 'sheet.repaymentDefaultIn' : 'sheet.repaymentDefaultOut', { name: friend.name })
    if (bankBlocked) {
      setError(bankProblem || t('sheet.loadingAccounts'))
      return
    }
    if (giftBlocked) {
      setError(t('gap.noGiftCategory'))
      return
    }
    setSaving(true)
    setError('')
    try {
      // O saldo pode ter mudado noutro ecrã ou separador desde que abriste esta folha: com o
      // valor antigo a oferta e o que sobra ficavam errados. Se mudou, recarrega e pede de novo.
      const fresh = await listEntries(friend.id).catch(() => null)
      if (fresh && Math.round(balanceOf(fresh) * 100) !== Math.round(balance * 100)) {
        onStale?.()
        setError(t('pay.stale'))
        setSaving(false)
        return
      }
      // Com oferta, a devolução fica pelo que faltava e o resto é registado à parte
      // como ganho/gasto normal (ex.: a avó deu 25 € por 22,97 €: 22,97 € são
      // devolução, 2,03 € são um ganho teu na categoria escolhida).
      const repaymentAmount = giftNow ? gap.owed : parsed
      const fields = {
        friendId: friend.id,
        kind,
        amount: repaymentAmount,
        note: finalNote,
        occurredOn: occurredOn || today(),
        settlement,
        accountId: settlement === 'bank' ? accountId : null,
        categoryId: settlement === 'bank' ? categoryId : null,
      }
      const target = chosen ? chosen.entry.id : null
      let successMessage
      if (shared) {
        const entryId = await createSharedEntry(fields)
        notifyPendingChanged()
        if (target && entryId) {
          await setEntryTarget(entryId, target).catch((err) => toast.error(t('pay.targetFailed', { msg: errorText(err) })))
        }
        if (prefill?.id) {
          await retireDeclinedEntry(prefill.id).catch((err) => {
            toast.error(
              t('sheet.resentButOld', { msg: errorText(err) }),
            )
          })
        }
        successMessage = t('sheet.sentToConfirm', { name: friend.name })
      } else {
        await createRepayment({ ...fields, targetEntryId: target })
        successMessage = t('sheet.repaymentSaved')
      }

      if (giftNow && settlement === 'bank') {
        try {
          await createTransaction({
            amount: extra,
            type,
            accountId,
            categoryId: giftCategory,
            occurredOn: occurredOn || today(),
            note: t(kind === 'repaid_to_me' ? 'gap.giftNoteIn' : 'gap.giftNoteOut', {
              name: friend.name,
              note: finalNote,
            }),
          })
          rememberGiftCategory(type, giftCategory)
          successMessage += t(kind === 'repaid_to_me' ? 'gap.giftSavedIn' : 'gap.giftSavedOut', { value: eur(extra) })
        } catch {
          toast.error(t('gap.giftFailed', { value: eur(extra) }))
        }
      } else if (forgiveNow && !giftNow) {
        // Dívida perdoada: só zera a ficha do amigo, não mexe em nenhuma conta. Perdoar (amigo
        // local) conta nos totais do mês (isForgiveness). Com uma dívida escolhida, perdoa-se só
        // o que falta dessa dívida (e fica ligado a ela). Ficar com a diferença (oferta) não
        // precisa de entrada nenhuma: a devolução já ficou só pelo que faltava.
        const partial = Boolean(chosen)
        const forgive = partial ? { kind, amount: gap.short } : forgivenessEntry(kind, balance, parsed)
        if (forgive) {
          const forgiveFields = {
            friendId: friend.id,
            kind: forgive.kind,
            amount: forgive.amount,
            note: t('sheet.forgiveNote', { note: finalNote }),
            occurredOn: occurredOn || today(),
            settlement: 'offset',
            accountId: null,
            categoryId: null,
          }
          try {
            if (shared) {
              // Amigo ligado: o movimento é partilhado; a marca de perdão e a dívida escolhida
              // passam-se às duas pontas por funções do servidor.
              const forgiveId = await createSharedEntry(forgiveFields)
              if (forgiveId) {
                await setEntryForgiveness(forgiveId)
                if (partial) await setEntryTarget(forgiveId, chosen.entry.id)
              }
              notifyPendingChanged()
            } else await createRepayment({ ...forgiveFields, isForgiveness: true, targetEntryId: partial ? chosen.entry.id : null })
            successMessage += t('sheet.forgiven', { value: eur(forgive.amount) })
          } catch {
            toast.error(t('sheet.forgiveFailed'))
          }
        }
      }
      toast.success(successMessage)
      onDone()
    } catch (err) {
      // Os erros do servidor já vêm em português e prontos para mostrar.
      if (isSharedGuardError(err)) onStale?.()
      setError(
        shared || isSharedGuardError(err) || err.message === t('sheet.pickAccountCategory')
          ? errorText(err)
          : t('sheet.saveRetry'),
      )
      setSaving(false)
    }
  }

  const title = kind === 'repaid_to_me' ? t('sheet.theyRepaid', { name: friend.name }) : t('sheet.iRepaid', { name: friend.name })

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={title}
      // Sem caixa própria: abre dentro de uma folha (Modal) na página do amigo.
      className="space-y-4"
    >
      <h3 className="pr-10 text-[1.375rem] leading-tight font-bold tracking-tight text-label">{title}</h3>

      <div>
        <label htmlFor="repayment-amount" className={labelClass}>
          {t('common.amountIn', { symbol: currencySymbol() })}
        </label>
        <input
          id="repayment-amount"
          type="text"
          inputMode="decimal"
          placeholder={t('common.amountExample')}
          autoComplete="off"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-describedby={extra > 0 || short > 0 ? 'repayment-gap' : undefined}
          className={inputClass}
        />
        {debtItems.length > 1 && gap && (
          <label className="mt-2 block text-[0.8125rem] font-medium text-label-2">
            {t('pay.chooseDebt')}
            <select
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className={`${inputClass} mt-1`}
            >
              <option value="">{t('pay.oldestFirst')}</option>
              {debtItems.map((i) => (
                <option key={i.entry.id} value={i.entry.id}>
                  {`${i.entry.note || t('pay.noNote')} · ${ptDate(i.entry.occurred_on)} · ${t('pay.left', { value: eur(i.left) })}`}
                </option>
              ))}
            </select>
          </label>
        )}
        {covered && covered.lines.length > 0 && (
          <div className="mt-2 rounded-control bg-fill p-3">
            <p className="mb-1.5 text-[0.8125rem] font-medium text-label-2">{t('pay.covers')}</p>
            <ul className="space-y-1">
              {covered.lines.map(({ entry, paid, left }) => (
                <li key={entry.id} className="flex items-baseline justify-between gap-3 text-[0.875rem]">
                  <span className="min-w-0 truncate text-label">
                    {entry.note || t('pay.noNote')} <span className="text-label-2">· {ptDate(entry.occurred_on)}</span>
                  </span>
                  <span className="amount shrink-0 text-label">
                    {paid < left ? t('pay.partial', { paid: eur(paid), left: eur(left) }) : eur(paid)}
                  </span>
                </li>
              ))}
              {covered.extra > 0 && (
                <li className="flex items-baseline justify-between gap-3 border-t-[0.5px] border-separator pt-1 text-[0.875rem]">
                  <span className="text-label-2">{t('pay.extra')}</span>
                  <span className="amount shrink-0 font-semibold text-positive">{eur(covered.extra)}</span>
                </li>
              )}
            </ul>
          </div>
        )}
        {showRestChoice && (
          <GapChoice
            id="repayment-rest"
            text={t('pay.restText', { value: eur(parsed - chosenLeft) })}
            value={restToGift ? 'gift' : 'others'}
            onChange={(v) => setRestToGift(v === 'gift')}
            options={[
              { value: 'others', title: t('pay.restOthers'), hint: t('pay.restOthersHint') },
              {
                value: 'gift',
                title: t(kind === 'repaid_to_me' ? 'gap.keepIn' : 'gap.keepOut'),
                hint: t(
                  settlement !== 'bank'
                    ? 'gap.keepHintOffset'
                    : kind === 'repaid_to_me'
                      ? 'gap.keepHintBankIn'
                      : 'gap.keepHintBankOut',
                ),
              },
            ]}
          />
        )}
        {extra > 0 && !forcedGift && (
          <GapChoice
            id="repayment-gap"
            text={t(kind === 'repaid_to_me' ? 'gap.extraIn' : 'gap.extraOut', { value: eur(extra), name: friend.name })}
            value={gapChoice.extra}
            onChange={(v) => setGapChoice((g) => ({ ...g, extra: v }))}
            options={[
              {
                value: 'gift',
                title: t(kind === 'repaid_to_me' ? 'gap.keepIn' : 'gap.keepOut'),
                hint: t(
                  settlement !== 'bank'
                    ? 'gap.keepHintOffset'
                    : kind === 'repaid_to_me'
                      ? 'gap.keepHintBankIn'
                      : 'gap.keepHintBankOut',
                ),
              },
              {
                value: 'owe',
                title: t(kind === 'repaid_to_me' ? 'gap.oweIn' : 'gap.oweOut', { value: eur(extra), name: friend.name }),
                hint: t('gap.oweHint'),
              },
            ]}
          />
        )}
        {short > 0 && (
          <GapChoice
            id="repayment-gap"
            text={t('gap.short', { value: eur(short) })}
            value={gapChoice.short}
            onChange={(v) => setGapChoice((g) => ({ ...g, short: v }))}
            options={[
              { value: 'owe', title: t('gap.shortOwe', { value: eur(short) }), hint: t('gap.oweHint') },
              { value: 'forgive', title: t('sheet.forgive'), hint: t('gap.forgiveHint') },
            ]}
          />
        )}
      </div>

      <fieldset className="space-y-2">
        <legend className={labelClass}>{t('sheet.howPaid')}</legend>
        {OPTIONS.map((opt) => (
          <label
            key={opt.value}
            className="flex min-h-14 cursor-pointer items-start gap-3 rounded-control border border-separator px-3 py-2.5 transition-colors duration-150 ease-out has-[:checked]:border-accent has-[:checked]:bg-accent/10 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-accent motion-reduce:transition-none"
          >
            <input
              type="radio"
              name="repayment-settlement"
              value={opt.value}
              checked={settlement === opt.value}
              onChange={() => setSettlement(opt.value)}
              className="mt-1 size-4 accent-accent"
            />
            <span>
              <span className="block font-medium text-label">{t(opt.value === 'bank' && kind === 'repaid_to_them' ? 'sheet.outOfYourAccount' : opt.titleKey)}</span>
              <span className="block text-sm text-label-2">{t(opt.hintKey)}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {settlement === 'bank' && bankProblem && (
        <p role="alert" className="text-sm text-negative">
          {bankProblem}
        </p>
      )}

      {settlement === 'bank' && !loadingLists && !bankProblem && (
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label htmlFor="repayment-account" className={labelClass}>
              {t('common.account')}
            </label>
            <select
              id="repayment-account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className={inputClass}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className={`min-w-0 ${categoryOptions.length <= 1 ? 'hidden' : ''}`}>
            <label htmlFor="repayment-category" className={labelClass}>
              {t('common.category')}
            </label>
            <select
              id="repayment-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className={inputClass}
            >
              {categoryOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {giftNow && settlement === 'bank' && !loadingLists && (
        <div>
          <label htmlFor="repayment-gift-category" className={labelClass}>
            {t(kind === 'repaid_to_me' ? 'gap.giftCategoryIn' : 'gap.giftCategoryOut', { value: eur(extra) })}
          </label>
          <select
            id="repayment-gift-category"
            value={giftCategory}
            onChange={(e) => setGiftCategory(e.target.value)}
            className={inputClass}
          >
            {giftOptions.length === 0 && <option value="">{t('gap.noGiftCategory')}</option>}
            {giftOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label htmlFor="repayment-note" className={labelClass}>
          {t('common.note')}
        </label>
        <input
          id="repayment-note"
          type="text"
          autoComplete="off"
          placeholder={t('sheet.repaymentPlaceholder')}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="repayment-date" className={labelClass}>
          {t('common.date')}
        </label>
        <input
          id="repayment-date"
          type="date"
          value={occurredOn}
          onChange={(e) => setOccurredOn(e.target.value)}
          className={inputClass}
        />
      </div>

      {error && (
        <p role="alert" className="text-sm text-negative">
          {error}
        </p>
      )}

      <div className="flex gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className={`min-h-11 flex-1 rounded-control border border-separator font-medium text-label transition duration-150 ease-out hover:bg-fill active:scale-[0.98] disabled:opacity-50 motion-reduce:transition-none motion-reduce:active:scale-100 ${focusRing}`}
        >
          {t('common.cancel')}
        </button>
        <button
          type="submit"
          disabled={saving || bankBlocked || giftBlocked}
          className={`min-h-11 flex-1 rounded-control bg-accent-fill font-medium text-white transition duration-150 ease-out active:scale-[0.98] disabled:opacity-50 motion-reduce:transition-none motion-reduce:active:scale-100 ${focusRing}`}
        >
          {saving ? t('common.saving') : shared ? t('sheet.sendToConfirm') : t('common.save')}
        </button>
      </div>
    </form>
  )
}

// Escolha do que fazer com a diferença (a mais ou a menos), no mesmo estilo
// das opções "Como foi pago?".
function GapChoice({ id, text, value, onChange, options }) {
  return (
    <fieldset id={id} className="mt-2 space-y-2">
      <legend className="mb-1.5 text-sm text-label-2">{text}</legend>
      {options.map((opt) => (
        <label
          key={opt.value}
          className="flex min-h-12 cursor-pointer items-start gap-3 rounded-control border border-separator px-3 py-2 transition-colors duration-150 ease-out has-[:checked]:border-accent has-[:checked]:bg-accent/10 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-accent motion-reduce:transition-none"
        >
          <input
            type="radio"
            name={id + '-choice'}
            value={opt.value}
            checked={value === opt.value}
            onChange={() => onChange(opt.value)}
            className="mt-1 size-4 accent-accent"
          />
          <span>
            <span className="block text-[0.9375rem] font-medium text-label">{opt.title}</span>
            <span className="block text-sm text-label-2">{opt.hint}</span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}
