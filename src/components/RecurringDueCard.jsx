import { ChevronDown, Pencil, Repeat } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMoneyText } from '../context/privacyContext'
import { useToast } from '../context/toastContext'
import { useT } from '../i18n'
import { today } from '../lib/dates'
import { launchRecurring, listRecurring, markRecurringDone, releaseRecurringMonth } from '../lib/db'
import { errorText } from '../lib/errorText'
import { parseExpenseAmount } from '../lib/expenseInput'
import { eur, shortDate } from '../lib/format'
import { dueOccurrences } from '../lib/recurring'
import Money from './Money'
import AmountInput from './ui/AmountInput'
import { focusRing, inputClass, primaryButton } from './ui/styles'

const nameOf = (rec) => rec.note || rec.categories?.name || ''

// Registo → recorrentes cujo dia já chegou e que ainda não foram lançados. Um só mostra-se logo;
// vários ficam numa linha ("3 por lançar") que abre ao tocar. Lançar cria a transação com a data do
// dia do recorrente (não a de hoje), e o valor pode ser corrigido antes (luz, água).
export default function RecurringDueCard({ onLaunched }) {
  const t = useT()
  const toast = useToast()
  const money = useMoneyText()
  const [list, setList] = useState([])
  const [busy, setBusy] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [amounts, setAmounts] = useState({}) // { id: valor escrito }, só dos que se corrigiram

  const load = useCallback(() => {
    listRecurring()
      .then(setList)
      .catch(() => {}) // sem rede: fica o que lá estava
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const due = dueOccurrences(list, today())
  if (due.length === 0) return null
  const open = expanded || due.length === 1

  async function launch(items) {
    const ready = items.map(({ rec, ...rest }) => ({
      ...rest,
      rec: rec.id in amounts ? { ...rec, amount: parseExpenseAmount(amounts[rec.id]) } : rec,
    }))
    if (ready.some(({ rec }) => rec.amount === null)) {
      toast.error(t('rec.invalidAmount'))
      return
    }
    setBusy(true)
    let launched = 0
    try {
      for (const { rec, month, date } of ready) {
        const { alreadyLaunched } = await launchRecurring(rec, month, date)
        if (alreadyLaunched) toast.info(t('rec.due.already'))
        else launched += 1
      }
      if (launched > 0) {
        toast.success(launched === 1 ? t('rec.due.launched', { name: nameOf(ready[0].rec) }) : t('rec.due.launchedMany', { n: launched }), { compact: true })
      }
    } catch (err) {
      toast.error(t('rec.due.error', { message: errorText(err) }))
    } finally {
      setBusy(false)
      load()
      if (launched > 0) onLaunched?.()
    }
  }

  async function skip({ rec, month }) {
    setBusy(true)
    try {
      const { alreadyLaunched } = await markRecurringDone(rec, month)
      if (alreadyLaunched) toast.info(t('rec.due.already'))
      else {
        toast.success(t('rec.due.skipped'), {
          action: {
            label: t('common.undo'),
            onClick: () =>
              releaseRecurringMonth(rec)
                .then(load)
                .catch((err) => toast.error(t('common.undoFailed', { msg: errorText(err) }))),
          },
        })
      }
    } catch (err) {
      toast.error(t('rec.due.error', { message: errorText(err) }))
    } finally {
      setBusy(false)
      load()
    }
  }

  const title = (
    <>
      <Repeat size={18} strokeWidth={2.2} aria-hidden="true" className="shrink-0 text-accent" />
      <span className="flex-1">{due.length === 1 ? t('rec.due.one') : t('rec.due.many', { n: due.length })}</span>
    </>
  )
  const titleClass = 'flex min-h-11 w-full items-center gap-2 text-left text-sm font-semibold text-label'
  const actionClass = `min-h-11 shrink-0 rounded-control px-3.5 text-sm font-semibold text-accent disabled:opacity-50 ${focusRing}`

  return (
    <section aria-label={t('rec.due.title')} className="rounded-group bg-surface px-4 py-1.5">
      {due.length === 1 ? (
        <h2 className={titleClass}>{title}</h2>
      ) : (
        <h2>
          <button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={open} className={`${titleClass} rounded-control ${focusRing}`}>
            {title}
            <ChevronDown
              size={18}
              aria-hidden="true"
              className={`shrink-0 text-label-2 transition-transform duration-150 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
            />
          </button>
        </h2>
      )}
      {open && (
        <>
          <ul className="divide-y divide-separator">
            {due.map((item) => {
              const { rec, date } = item
              const name = nameOf(rec)
              return (
                <li key={rec.id} className="py-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm text-label">{name}</p>
                      <p className="truncate text-xs text-label-2">
                        {shortDate(date)} · {rec.accounts?.name}
                      </p>
                    </div>
                    {rec.id in amounts ? (
                      <AmountInput
                        autoFocus
                        aria-label={t('rec.due.amountOf', { name })}
                        value={amounts[rec.id]}
                        onChange={(text) => setAmounts((prev) => ({ ...prev, [rec.id]: text }))}
                        className={`${inputClass} w-28! shrink-0 text-right`}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAmounts((prev) => ({ ...prev, [rec.id]: Number(rec.amount).toFixed(2) }))}
                        aria-label={t('rec.due.changeAmount', { name, value: money(rec.amount) })}
                        className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-control ${focusRing}`}
                      >
                        <span className={`amount text-sm font-semibold ${rec.type === 'income' ? 'text-positive' : 'text-negative'}`}>
                          <Money>{`${rec.type === 'income' ? '+' : '-'}${eur(rec.amount)}`}</Money>
                        </span>
                        <Pencil size={14} aria-hidden="true" className="text-label-2" />
                      </button>
                    )}
                  </div>
                  <div className="mt-1 flex justify-end gap-2">
                    <button type="button" disabled={busy} onClick={() => skip(item)} className={actionClass}>
                      {t('rec.due.skip')}
                    </button>
                    <button type="button" disabled={busy} onClick={() => launch([item])} className={`bg-fill ${actionClass}`}>
                      {t('rec.due.launch')}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="flex items-center justify-between gap-3 pb-1.5">
            <Link to="/gestao/recorrentes" className={`-ml-3.5 ${actionClass} inline-flex items-center font-medium`}>
              {t('rec.due.manage')}
            </Link>
            {due.length > 1 && (
              <button type="button" disabled={busy} onClick={() => launch(due)} className={primaryButton}>
                {t('rec.due.launchAll')}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  )
}
