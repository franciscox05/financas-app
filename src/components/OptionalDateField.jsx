import { t } from '../i18n'
import { Plus, X } from 'lucide-react'
import { today } from '../lib/dates'
import { focusRing, inputClass, labelClass } from './ui/styles'

// Data opcional que se pode mesmo apagar: o <input type="date"> do iOS preenche o dia de hoje ao
// tocar e não tem como voltar a vazio. Vazio mostra só um botão; com data mostra o campo e um "x".
export default function OptionalDateField({ id, label, value, onChange, addLabel }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {value ? (
        <div className="flex gap-2">
          <input
            id={id}
            type="date"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={inputClass}
          />
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label={t('date.remove', { label })}
            className={`pressable grid size-11 shrink-0 place-items-center rounded-control text-label-2 ${focusRing}`}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <button
          id={id}
          type="button"
          onClick={() => onChange(today())}
          className={`pressable flex min-h-11 w-full items-center gap-1.5 rounded-control bg-fill px-3.5 text-sm font-medium text-accent ${focusRing}`}
        >
          <Plus size={16} aria-hidden="true" />
          {addLabel ?? t('date.set')}
        </button>
      )}
    </div>
  )
}
