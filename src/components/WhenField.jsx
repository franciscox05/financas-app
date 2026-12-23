import { CalendarClock, ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { t } from '../i18n'
import { toIsoDate, today } from '../lib/dates'
import { shortDate } from '../lib/format'
import OptionalTimeField from './OptionalTimeField'
import { focusRing, inputClass, labelClass } from './ui/styles'

function yesterday() {
  const now = new Date()
  return toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
}

function describe(date, time) {
  const now = today()
  const day =
    !date || date === now
      ? t('day.today')
      : date === yesterday()
        ? t('day.yesterday')
        : shortDate(date, { withYear: date.slice(0, 4) !== now.slice(0, 4) })
  if (time) return `${day}, ${time}`
  return !date || date === now ? `${day}, ${t('when.now')}` : day
}

// Data e hora numa só linha ("Hoje, agora"), que abre os dois campos ao tocar: quase tudo se regista
// na hora. `date` vazio = hoje (a data certa é a do momento em que se grava).
export default function WhenField({ date, time, onDate, onTime }) {
  const [open, setOpen] = useState(Boolean(date || time))
  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`flex min-h-11 w-full items-center gap-2 rounded-control bg-fill px-3.5 text-left text-label ${focusRing}`}
      >
        <CalendarClock size={18} strokeWidth={1.9} aria-hidden="true" className="shrink-0 text-label-2" />
        <span className="min-w-0 flex-1 truncate">
          <span className="sr-only">{t('when.label')}: </span>
          {describe(date, time)}
        </span>
        <ChevronDown
          size={17}
          aria-hidden="true"
          className={`shrink-0 text-label-2 transition-transform duration-150 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label htmlFor="qe-date" className={labelClass}>
              {t('common.date')}
            </label>
            <input
              id="qe-date"
              type="date"
              value={date || today()}
              onChange={(e) => onDate(e.target.value === today() ? '' : e.target.value)}
              className={inputClass}
            />
          </div>
          <OptionalTimeField id="qe-time" label={t('time.label')} value={time} onChange={onTime} />
        </div>
      )}
    </div>
  )
}
