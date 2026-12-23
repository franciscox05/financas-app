import { t } from '../i18n'
import { useEffect, useMemo, useState } from 'react'
import { useToast } from '../context/toastContext'
import { today } from '../lib/dates'
import { ensureLendingCategory, listAccounts, listCategories } from '../lib/db'
import { defaultAccountId, rememberAccount } from '../lib/defaultAccount'
import { parseExpenseAmount } from '../lib/expenseInput'
import { listEntries, saveFriendEntry } from '../lib/friendsDb'
import { isSharedGuardError, theirPendingRepayments } from '../lib/linkedLogic'
import { notifyPendingChanged } from '../lib/pendingEvents'
import { balanceOf, coveredBy, openItems, suggestedRepayment } from '../lib/ledgerMath'
import { defaultLendingCategoryId, giftCategoryId, repaymentGap } from '../lib/repaymentInput'
import { createSaveOnce } from '../lib/saveOnce'
import { currencySymbol, eur, ptDate, shortDate } from '../lib/format'
import { settlementOptions } from '../lib/settlementOptions'
import AmountInput from './ui/AmountInput'
import ChoiceList from './ui/ChoiceList'
import Field, { FieldError } from './ui/Field'
import SheetTitle from './ui/SheetTitle'
import { inputClass, primaryButton, textButton } from './ui/styles'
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

// Só dívidas verdadeiras podem ser escolhidas (não o crédito de um pagamento a mais).
function openDebts(entries, kind) {
  const open = openItems(entries)
  return (kind === 'repaid_to_me' ? open.owesMe : open.iOwe).filter(
    (i) => i.entry.kind === 'paid_for_them' || i.entry.kind === 'paid_for_me',
  )
}

// `prefill` (opcional) repete os valores de uma devolução contestada. `initialTargetId` (opcional) é a
// dívida que se quer pagar (ao vir do detalhe de um registo). `onSeeEntry` (opcional) mostra na ficha a
// devolução que o amigo já registou.
export default function RepaymentSheet({
  friend,
  balance,
  entries = [],
  prefill,
  initialTargetId,
  onDone,
  onStale,
  onSeeEntry,
}) {
  const toast = useToast()
  const suggestion = suggestedRepayment(balance)
  const kind = prefill?.kind ?? suggestion?.kind
  // Dívida que este pagamento paga primeiro ('' = as mais antigas, por ordem).
  const [targetId, setTargetId] = useState(() =>
    !prefill && kind && openDebts(entries, kind).some((i) => i.entry.id === initialTargetId) ? initialTargetId : '',
  )
  const [amount, setAmount] = useState(() => (prefill ? Number(prefill.amount).toFixed(2) : amountFor(targetId)))
  const [amountTouched, setAmountTouched] = useState(Boolean(prefill))
  const [settlement, setSettlement] = useState(prefill?.settlement ?? 'bank')
  // A nota é o nome com que a devolução aparece: vem preenchida e pode mudar-se, mas não ficar vazia.
  const [note, setNote] = useState(
    prefill?.note || t(kind === 'repaid_to_them' ? 'sheet.repaymentDefaultOut' : 'sheet.repaymentDefaultIn', { name: friend.name }),
  )
  const [occurredOn, setOccurredOn] = useState(prefill?.occurredOn || today())
  const [accounts, setAccounts] = useState([])
  const [categories, setCategories] = useState([])
  const [loadingLists, setLoadingLists] = useState(true)
  const [listsFailed, setListsFailed] = useState(false)
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  // Com uma dívida escolhida e um valor maior do que ela falta: o que sobra paga as outras
  // dívidas (false) ou fica para quem recebeu, como ganho/gasto (true).
  const [restToGift, setRestToGift] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveOnce] = useState(createSaveOnce)
  const [error, setError] = useState(null) // { field, text }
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
        const giftType = kind === 'repaid_to_me' ? 'income' : 'expense'
        setAccountId(defaultAccountId(accs, giftType, prefill?.accountId))
        setCategoryId(defaultLendingCategoryId(cats, giftType, prefill?.categoryId))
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

  // O que falta da dívida escolhida, ou o saldo todo. Nunca mais do que o saldo.
  function amountFor(id) {
    if (!suggestion) return ''
    const left = openDebts(entries, suggestion.kind).find((i) => i.entry.id === id)?.left
    return Math.min(left ?? suggestion.amount, suggestion.amount).toFixed(2)
  }

  // Escolher a dívida acerta o valor, a não ser que já o tenhas escrito à mão.
  function chooseDebt(id) {
    setTargetId(id)
    if (!amountTouched) setAmount(amountFor(id))
  }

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
  // O amigo já registou uma devolução destas: registar outra contava o pagamento a dobrar.
  const theirs = shared && !prefill ? theirPendingRepayments(entries, kind)[0] : null
  const parsed = parseExpenseAmount(amount)
  // Só faz sentido comparar com o saldo quando a devolução vai no sentido dele
  // (uma devolução contestada reenviada pode ir no sentido contrário).
  // O que este dinheiro paga, coisa a coisa (das mais antigas, ou a que escolheres primeiro),
  // para se ver "Pia do cão 6,20 € + … e sobram 13,10 €" em vez de só um saldo.
  const open = openItems(entries)
  const debtItems = openDebts(entries, kind)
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
  // Com uma dívida escolhida e paga por inteiro, o que falta das outras não é pergunta para agora.
  const short = showRestChoice ? 0 : (gap?.short ?? 0)
  const covered = gap && parsed > 0 ? coveredBy(ordered, forcedGift ? Math.min(parsed, chosenLeft) : parsed) : null
  const giftNow = forcedGift || (extra > 0 && gapChoice.extra === 'gift')
  const forgiveNow = short > 0 && gapChoice.short === 'forgive'
  // Oferta com dinheiro numa conta precisa de uma categoria de ganho/gasto normal.
  const giftBlocked = giftNow && settlement === 'bank' && !loadingLists && !giftCategory

  let bankProblem = ''
  if (!loadingLists) {
    if (listsFailed) bankProblem = t('sheet.accountsFailed')
    else if (accounts.length === 0) bankProblem = t('sheet.noAccounts')
  }
  const bankBlocked = settlement === 'bank' && (loadingLists || bankProblem !== '')

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    if (parsed === null) {
      setError({ field: 'amount', text: t('qe.err.amount') })
      return
    }
    const finalNote = note.trim()
    if (!finalNote) {
      setError({ field: 'note', text: t('qe.err.note') })
      return
    }
    if (bankBlocked) {
      setError({ field: 'form', text: bankProblem || t('sheet.loadingAccounts') })
      return
    }
    if (giftBlocked) {
      setError({ field: 'form', text: t('gap.noGiftCategory') })
      return
    }
    setSaving(true)
    setError(null)
    try {
      // O saldo pode ter mudado noutro ecrã ou separador desde que abriste esta folha: com o
      // valor antigo a oferta e o que sobra ficavam errados. Se mudou, recarrega e pede de novo.
      const fresh = await listEntries(friend.id).catch(() => null)
      if (fresh && Math.round(balanceOf(fresh) * 100) !== Math.round(balance * 100)) {
        onStale?.()
        setError({ field: 'form', text: t('pay.stale') })
        setSaving(false)
        return
      }
      // Com oferta, a devolução fica pelo que faltava e o resto é registado à parte como ganho/gasto
      // normal (ex.: a avó deu 25 € por 22,97 €: 22,97 € são devolução, 2,03 € são um ganho teu na
      // categoria escolhida).
      const byBank = settlement === 'bank'
      // Sem dinheiro numa conta, ficar com a diferença não precisa de mais nada: a devolução já fica
      // só pelo que faltava.
      const withGift = giftNow && byBank
      // Dívida perdoada: só zera a ficha do amigo, não mexe em nenhuma conta, e conta nos totais do mês.
      // Com uma dívida escolhida, perdoa-se só o que falta dessa (e fica ligado a ela).
      const withForgive = forgiveNow && !giftNow
      const target = chosen?.entry.id
      const entry = {
        friendId: friend.id,
        kind,
        amount: giftNow ? gap.owed : parsed,
        note: finalNote,
        occurredOn: occurredOn || today(),
        settlement,
        ...(byBank && {
          accountId,
          // Sempre uma categoria de empréstimos/devoluções (se faltar, é criada): noutra, a
          // devolução contava como ganho ou gasto do mês.
          categoryId: categoryId || (await ensureLendingCategory(type)).id,
        }),
        targetId: target,
        gift: withGift
          ? {
              amount: extra,
              category_id: giftCategory,
              note: t(kind === 'repaid_to_me' ? 'gap.giftNoteIn' : 'gap.giftNoteOut', { name: friend.name, note: finalNote }),
            }
          : undefined,
        forgive: withForgive
          ? { amount: gap.short, note: t('sheet.forgiveNote', { note: finalNote }), target_id: target }
          : undefined,
        replacesId: prefill?.id,
      }
      // O mesmo pedido é o que tem o mesmo formulário: o saldo e as dívidas em aberto podem já ter sido
      // atualizados por uma primeira tentativa que afinal chegou ao servidor.
      const form = { amount, finalNote, occurredOn, settlement, accountId, categoryId, targetId, restToGift, gapChoice, giftCategory }
      await saveOnce(form, (id) => saveFriendEntry({ ...entry, id }))

      if (shared) notifyPendingChanged()
      if (byBank) rememberAccount(type, accountId)
      if (withGift) rememberGiftCategory(type, giftCategory)
      toast.success(
        [
          shared ? t('sheet.sentToConfirm', { name: friend.name }) : t('sheet.repaymentSaved'),
          withGift && t(kind === 'repaid_to_me' ? 'gap.giftSavedIn' : 'gap.giftSavedOut', { value: eur(extra) }),
          withForgive && t('sheet.forgiven', { value: eur(gap.short) }),
        ]
          .filter(Boolean)
          .join(''),
      )
      onDone()
    } catch (err) {
      if (isSharedGuardError(err)) onStale?.()
      setError({ field: 'form', text: errorText(err) })
      setSaving(false)
    }
  }

  const errorIn = (field) => (error?.field === field ? error.text : '')
  const incoming = kind === 'repaid_to_me'
  // Ficar com o que veio a mais, em vez de o descontar noutra dívida ou de o ficar a dever.
  const keepOption = {
    value: 'gift',
    title: t(incoming ? 'gap.keepIn' : 'gap.keepOut'),
    hint: t(settlement !== 'bank' ? 'gap.keepHintOffset' : incoming ? 'gap.keepHintBankIn' : 'gap.keepHintBankOut'),
  }
  const title = kind === 'repaid_to_me' ? t('sheet.theyRepaid', { name: friend.name }) : t('sheet.iRepaid', { name: friend.name })

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={title}
      // Sem caixa própria: abre dentro de uma folha (Modal) na página do amigo.
      className="space-y-4"
    >
      <SheetTitle>{title}</SheetTitle>

      {theirs && (
        <div className="rounded-control bg-warning/10 px-3 pt-2.5">
          <p className="text-sm leading-snug text-label">
            {t('dup.theirs', { name: friend.name, value: eur(theirs.amount), date: shortDate(theirs.occurred_on) })}
          </p>
          {onSeeEntry && (
            <button type="button" onClick={() => onSeeEntry(theirs)} className={textButton}>
              {t('dup.see')}
            </button>
          )}
        </div>
      )}

      <div className="space-y-3">
        <Field id="repayment-amount" label={t('common.amountIn', { symbol: currencySymbol() })} error={errorIn('amount')}>
          <AmountInput
            id="repayment-amount"
            placeholder={t('common.amountPh')}
            value={amount}
            onChange={(v) => {
              setAmount(v)
              setAmountTouched(true)
            }}
            aria-invalid={Boolean(errorIn('amount'))}
            aria-describedby={errorIn('amount') ? 'repayment-amount-error' : extra > 0 || short > 0 ? 'repayment-gap' : undefined}
            className={inputClass}
          />
        </Field>
        {debtItems.length > 1 && gap && (
          <Field id="repayment-debt" label={t('pay.chooseDebt')}>
            <select id="repayment-debt" value={targetId} onChange={(e) => chooseDebt(e.target.value)} className={inputClass}>
              <option value="">{t('pay.oldestFirst')}</option>
              {debtItems.map((i) => (
                <option key={i.entry.id} value={i.entry.id}>
                  {`${i.entry.note || t('pay.noNote')} · ${ptDate(i.entry.occurred_on)} · ${t('pay.left', { value: eur(i.left) })}`}
                </option>
              ))}
            </select>
          </Field>
        )}
        {covered && covered.lines.length > 0 && (
          <div className="rounded-control bg-fill p-3">
            <p className="mb-1.5 text-xs font-medium text-label-2">{t('pay.covers')}</p>
            <ul className="space-y-1">
              {covered.lines.map(({ entry, paid, left }) => (
                <li key={entry.id} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate text-label">
                    {entry.note || t('pay.noNote')} <span className="text-label-2">· {ptDate(entry.occurred_on)}</span>
                  </span>
                  <span className="amount shrink-0 text-label">
                    {paid < left ? t('pay.partial', { paid: eur(paid), left: eur(left) }) : eur(paid)}
                  </span>
                </li>
              ))}
              {covered.extra > 0 && (
                <li className="flex items-baseline justify-between gap-3 border-t-[0.5px] border-separator pt-1 text-sm">
                  <span className="text-label-2">{t('pay.extra')}</span>
                  <span className="amount shrink-0 font-semibold text-positive">{eur(covered.extra)}</span>
                </li>
              )}
            </ul>
          </div>
        )}
        {showRestChoice && (
          <ChoiceList
            id="repayment-rest"
            name="repayment-rest-choice"
            legend={t('pay.restText', { value: eur(parsed - chosenLeft) })}
            value={restToGift ? 'gift' : 'others'}
            onChange={(v) => setRestToGift(v === 'gift')}
            options={[{ value: 'others', title: t('pay.restOthers'), hint: t('pay.restOthersHint') }, keepOption]}
          />
        )}
        {extra > 0 && !forcedGift && (
          <ChoiceList
            id="repayment-gap"
            name="repayment-gap-choice"
            legend={t(incoming ? 'gap.extraIn' : 'gap.extraOut', { value: eur(extra), name: friend.name })}
            value={gapChoice.extra}
            onChange={(v) => setGapChoice((g) => ({ ...g, extra: v }))}
            options={[
              keepOption,
              { value: 'owe', title: t(incoming ? 'gap.oweIn' : 'gap.oweOut', { value: eur(extra), name: friend.name }), hint: t('gap.oweHint') },
            ]}
          />
        )}
        {short > 0 && (
          <ChoiceList
            id="repayment-gap"
            name="repayment-gap-choice"
            legend={t('gap.short', { value: eur(short) })}
            value={gapChoice.short}
            onChange={(v) => setGapChoice((g) => ({ ...g, short: v }))}
            options={[
              { value: 'owe', title: t('gap.shortOwe', { value: eur(short) }), hint: t('gap.oweHint') },
              { value: 'forgive', title: t('sheet.forgive'), hint: t(incoming ? 'gap.forgiveHintIn' : 'gap.forgiveHintOut') },
            ]}
          />
        )}
      </div>

      <ChoiceList
        name="repayment-settlement"
        legend={t('sheet.howPaid')}
        value={settlement}
        onChange={setSettlement}
        options={settlementOptions(kind)}
      />

      {settlement === 'bank' && bankProblem && (
        <p role="alert" className="text-sm text-negative">
          {bankProblem}
        </p>
      )}

      {settlement === 'bank' && !loadingLists && !bankProblem && (
        <div className={`grid gap-3 ${categoryOptions.length > 1 ? 'grid-cols-2' : ''}`}>
          <Field id="repayment-account" label={t('common.account')}>
            <select id="repayment-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </Field>
          {categoryOptions.length > 1 && (
            <Field id="repayment-category" label={t('common.category')}>
              <select id="repayment-category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
                {categoryOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
      )}

      {giftNow && settlement === 'bank' && !loadingLists && (
        <Field id="repayment-gift-category" label={t(incoming ? 'gap.giftCategoryIn' : 'gap.giftCategoryOut', { value: eur(extra) })}>
          <select id="repayment-gift-category" value={giftCategory} onChange={(e) => setGiftCategory(e.target.value)} className={inputClass}>
            {giftOptions.length === 0 && <option value="">{t('gap.noGiftCategory')}</option>}
            {giftOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
      )}

      <Field id="repayment-note" label={t('common.note')} error={errorIn('note')}>
        <input
          id="repayment-note"
          type="text"
          autoComplete="off"
          placeholder={t('sheet.repaymentPlaceholder')}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          aria-invalid={Boolean(errorIn('note'))}
          aria-describedby={errorIn('note') ? 'repayment-note-error' : undefined}
          className={inputClass}
        />
      </Field>

      <Field id="repayment-date" label={t('common.date')}>
        <input id="repayment-date" type="date" value={occurredOn} onChange={(e) => setOccurredOn(e.target.value)} className={inputClass} />
      </Field>

      <FieldError id="repayment-form" error={errorIn('form')} />
      <button type="submit" disabled={saving || bankBlocked || giftBlocked} className={`${primaryButton} w-full`}>
        {t(saving ? 'common.saving' : shared ? 'sheet.sendToConfirm' : 'common.save')}
      </button>
    </form>
  )
}
