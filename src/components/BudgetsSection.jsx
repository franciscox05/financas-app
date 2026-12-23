import { useEffect, useState } from 'react'
import { useToast } from '../context/toastContext'
import { t } from '../i18n'
import { budgetStatus, budgetTotals, spentByCategory } from '../lib/budgets'
import { addMonths, monthStart, toIsoDate } from '../lib/dates'
import { deleteBudget, listBudgets, setBudget } from '../lib/db'
import { errorText } from '../lib/errorText'
import { parseExpenseAmount } from '../lib/expenseInput'
import { currencySymbol, eur } from '../lib/format'
import { loadMonths } from '../lib/monthData'
import { ErrorNotice, ListSkeleton } from './Feedback'
import Money from './Money'
import AmountInput from './ui/AmountInput'
import Group from './ui/Group'
import PageHeader from './ui/PageHeader'
import { inputClass } from './ui/styles'

const BAR = { ok: 'bg-accent', warn: 'bg-warning', over: 'bg-negative' }

// Valor guardado → texto do campo ("150" ou "12.50"; o AmountInput mostra a vírgula).
function toFieldText(amount) {
  if (amount == null) return ''
  return Number.isInteger(Number(amount)) ? String(Number(amount)) : Number(amount).toFixed(2)
}

// Gestão → Orçamentos: um limite por categoria de gasto, com o que já se gastou este mês. Grava ao sair
// do campo (ou Enter); apagar o valor tira o limite. As categorias de empréstimo ficam de fora.
export default function BudgetsSection({ categories }) {
  const toast = useToast()
  const [budgets, setBudgets] = useState(null)
  const [spent, setSpent] = useState(null) // Map categoria -> gasto do mês; null = por saber
  const [drafts, setDrafts] = useState({})
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    listBudgets()
      .then((rows) => {
        if (cancelled) return
        setBudgets(rows)
        setDrafts(Object.fromEntries(rows.map((b) => [b.category_id, toFieldText(b.amount)])))
        setError('')
      })
      .catch((err) => !cancelled && setError(errorText(err)))
    const start = monthStart(new Date())
    loadMonths({ from: toIsoDate(start), to: toIsoDate(addMonths(start, 1)) })
      .then(({ transactions }) => !cancelled && setSpent(spentByCategory(transactions)))
      .catch(() => {}) // sem o gasto, os limites continuam a poder ver-se e mudar-se
    return () => {
      cancelled = true
    }
  }, [attempt])

  const expenseCategories = categories.filter((c) => c.type === 'expense' && !c.is_lending)
  const hasLending = categories.some((c) => c.type === 'expense' && c.is_lending)

  async function commit(category) {
    const current = budgets.find((b) => b.category_id === category.id)
    const text = (drafts[category.id] ?? '').trim()
    const unchanged = current ? text !== '' && Number(text) === Number(current.amount) : text === ''
    if (unchanged) return
    try {
      if (text === '') {
        await deleteBudget(category.id)
        setBudgets((prev) => prev.filter((b) => b.category_id !== category.id))
        toast.success(t('bud.manage.removed', { name: category.name }))
        return
      }
      const amount = parseExpenseAmount(text)
      if (amount === null) {
        toast.error(t('bud.manage.invalid'))
        setDrafts((d) => ({ ...d, [category.id]: toFieldText(current?.amount) }))
        return
      }
      const saved = await setBudget(category.id, amount)
      setBudgets((prev) => [...prev.filter((b) => b.category_id !== category.id), saved])
      setDrafts((d) => ({ ...d, [category.id]: toFieldText(saved.amount) }))
      toast.success(t('bud.manage.saved', { name: category.name }))
    } catch (err) {
      toast.error(t('bud.manage.error', { message: errorText(err) }))
    }
  }

  const header = <PageHeader title={t('bud.title')} subtitle={t('bud.manage.subtitle')} />
  if (error) {
    return (
      <>
        {header}
        <ErrorNotice message={error} onRetry={() => setAttempt((n) => n + 1)} />
      </>
    )
  }
  if (!budgets) {
    return (
      <>
        {header}
        <ListSkeleton rows={6} />
      </>
    )
  }

  const active = budgets.filter((b) => expenseCategories.some((c) => c.id === b.category_id))
  const totals = spent && active.length > 0 && budgetTotals(active, spent)

  return (
    <>
      {header}
      {expenseCategories.length === 0 ? (
        <p className="px-4 text-sm text-label-2">{t('bud.manage.none')}</p>
      ) : (
        <Group
          list
          footer={
            (totals || hasLending) && (
            <>
              {totals && (
                <span className="block font-medium text-label">
                  <Money>{t('bud.manage.total', { spent: eur(totals.spent), limit: eur(totals.limit) })}</Money>
                </span>
              )}
              {hasLending && t('bud.manage.lendingNote')}
            </>
            )
          }
        >
          {expenseCategories.map((c) => {
            const limit = Number(budgets.find((b) => b.category_id === c.id)?.amount ?? 0)
            const used = spent?.get(c.id) ?? 0
            const fieldId = `budget-${c.id}`
            return (
              <li key={c.id} className="px-4 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor={fieldId} className="min-w-0 flex-1">
                    <span className="block truncate text-base leading-snug text-label">{c.name}</span>
                    {spent && (used !== 0 || limit > 0) && (
                      <span className="block text-xs leading-snug text-label-2">
                        <Money>{t('bud.manage.spent', { value: eur(used) })}</Money>
                      </span>
                    )}
                  </label>
                  <div className="relative w-32 shrink-0">
                    <AmountInput
                      id={fieldId}
                      enterKeyHint="done"
                      value={drafts[c.id] ?? ''}
                      placeholder={t('bud.manage.placeholder')}
                      onChange={(text) => setDrafts((d) => ({ ...d, [c.id]: text }))}
                      onBlur={() => commit(c)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur()
                      }}
                      className={`${inputClass} pr-8 text-right`}
                    />
                    <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-label-3">
                      {currencySymbol()}
                    </span>
                  </div>
                </div>
                {spent && limit > 0 && (
                  <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-fill">
                    <div
                      className={`h-full rounded-full ${BAR[budgetStatus(used, limit)]}`}
                      style={{ width: `${Math.min(100, Math.max(0, (used / limit) * 100))}%` }}
                    />
                  </div>
                )}
              </li>
            )
          })}
        </Group>
      )}
    </>
  )
}
