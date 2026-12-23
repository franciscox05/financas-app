import { Plus } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useToast } from '../context/toastContext'
import { t } from '../i18n'
import { today } from '../lib/dates'
import { createRecurring, deleteRecurring, findMonthMatch, listRecurring, restoreRecurring, updateRecurring } from '../lib/db'
import { defaultAccountId } from '../lib/defaultAccount'
import { errorText } from '../lib/errorText'
import { parseExpenseAmount } from '../lib/expenseInput'
import { currencySymbol, eur } from '../lib/format'
import { monthOf, monthlyRecurringTotals, occurrenceDate, recurringState } from '../lib/recurring'
import { createSaveOnce } from '../lib/saveOnce'
import { EmptyState, ErrorNotice, ListSkeleton } from './Feedback'
import Modal from './Modal'
import Money from './Money'
import AmountInput from './ui/AmountInput'
import Field, { FieldError } from './ui/Field'
import Group, { Row } from './ui/Group'
import IconButton from './ui/IconButton'
import PageHeader from './ui/PageHeader'
import Segmented from './ui/Segmented'
import SheetTitle from './ui/SheetTitle'
import { dangerButton, inputClass, primaryButton, secondaryButton } from './ui/styles'

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)

const nameOf = (rec) => rec.note || rec.categories?.name || t('rec.title')

// Gestão → Recorrentes: os modelos que o Registo propõe lançar no dia (ver lib/recurring.js). Tocar num
// abre a folha para o mudar, pôr em pausa ou apagar.
export default function RecurringSection({ accounts, categories }) {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState(null) // recorrente aberto na folha; 'new' = criar

  const load = useCallback(async () => {
    try {
      setList(await listRecurring())
      setError('')
    } catch (err) {
      setError(errorText(err))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const now = today()
  const totals = monthlyRecurringTotals(list)

  return (
    <>
      <PageHeader
        title={t('rec.title')}
        subtitle={t('rec.subtitle')}
        trailing={
          <IconButton label={t('rec.add')} tone="accent" onClick={() => setOpenId('new')}>
            <Plus size={26} strokeWidth={2.1} aria-hidden="true" />
          </IconButton>
        }
      />
      {error && <ErrorNotice message={error} onRetry={load} />}
      {!list ? (
        !error && <ListSkeleton rows={3} />
      ) : list.length === 0 ? (
        <EmptyState title={t('rec.empty')} actionLabel={t('rec.add')} onAction={() => setOpenId('new')} />
      ) : (
        <Group list footer={<Money>{t('rec.totals', { expense: eur(totals.expense), income: eur(totals.income) })}</Money>}>
          {list.map((rec) => {
            const state = recurringState(rec, now)
            const meta = [t('rec.dayOf', { day: rec.day_of_month }), rec.accounts?.name]
            if (state === 'paused') meta.push(t('rec.paused'))
            if (state === 'done') meta.push(t('rec.doneThisMonth'))
            return (
              <Row
                key={rec.id}
                as="button"
                onClick={() => setOpenId(rec.id)}
                className={state === 'paused' ? 'opacity-60' : ''}
                title={nameOf(rec)}
                subtitle={meta.filter(Boolean).join(' · ')}
                value={<Money>{`${rec.type === 'income' ? '+' : '−'}${eur(rec.amount)}`}</Money>}
                valueClassName={`font-semibold ${rec.type === 'income' ? 'text-positive' : 'text-negative'}`}
                chevron
              />
            )
          })}
        </Group>
      )}

      <Modal open={openId !== null} onClose={() => setOpenId(null)} label={t(openId === 'new' ? 'rec.add' : 'rec.edit')}>
        <RecurringForm
          rec={list?.find((r) => r.id === openId)}
          accounts={accounts}
          categories={categories}
          onChanged={load}
          onClose={() => setOpenId(null)}
        />
      </Modal>
    </>
  )
}

function RecurringForm({ rec, accounts, categories, onChanged, onClose }) {
  const toast = useToast()
  // Uma categoria de empréstimos não faz sentido aqui (o amigo é que ficava por escolher); a que um
  // recorrente antigo já tiver mantém-se.
  const optionsFor = (type) => categories.filter((c) => c.type === type && (!c.is_lending || c.id === rec?.category_id))
  const [form, setForm] = useState(() => ({
    type: rec?.type ?? 'expense',
    amount: rec ? Number(rec.amount).toFixed(2) : '',
    note: rec?.note ?? '',
    categoryId: rec?.category_id ?? optionsFor('expense')[0]?.id ?? '',
    accountId: defaultAccountId(accounts, rec?.type ?? 'expense', rec?.account_id),
    dayOfMonth: rec?.day_of_month ?? Number(today().slice(8, 10)),
  }))
  const [error, setError] = useState(null) // { field, text }
  const [saving, setSaving] = useState(false)
  const [saveOnce] = useState(createSaveOnce)

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const errorIn = (field) => (error?.field === field ? error.text : '')

  // Pede para lançar já este mês? Se o movimento já está no Registo, só conta a partir do próximo.
  async function isAlreadyThisMonth(values) {
    const now = today()
    if (rec || now < occurrenceDate({ day_of_month: values.dayOfMonth }, now)) return false
    return findMonthMatch({ ...values, monthIso: monthOf(now) }).then(Boolean, () => false)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    const amount = parseExpenseAmount(form.amount)
    if (amount === null) return setError({ field: 'amount', text: t('rec.invalidAmount') })
    if (!form.note.trim()) return setError({ field: 'note', text: t('qe.err.note') })
    if (!form.categoryId || !form.accountId) return setError({ field: 'form', text: t('sheet.pickAccountCategory') })
    setSaving(true)
    setError(null)
    try {
      const values = { ...form, amount, note: form.note.trim() }
      const already = await isAlreadyThisMonth(values)
      if (rec) await updateRecurring(rec.id, values)
      else {
        const created = already ? { ...values, lastGeneratedMonth: monthOf(today()) } : values
        await saveOnce(created, (id) => createRecurring({ ...created, id }))
      }
      toast.success(t(already ? 'rec.savedAlready' : 'rec.saved'))
      onChanged()
      onClose()
    } catch (err) {
      setError({ field: 'form', text: errorText(err) })
      setSaving(false)
    }
  }

  async function run(action) {
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      await action()
      onChanged()
      onClose()
    } catch (err) {
      setError({ field: 'form', text: errorText(err) })
      setSaving(false)
    }
  }

  const togglePause = () =>
    run(async () => {
      await updateRecurring(rec.id, { active: !rec.active })
      toast.success(t(rec.active ? 'rec.pausedDone' : 'rec.resumedDone', { name: nameOf(rec) }))
    })

  const remove = () =>
    run(async () => {
      const removed = await deleteRecurring(rec.id)
      toast.success(t('rec.deleted'), {
        action: removed && {
          label: t('common.undo'),
          onClick: () =>
            restoreRecurring(removed)
              .then(onChanged)
              .catch((err) => toast.error(t('common.undoFailed', { msg: errorText(err) }))),
        },
      })
    })

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <SheetTitle>{t(rec ? 'rec.edit' : 'rec.add')}</SheetTitle>

      <Segmented
        label={t('rec.field.type')}
        value={form.type}
        onChange={(type) => set({ type, categoryId: optionsFor(type)[0]?.id ?? '' })}
        options={[
          { value: 'expense', label: t('kind.expense'), tone: 'negative' },
          { value: 'income', label: t('kind.income'), tone: 'positive' },
        ]}
      />

      <Field id="rec-amount" label={t('common.amountIn', { symbol: currencySymbol() })} error={errorIn('amount')}>
        <AmountInput
          id="rec-amount"
          placeholder={t('common.amountPh')}
          value={form.amount}
          onChange={(amount) => set({ amount })}
          aria-invalid={Boolean(errorIn('amount'))}
          aria-describedby={errorIn('amount') ? 'rec-amount-error' : undefined}
          className={inputClass}
        />
      </Field>

      <Field id="rec-note" label={t('common.note')} error={errorIn('note')}>
        <input
          id="rec-note"
          type="text"
          autoComplete="off"
          maxLength={120}
          placeholder={t('rec.field.notePlaceholder')}
          value={form.note}
          onChange={(e) => set({ note: e.target.value })}
          aria-invalid={Boolean(errorIn('note'))}
          aria-describedby={errorIn('note') ? 'rec-note-error' : undefined}
          className={inputClass}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field id="rec-category" label={t('common.category')}>
          <select id="rec-category" value={form.categoryId} onChange={(e) => set({ categoryId: e.target.value })} className={inputClass}>
            {optionsFor(form.type).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field id="rec-account" label={t('common.account')}>
          <select id="rec-account" value={form.accountId} onChange={(e) => set({ accountId: e.target.value })} className={inputClass}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field id="rec-day" label={t('rec.field.day')}>
        <select
          id="rec-day"
          value={form.dayOfMonth}
          onChange={(e) => set({ dayOfMonth: Number(e.target.value) })}
          aria-describedby={form.dayOfMonth > 28 ? 'rec-day-hint' : undefined}
          className={inputClass}
        >
          {DAYS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        {form.dayOfMonth > 28 && (
          <p id="rec-day-hint" className="mt-1.5 text-xs leading-snug text-label-2">
            {t('rec.field.dayHint')}
          </p>
        )}
      </Field>

      <FieldError id="rec-form" error={errorIn('form')} />
      <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>
        {saving ? t('common.saving') : t('common.save')}
      </button>
      {rec && (
        <div className="flex gap-2">
          <button type="button" onClick={togglePause} disabled={saving} className={`${secondaryButton} flex-1`}>
            {t(rec.active ? 'rec.pause' : 'rec.resume')}
          </button>
          <button type="button" onClick={remove} disabled={saving} className={`${dangerButton} flex-1`}>
            {t('common.delete')}
          </button>
        </div>
      )}
    </form>
  )
}
