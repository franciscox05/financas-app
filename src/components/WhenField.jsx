import { Clock } from 'lucide-react'
import { t } from '../i18n'
import { toIsoDate, today } from '../lib/dates'
import Field, { FieldError } from './ui/Field'
import Segmented from './ui/Segmented'
import { focusRing, inputClass } from './ui/styles'

function yesterday() {
  const now = new Date()
  return toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
}

// Dia do registo (hoje, ontem ou outro), sem nenhum marcado à partida. A hora é opcional: só aparece a
// quem toca no relógio. `entry` = os campos do formulário do Registo (lib/entryForm.js).
export default function WhenField({ entry, onChange, errorFor }) {
  const { occurredOn, otherDay, occurredTime, timeOn } = entry
  const days = { today: today(), yesterday: yesterday() }
  const near = Object.keys(days).find((key) => days[key] === occurredOn)
  // Enquanto se escolhe outro dia o campo fica aberto, mesmo que passe por hoje ou por ontem.
  const picked = otherDay ? 'other' : occurredOn ? (near ?? 'other') : ''

  function pick(key) {
    if (key === picked) return
    onChange({ otherDay: key === 'other', occurredOn: days[key] ?? '' })
  }

  const describedBy = (id) => (errorFor(id) ? `${id}-error` : undefined)

  return (
    <div>
      <div className="flex gap-2">
        <Segmented
          id="qe-day"
          tabIndex={-1}
          aria-describedby={describedBy('qe-day')}
          label={t('common.date')}
          value={picked}
          onChange={pick}
          options={[
            { value: 'today', label: t('day.today') },
            { value: 'yesterday', label: t('day.yesterday') },
            { value: 'other', label: t('day.other') },
          ]}
          className="min-w-0 flex-1"
        />
        <button
          type="button"
          aria-label={t('time.set')}
          aria-pressed={timeOn}
          onClick={() => onChange({ timeOn: !timeOn, occurredTime: '' })}
          className={`pressable grid size-11 shrink-0 place-items-center rounded-control bg-fill ${timeOn ? 'text-accent' : 'text-label-2'} ${focusRing}`}
        >
          <Clock size={18} strokeWidth={1.9} aria-hidden="true" />
        </button>
      </div>
      <FieldError id="qe-day" error={errorFor('qe-day')} />
      {(picked === 'other' || timeOn) && (
        <div className="mt-3 grid grid-cols-2 gap-3">
          {picked === 'other' && (
            <Field id="qe-date" label={t('common.date')} error={errorFor('qe-date')}>
              <input
                id="qe-date"
                type="date"
                autoFocus={!occurredOn}
                value={occurredOn}
                onChange={(e) => onChange({ otherDay: true, occurredOn: e.target.value })}
                aria-invalid={Boolean(errorFor('qe-date'))}
                aria-describedby={describedBy('qe-date')}
                className={inputClass}
              />
            </Field>
          )}
          {timeOn && (
            <Field id="qe-time" label={t('time.label')} error={errorFor('qe-time')}>
              <input
                id="qe-time"
                type="time"
                autoFocus={!occurredTime}
                value={occurredTime}
                onChange={(e) => onChange({ occurredTime: e.target.value })}
                aria-invalid={Boolean(errorFor('qe-time'))}
                aria-describedby={describedBy('qe-time')}
                className={inputClass}
              />
            </Field>
          )}
        </div>
      )}
    </div>
  )
}
