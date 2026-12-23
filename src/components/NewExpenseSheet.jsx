import { t } from '../i18n'
import { useEffect, useState } from 'react'
import { useToast } from '../context/toastContext'
import { today } from '../lib/dates'
import { createTransaction, deleteTransaction, listAccounts, listCategories } from '../lib/db'
import { parseExpenseAmount } from '../lib/expenseInput'
import { createExpense, setEntryCategory } from '../lib/friendsDb'
import { createSharedEntry, retireDeclinedEntry } from '../lib/linkedDb'
import { isSharedGuardError } from '../lib/linkedLogic'
import { notifyPendingChanged } from '../lib/pendingEvents'
import OptionalDateField from './OptionalDateField'
import { focusRing, inputClass, labelClass } from './ui/styles'
import { currencySymbol } from '../lib/format'
import { errorText } from '../lib/errorText'

// "Emprestei-lhe dinheiro" e "Paguei uma compra dele" gravam o mesmo movimento (`paid_for_them`):
// sai dinheiro de uma conta tua, fica na categoria de empréstimos e ele fica a dever-te. Só o
// texto muda, para quem empresta não ter de escolher "paguei por ele". Com um amigo ligado há
// uma diferença: no empréstimo, o lado dele recebe-o como empréstimo (is_loan), não como consumo.
const OPTIONS = [
  { kind: 'lent', titleKey: 'sheet.lent', hintKey: 'sheet.lentHint' },
  { kind: 'paid_for_them', titleKey: 'sheet.paidByMe', hintKey: 'sheet.paidByMeHint' },
  { kind: 'paid_for_me', titleKey: 'sheet.paidForMe', hintKey: 'sheet.paidForMeHint' },
  // "Emprestou-me dinheiro": "pagou por mim" marcado como empréstimo (is_loan). Com um amigo
  // ligado a marca chega ao outro lado (create_shared_entry com p_is_loan), tal como em
  // "Emprestei-lhe dinheiro".
  { kind: 'borrowed', titleKey: 'sheet.borrowed', hintKey: 'sheet.borrowedHint' },
]

// `prefill` (opcional) repete os valores de um movimento contestado.
export default function NewExpenseSheet({ friend, prefill, onDone, onCancel, onStale }) {
  const toast = useToast()
  const [kind, setKind] = useState(prefill?.kind ?? 'lent')
  const [amount, setAmount] = useState(prefill ? String(prefill.amount).replace('.', ',') : '')
  const [note, setNote] = useState(prefill?.note ?? '')
  const [occurredOn, setOccurredOn] = useState(prefill?.occurredOn || today())
  const [dueOn, setDueOn] = useState(prefill?.dueOn ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // "Paguei por ele" sempre saiu de uma conta tua (banco ou "Dinheiro"), por isso exige
  // uma conta. A categoria é sempre a de empréstimos (como numa parte "de uma
  // pessoa" ao dividir), para o dinheiro por receber ter uma só representação.
  // "Ele pagou por mim" não tem conta nenhuma do teu lado, por isso nunca a mostra.
  const [accounts, setAccounts] = useState([])
  const [categories, setCategories] = useState([])
  const [loadingLists, setLoadingLists] = useState(true)
  const [listsFailed, setListsFailed] = useState(false)
  const [accountId, setAccountId] = useState('')
  // "Ele pagou por mim" é um gasto teu: tem categoria e conta nos Gastos do mês.
  const [spendCategoryId, setSpendCategoryId] = useState(prefill?.categoryId ?? '')

  useEffect(() => {
    let cancelled = false
    Promise.all([listAccounts(), listCategories()])
      .then(([accs, cats]) => {
        if (cancelled) return
        setAccounts(accs)
        setCategories(cats)
        setAccountId((prev) => prev || (accs[0]?.id ?? ''))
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
  }, [])

  const isBorrowed = kind === 'borrowed'
  const entryKind = isBorrowed ? 'paid_for_me' : kind === 'lent' ? 'paid_for_them' : kind
  // Dinheiro emprestado (num sentido ou no outro), não uma compra: com um amigo ligado, o outro
  // lado recebe-o como empréstimo e não como consumo.
  const isLoan = kind === 'lent' || isBorrowed
  const wantsAccount = kind === 'lent' || kind === 'paid_for_them' || isBorrowed
  const wantsCategory = kind === 'paid_for_me'
  const spendCategories = categories.filter((c) => c.type === 'expense' && !c.is_lending)
  // A transação do dinheiro fica na categoria de empréstimos/devoluções: de gastos se saiu de ti,
  // de ganhos se entrou (emprestou-me).
  const lendingCategoryId = categories.find((c) => c.type === (isBorrowed ? 'income' : 'expense') && c.is_lending)?.id ?? ''
  const accountBlocked = wantsAccount && (loadingLists || listsFailed || accounts.length === 0 || !lendingCategoryId)

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    const value = parseExpenseAmount(amount)
    if (value === null) {
      setError(t('qe.err.amount'))
      return
    }
    if (wantsAccount && (accountBlocked || !accountId)) {
      setError(listsFailed ? t('sheet.accountsFailed') : !loadingLists && !lendingCategoryId ? t('parts.err.noLending') : t('sheet.pickAccount'))
      return
    }
    if (wantsCategory && !spendCategoryId) {
      setError(t('owed.needCategory'))
      return
    }
    setSaving(true)
    setError('')

    let transactionId = null
    try {
      if (wantsAccount) {
        const created = await createTransaction({
          amount: value,
          type: isBorrowed ? 'income' : 'expense',
          accountId,
          categoryId: lendingCategoryId,
          occurredOn: occurredOn || today(),
          note: note.trim() || t('sheet.defaultNote', { name: friend.name }),
        })
        transactionId = created.id
      }

      const fields = {
        friendId: friend.id,
        kind: entryKind,
        amount: value,
        note: note.trim(),
        occurredOn: occurredOn || today(),
        dueOn,
        transactionId,
      }
      if (friend.status === 'connected') {
        const entryId = await createSharedEntry({ ...fields, isLoan })
        notifyPendingChanged()
        // A categoria do gasto é só tua: guarda-se à parte, no teu lado do movimento.
        if (wantsCategory && entryId) {
          await setEntryCategory(entryId, spendCategoryId).catch((err) => toast.error(t('owed.saveFailed', { msg: errorText(err) })))
        }
        if (prefill?.id) {
          // O antigo (contestado) deixa de contar — senão o corrigido contava a dobrar.
          await retireDeclinedEntry(prefill.id).catch((err) => {
            toast.error(
              t('sheet.resentButOld', { msg: errorText(err) }),
            )
          })
        }
        toast.success(t('sheet.sentToConfirm', { name: friend.name }))
      } else {
        await createExpense({ ...fields, categoryId: wantsCategory ? spendCategoryId : undefined, isLoan: isBorrowed })
        toast.success(t(isBorrowed ? 'sheet.borrowedSaved' : kind === 'lent' ? 'sheet.lentSaved' : 'sheet.expenseSaved'))
      }
      onDone()
    } catch (err) {
      if (transactionId) await deleteTransaction(transactionId).catch(() => {})
      if (isSharedGuardError(err)) onStale?.()
      setError(errorText(err))
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={t('sheet.newExpenseWith', { name: friend.name })}
      // Sem caixa própria: passa a abrir dentro de uma folha (Modal) na página
      // do amigo, que já dá o fundo e o padding.
      className="space-y-4"
    >
      <h3 className="pr-10 text-[1.375rem] leading-tight font-bold tracking-tight text-label">
        {t('sheet.newExpenseWith', { name: friend.name })}
      </h3>

      <fieldset className="space-y-2">
        <legend className="sr-only">{t('sheet.whoPaid')}</legend>
        {OPTIONS.map((opt) => (
          <label
            key={opt.kind}
            className="flex min-h-14 cursor-pointer items-start gap-3 rounded-control border border-separator px-3 py-2.5 transition-colors duration-150 ease-out has-[:checked]:border-accent has-[:checked]:bg-accent/10 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-accent motion-reduce:transition-none"
          >
            <input
              type="radio"
              name="expense-kind"
              value={opt.kind}
              checked={kind === opt.kind}
              onChange={() => setKind(opt.kind)}
              className="mt-1 size-4 accent-accent"
            />
            <span>
              <span className="block font-medium text-label">{t(opt.titleKey)}</span>
              <span className="block text-sm text-label-2">{t(opt.hintKey)}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div>
        <label htmlFor="expense-amount" className={labelClass}>
          {t('common.amountIn', { symbol: currencySymbol() })}
        </label>
        <input
          id="expense-amount"
          type="text"
          inputMode="decimal"
          placeholder={t('common.amountExample')}
          autoComplete="off"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="expense-note" className={labelClass}>
          Para quê? (opcional)
        </label>
        <input
          id="expense-note"
          type="text"
          placeholder={t('sheet.expensePlaceholder')}
          autoComplete="off"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={inputClass}
        />
      </div>

      {wantsCategory && (
        <div>
          <label htmlFor="expense-spend-category" className={labelClass}>
            {t('owed.pick')}
          </label>
          <select
            id="expense-spend-category"
            value={spendCategoryId}
            disabled={loadingLists}
            onChange={(e) => setSpendCategoryId(e.target.value)}
            className={inputClass}
          >
            <option value="">{t('owed.pickPlaceholder')}</option>
            {spendCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[0.8125rem] leading-snug text-label-2">{t('owed.hint')}</p>
        </div>
      )}

      {wantsAccount && (
        <div>
          <p className={labelClass}>{t(isBorrowed ? 'sheet.intoWhichAccount' : 'sheet.fromWhichAccount')}</p>
          {listsFailed ? (
            <p className="text-sm text-negative">{t('sheet.accountsFailed')}</p>
          ) : !loadingLists && (accounts.length === 0 || !lendingCategoryId) ? (
            <p className="text-sm text-negative">{accounts.length === 0 ? t('sheet.needAccount') : t('parts.err.noLending')}</p>
          ) : (
            <select
              value={accountId}
              disabled={loadingLists}
              onChange={(e) => setAccountId(e.target.value)}
              aria-label={t('common.account')}
              className="w-full min-w-0 rounded-control border border-separator px-3 py-2 text-sm"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      <div className="space-y-4">
        <div className="min-w-0">
          <label htmlFor="expense-date" className={labelClass}>
            {t('common.date')}
          </label>
          <input
            id="expense-date"
            type="date"
            value={occurredOn}
            onChange={(e) => setOccurredOn(e.target.value)}
            className={inputClass}
          />
        </div>
        <OptionalDateField
          id="expense-due"
          label={t('sheet.dueDate')}
          addLabel={t('sheet.setDue')}
          value={dueOn}
          onChange={setDueOn}
          inputClass={inputClass}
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
          className={`min-h-11 flex-1 rounded-control border border-separator px-3 font-medium text-label transition duration-150 ease-out hover:bg-fill active:scale-[0.98] disabled:opacity-50 motion-reduce:transition-none motion-reduce:active:scale-100 ${focusRing}`}
        >
          {t('common.cancel')}
        </button>
        <button
          type="submit"
          disabled={saving}
          className={`min-h-11 flex-[2] rounded-control bg-accent-fill px-3 font-medium text-white transition duration-150 ease-out active:scale-[0.98] disabled:opacity-50 motion-reduce:transition-none motion-reduce:active:scale-100 ${focusRing}`}
        >
          {saving ? t('common.saving') : friend.status === 'connected' ? t('sheet.sendToConfirm') : t('common.save')}
        </button>
      </div>
    </form>
  )
}
