import { useMemo, useState } from 'react'
import { hiddenMoney, usePrivacy } from '../context/privacyContext'
import { t } from '../i18n'
import { dayHeading, monthKey, weekdayShort } from '../lib/dates'
import { eurCompact, eurSigned } from '../lib/format'
import { dayReceipt } from '../lib/receipt'
import Money from './Money'
import MovementButton from './MovementButton'
import { ReceiptButton } from './receipt/ReceiptSheet'
import Group from './ui/Group'
import { textButton } from './ui/styles'

const toneOf = (value) => (value >= 0 ? 'text-positive' : 'text-negative')

// Resumo do dia aberto: num dia só de gastos (ou só de ganhos) basta o total;
// num dia misto discrimina Ganhos / Gastos / Saldo, porque o número da célula
// do calendário é só o saldo líquido e não diz de onde vem.
function DaySummary({ entry }) {
  const net = entry.income - entry.expense
  const mixed = entry.income > 0 && entry.expense > 0
  const lines = [
    ...(mixed
      ? [
          { label: t('list.incomes'), value: entry.income },
          { label: t('list.expenses'), value: -entry.expense },
        ]
      : []),
    { label: t(mixed ? 'cal.dayBalance' : 'cal.dayTotal'), value: net, bold: true },
  ]
  return (
    <dl className="space-y-0.5 border-t border-separator pt-2 text-sm">
      {lines.map(({ label, value, bold }) => (
        <div key={label} className={`flex items-center justify-between gap-2 ${bold ? 'font-semibold' : ''}`}>
          <dt className="text-label-2">{label}</dt>
          <dd className={`amount ${toneOf(value)}`}>
            <Money>{eurSigned(value)}</Money>
          </dd>
        </div>
      ))}
    </dl>
  )
}

// Calendário do mês: cada dia mostra o saldo desse dia (verde se ≥ 0, vermelho se negativo), hoje leva
// um anel, e tocar num dia mostra os movimentos dele. `occurred_on` lê-se diretamente da string, sem
// criar datas (ver o desvio de fuso em lib/dates.js).
export default function MonthCalendar({ monthDate, transactions, onOpen }) {
  const { hidden } = usePrivacy()
  const [selectedDay, setSelectedDay] = useState(null)

  const daysInMonth = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate()
  const firstWeekday = (new Date(monthDate.getFullYear(), monthDate.getMonth(), 1).getDay() + 6) % 7
  const now = new Date()
  const todayDay = monthKey(monthDate) === monthKey(now) ? now.getDate() : null

  const byDay = useMemo(() => {
    const map = new Map()
    for (const tx of transactions) {
      const day = Number(tx.occurred_on.slice(8, 10))
      const entry = map.get(day) ?? { income: 0, expense: 0, txs: [] }
      entry[tx.type === 'income' ? 'income' : 'expense'] += Number(tx.amount)
      entry.txs.push(tx)
      map.set(day, entry)
    }
    return map
  }, [transactions])

  const cells = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)]
  const isoDay = (day) => `${monthKey(monthDate)}-${String(day).padStart(2, '0')}`
  const selected = selectedDay ? byDay.get(selectedDay) : null

  return (
    <Group header={t('cal.title')}>
      <div className="grid grid-cols-7 gap-1 text-center text-2xs text-label-2" aria-hidden="true">
        {[1, 2, 3, 4, 5, 6, 7].map((weekday) => (
          <div key={weekday}>{weekdayShort(weekday)}</div>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1">
        {cells.map((day, i) => {
          if (day === null) return <div key={`blank-${i}`} />
          const entry = byDay.get(day)
          const net = entry && entry.income - entry.expense
          const isSelected = selectedDay === day
          const isToday = day === todayDay
          return (
            <button
              key={day}
              type="button"
              onClick={() => setSelectedDay(isSelected ? null : day)}
              aria-pressed={isSelected}
              aria-current={isToday ? 'date' : undefined}
              aria-label={dayHeading(isoDay(day))}
              aria-describedby={entry ? `cal-${day}` : undefined}
              className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-control py-1 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${
                isToday ? 'font-bold ring-2 ring-accent ring-inset' : ''
              } ${isSelected ? 'bg-accent-fill text-white' : entry ? 'bg-fill text-label hover:bg-fill-strong' : 'text-label-2'}`}
            >
              {day}
              {entry && (
                <span id={`cal-${day}`} className={`amount text-2xs font-medium tracking-tight ${isSelected ? '' : toneOf(net)}`}>
                  <Money mask="••">{eurCompact(net, { signed: true })}</Money>
                </span>
              )}
            </button>
          )
        })}
      </div>

      {selectedDay && (
        <div className="mt-3 border-t border-separator pt-3">
          <h3 className="text-sm font-semibold text-label first-letter:uppercase">{dayHeading(isoDay(selectedDay))}</h3>
          {selected ? (
            <>
              <ul className="divide-y divide-separator">
                {selected.txs.map((tx) => (
                  <li key={tx.id}>
                    <MovementButton
                      title={tx.note || tx.categories?.name || t('common.noNote')}
                      meta={[tx.occurred_time?.slice(0, 5), tx.note && (tx.categories?.name ?? t('common.noCategory')), tx.accounts?.name]}
                      amount={eurSigned(tx.type === 'income' ? tx.amount : -tx.amount)}
                      tone={toneOf(tx.type === 'income' ? tx.amount : -tx.amount)}
                      onClick={() => onOpen?.(tx)}
                    />
                  </li>
                ))}
              </ul>
              {selected.txs.length > 1 && <DaySummary entry={selected} />}
              <ReceiptButton
                className={`${textButton} mt-1 -mb-2 -ml-4 inline-flex items-center gap-1.5`}
                make={() => dayReceipt({ iso: isoDay(selectedDay), entry: selected, money: hidden ? hiddenMoney : eurSigned })}
              />
            </>
          ) : (
            <p className="py-2 text-sm text-label-2">{t('cal.noTx')}</p>
          )}
        </div>
      )}
    </Group>
  )
}
