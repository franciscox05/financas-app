import { t } from '../i18n'
import { useEffect, useState } from 'react'
import { useToast } from '../context/toastContext'
import { today } from '../lib/dates'
import { ensureLendingCategory, listAccounts, listCategories } from '../lib/db'
import { defaultAccountId, rememberAccount } from '../lib/defaultAccount'
import { parseExpenseAmount } from '../lib/expenseInput'
import { saveFriendEntry } from '../lib/friendsDb'
import { isSharedGuardError } from '../lib/linkedLogic'
import { notifyPendingChanged } from '../lib/pendingEvents'
import { createSaveOnce } from '../lib/saveOnce'
import OptionalDateField from './OptionalDateField'
import AmountInput from './ui/AmountInput'
import ChoiceList from './ui/ChoiceList'
import Field, { FieldError } from './ui/Field'
import SheetTitle from './ui/SheetTitle'
import { inputClass, primaryButton } from './ui/styles'
import { currencySymbol, eur } from '../lib/format'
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

// `prefill` (opcional) repete os valores de um movimento contestado. Com `prefill.share`
// ({ transactionId, total, max }) o movimento é só a parte de uma pessoa numa compra que já está na
// conta: corrige-se ligado a essa compra, sem criar outra transação (contava a dobrar).
export default function NewExpenseSheet({ friend, prefill, onDone, onStale }) {
  const toast = useToast()
  const [kind, setKind] = useState(prefill?.kind ?? 'lent')
  const [amount, setAmount] = useState(prefill ? Number(prefill.amount).toFixed(2) : '')
  const [note, setNote] = useState(prefill?.note ?? '')
  const [occurredOn, setOccurredOn] = useState(prefill?.occurredOn || today())
  const [dueOn, setDueOn] = useState(prefill?.dueOn ?? '')
  const [saving, setSaving] = useState(false)
  const [saveOnce] = useState(createSaveOnce)
  const [error, setError] = useState(null) // { field, text }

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
        setAccountId((prev) => prev || defaultAccountId(accs, 'expense', prefill?.accountId))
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
  }, [prefill?.accountId])

  const share = prefill?.share ?? null
  const isBorrowed = kind === 'borrowed'
  const entryKind = isBorrowed ? 'paid_for_me' : kind === 'lent' ? 'paid_for_them' : kind
  // Dinheiro emprestado (num sentido ou no outro), não uma compra: com um amigo ligado, o outro
  // lado recebe-o como empréstimo e não como consumo.
  const isLoan = kind === 'lent' || isBorrowed
  const wantsAccount = !share && (kind === 'lent' || kind === 'paid_for_them' || isBorrowed)
  const wantsCategory = kind === 'paid_for_me'
  const spendCategories = categories.filter((c) => c.type === 'expense' && !c.is_lending)
  // A transação do dinheiro fica na categoria de empréstimos/devoluções: de gastos se saiu de ti,
  // de ganhos se entrou (emprestou-me). Se faltar, é criada ao guardar.
  const lendingType = isBorrowed ? 'income' : 'expense'
  const lendingCategoryId = categories.find((c) => c.type === lendingType && c.is_lending)?.id ?? ''
  const accountBlocked = wantsAccount && (loadingLists || listsFailed || accounts.length === 0)

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    const value = parseExpenseAmount(amount)
    if (value === null) {
      setError({ field: 'amount', text: t('qe.err.amount') })
      return
    }
    if (share && value > share.max) {
      setError({ field: 'amount', text: t('sheet.shareMax', { value: eur(share.max) }) })
      return
    }
    // A nota é o nome com que o movimento aparece na ficha e no Registo.
    if (!note.trim()) {
      setError({ field: 'note', text: t('qe.err.note') })
      return
    }
    if (wantsAccount && (accountBlocked || !accountId)) {
      setError({
        field: 'account',
        text: t(listsFailed ? 'sheet.accountsFailed' : !loadingLists && accounts.length === 0 ? 'sheet.needAccount' : 'sheet.pickAccount'),
      })
      return
    }
    if (wantsCategory && !spendCategoryId) {
      setError({ field: 'category', text: t('owed.needCategory') })
      return
    }
    setSaving(true)
    setError(null)

    try {
      const entry = {
        friendId: friend.id,
        kind: entryKind,
        amount: value,
        note: note.trim(),
        occurredOn: occurredOn || today(),
        dueOn,
        transactionId: share?.transactionId,
        ...(wantsAccount && {
          accountId,
          categoryId: lendingCategoryId || (await ensureLendingCategory(lendingType)).id,
        }),
        spendingCategoryId: wantsCategory ? spendCategoryId : undefined,
        isLoan,
        // O contestado deixa de contar, senão o corrigido contava a dobrar.
        replacesId: prefill?.id,
      }
      await saveOnce(entry, (id) => saveFriendEntry({ ...entry, id }))
      if (wantsAccount) rememberAccount('expense', accountId)
      if (friend.status === 'connected') {
        notifyPendingChanged()
        toast.success(t('sheet.sentToConfirm', { name: friend.name }))
      } else {
        toast.success(t(isBorrowed ? 'sheet.borrowedSaved' : kind === 'lent' ? 'sheet.lentSaved' : 'sheet.expenseSaved'))
      }
      onDone()
    } catch (err) {
      if (isSharedGuardError(err)) onStale?.()
      setError({ field: 'form', text: errorText(err) })
      setSaving(false)
    }
  }

  const errorIn = (field) => (error?.field === field ? error.text : '')
  const invalid = (id, field) => ({
    'aria-invalid': Boolean(errorIn(field)),
    'aria-describedby': errorIn(field) ? `${id}-error` : undefined,
  })

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={t('sheet.newExpenseWith', { name: friend.name })}
      // Sem caixa própria: passa a abrir dentro de uma folha (Modal) na página
      // do amigo, que já dá o fundo e o padding.
      className="space-y-4"
    >
      <SheetTitle>
        {t('sheet.newExpenseWith', { name: friend.name })}
      </SheetTitle>

      {share && (
        <p className="text-sm leading-snug text-label-2">
          {t('sheet.shareIntro', { name: friend.name, total: eur(share.total) })}
        </p>
      )}

      <ChoiceList
        name="expense-kind"
        legend={t('sheet.whoPaid')}
        hideLegend
        hidden={Boolean(share)}
        value={kind}
        onChange={setKind}
        options={OPTIONS.map((opt) => ({ value: opt.kind, title: t(opt.titleKey), hint: t(opt.hintKey) }))}
      />

      <Field id="expense-amount" label={t('common.amountIn', { symbol: currencySymbol() })} error={errorIn('amount')}>
        <AmountInput
          id="expense-amount"
          placeholder={t('common.amountPh')}
          value={amount}
          onChange={setAmount}
          {...invalid('expense-amount', 'amount')}
          className={inputClass}
        />
      </Field>

      <Field id="expense-note" label={t('sheet.forWhat')} error={errorIn('note')}>
        <input
          id="expense-note"
          type="text"
          placeholder={t('sheet.expensePlaceholder')}
          autoComplete="off"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          {...invalid('expense-note', 'note')}
          className={inputClass}
        />
      </Field>

      {wantsCategory && (
        <div>
          <Field id="expense-spend-category" label={t('owed.pick')} error={errorIn('category')}>
            <select
              id="expense-spend-category"
              value={spendCategoryId}
              disabled={loadingLists}
              onChange={(e) => setSpendCategoryId(e.target.value)}
              {...invalid('expense-spend-category', 'category')}
              className={inputClass}
            >
              <option value="">{t('owed.pickPlaceholder')}</option>
              {spendCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <p className="mt-1 text-xs leading-snug text-label-2">{t('owed.hint')}</p>
        </div>
      )}

      {wantsAccount && (
        <Field id="expense-account" label={t(isBorrowed ? 'sheet.intoWhichAccount' : 'sheet.fromWhichAccount')} error={errorIn('account')}>
          <select
            id="expense-account"
            value={accountId}
            disabled={loadingLists || accounts.length === 0}
            onChange={(e) => setAccountId(e.target.value)}
            {...invalid('expense-account', 'account')}
            className={inputClass}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
      )}

      <Field id="expense-date" label={t('common.date')}>
        <input
          id="expense-date"
          type="date"
          value={occurredOn}
          onChange={(e) => setOccurredOn(e.target.value)}
          className={inputClass}
        />
      </Field>
      <OptionalDateField id="expense-due" label={t('sheet.dueDate')} addLabel={t('sheet.setDue')} value={dueOn} onChange={setDueOn} />

      <FieldError id="expense-form" error={errorIn('form')} />
      <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>
        {t(saving ? 'common.saving' : friend.status === 'connected' ? 'sheet.sendToConfirm' : 'common.save')}
      </button>
    </form>
  )
}
