import { ArrowRightLeft, Clock, GripVertical, Link2, Split } from 'lucide-react'
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { useToast } from '../context/toastContext'
import { listMovementsPage, saveManualOrder } from '../lib/db'
import { applyDayOrder, bundleParts, groupByDay, isMovable, planDayOrder, unbundleParts } from '../lib/dayOrder'
import { dayHeading } from '../lib/dates'
import { eur } from '../lib/format'
import DragReorderList from './DragReorderList'
import { ErrorNotice, ListSkeleton } from './Feedback'
import Money from './Money'
import { focusRing } from './ui/styles'
import { errorText } from '../lib/errorText'

// Modo "Ordenar" do Registo: os movimentos do mês agrupados por dia; os que não
// têm hora arrastam-se pela pega dentro do seu dia (regras em lib/dayOrder.js).
// Cada largada grava logo; se falhar, volta à ordem anterior. `month` = { from, to }.
export default function DayOrderList({ month, onDone }) {
  const toast = useToast()
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [changed, setChanged] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const { from, to } = month

  useEffect(() => {
    let cancelled = false
    setError('')
    listMovementsPage({ limit: 1000, month: { from, to } })
      .then(({ rows: r }) => {
        if (!cancelled) setRows(r)
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err))
      })
    return () => {
      cancelled = true
    }
  }, [from, to, attempt])

  async function handleReorder(day, newItems) {
    // Partes do mesmo registo mexem-se juntas: desfaz os blocos pela nova ordem.
    const newDayRows = unbundleParts(newItems)
    const plan = planDayOrder(newDayRows)
    if (plan.error) {
      toast.error(t('order.timedLocked'))
      return
    }
    const before = rows
    // Mostra já a nova ordem: as linhas do dia passam a ser `newDayRows`.
    const updatedDay = applyDayOrder(newDayRows, plan.updates)
    setRows((prev) => {
      const others = prev.filter((r) => r.occurred_on !== day)
      const idx = prev.findIndex((r) => r.occurred_on === day)
      const out = [...others]
      out.splice(idx, 0, ...updatedDay)
      return out
    })
    try {
      await saveManualOrder(plan.updates)
      setChanged(true)
    } catch {
      setRows(before)
      toast.error(t('order.saveFailed'))
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs leading-snug text-label-2">{t('order.help')}</p>
        <button
          type="button"
          onClick={() => onDone(changed)}
          className={`-my-1 min-h-11 shrink-0 rounded-control bg-accent-fill px-4 font-semibold text-white ${focusRing}`}
        >
          {t('order.done')}
        </button>
      </div>

      {error ? (
        <ErrorNotice message={error} onRetry={() => setAttempt((n) => n + 1)} />
      ) : !rows ? (
        <ListSkeleton rows={5} />
      ) : rows.length === 0 ? (
        <p className="py-6 text-center text-label-2">{t('order.empty')}</p>
      ) : (
        groupByDay(rows).map(({ day, rows: dayRows }) => (
          <section key={day} aria-label={dayHeading(day)}>
            <h3 className="px-1 pb-1.5 text-xs font-semibold tracking-wide text-label-2 uppercase">
              {dayHeading(day)}
            </h3>
            <DragReorderList
              items={bundleParts(dayRows)}
              keyExtractor={(r) => `${r.source}:${r.id}`}
              onReorder={(next) => handleReorder(day, next)}
              className="grouped overflow-hidden rounded-group bg-surface"
              renderItem={(row, { isDragging, dragHandleProps }) => (
                <OrderRow row={row} isDragging={isDragging} dragHandleProps={dragHandleProps} />
              )}
            />
          </section>
        ))
      )}
    </div>
  )
}

function OrderRow({ row, isDragging, dragHandleProps }) {
  const movable = isMovable(row)
  const title =
    row.note ||
    row.category_name ||
    (row.source === 'transfer' ? t('kind.transfer') : row.friend_name) ||
    t('common.noNote')
  const sign = row.source === 'transfer' && !row.counts_as_expense ? '' : row.type === 'income' ? '+' : '-'
  const tone =
    row.source === 'transfer' && !row.counts_as_expense
      ? 'text-accent'
      : row.type === 'income'
        ? 'text-positive'
        : 'text-negative'

  return (
    <div className={`flex min-h-14 items-center gap-2 bg-surface pr-4 ${isDragging ? 'rounded-control' : ''}`}>
      {movable ? (
        <button
          type="button"
          aria-label={t('order.dragHandle', { name: title })}
          className="flex h-14 w-11 shrink-0 items-center justify-center text-label-3"
          {...dragHandleProps}
        >
          <GripVertical size={20} aria-hidden="true" />
        </button>
      ) : (
        <span
          className="flex h-14 w-11 shrink-0 items-center justify-center text-label-3"
          title={row.occurred_time ? t('order.timedHint') : t('order.fixedHint')}
        >
          {row.occurred_time ? <Clock size={17} aria-hidden="true" /> : <Link2 size={17} aria-hidden="true" />}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm font-medium text-label">
          {row.source === 'transfer' && <ArrowRightLeft size={13} className="shrink-0 text-accent" aria-hidden="true" />}
          {title}
        </p>
        {row.parts && (
          <p className="flex items-center gap-1 truncate text-xs text-label-2">
            <Split size={11} aria-hidden="true" className="shrink-0" />
            {t('order.parts', { n: row.parts.length })}
          </p>
        )}
        <p className="truncate text-xs text-label-2">
          {row.occurred_time ? row.occurred_time.slice(0, 5) : t('order.noTime')}
          {row.account_name && ` · ${row.account_name}`}
        </p>
      </div>
      <span className={`shrink-0 text-sm font-semibold ${tone}`}>
        <Money>{`${sign}${eur(row.amount)}`}</Money>
      </span>
    </div>
  )
}
