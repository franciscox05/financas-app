import { Plus, X } from 'lucide-react'
import { t } from '../i18n'
import { focusRing, inputClass, labelClass } from './ui/styles'

// Hora atual 'HH:MM' (hora local do dispositivo).
function nowHHMM() {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// Hora opcional. Vazio = "agora" (o movimento fica pela ordem de registo, como
// sempre); com hora mostra o campo e um "x" para voltar a automático. Mesmo
// padrão do OptionalDateField, porque o <input type="time"> do iOS também não
// volta a vazio sozinho.
export default function OptionalTimeField({ id, label, value, onChange }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {value ? (
        <div className="flex gap-2">
          <input
            id={id}
            type="time"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={inputClass}
          />
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label={t('time.clear')}
            className={`pressable grid size-11 shrink-0 place-items-center rounded-control text-label-2 ${focusRing}`}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <button
          id={id}
          type="button"
          onClick={() => onChange(nowHHMM())}
          className={`pressable flex min-h-11 w-full items-center gap-1.5 rounded-control bg-fill px-3.5 text-sm font-medium text-accent ${focusRing}`}
        >
          <Plus size={16} aria-hidden="true" />
          {t('time.set')}
        </button>
      )}
    </div>
  )
}
