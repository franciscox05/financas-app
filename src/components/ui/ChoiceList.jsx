import { Check } from 'lucide-react'
import { labelClass } from './styles'

// Escolher uma opção entre poucas, cada uma com título e, se for preciso, uma explicação: linhas numa só
// caixa com um visto na escolhida, como nas Definições do iOS. `legend` é a pergunta; com `hideLegend`
// fica só para leitores de ecrã. `bare` tira o fundo próprio (quando já está dentro de um cartão).
export default function ChoiceList({ id, name, legend, hideLegend = false, options, value, onChange, disabled = false, hidden = false, bare = false }) {
  return (
    <fieldset id={id} disabled={disabled} hidden={hidden} className="min-w-0 disabled:opacity-50">
      <legend className={hideLegend ? 'sr-only' : labelClass}>{legend}</legend>
      <ul className={`grouped ${bare ? '-mx-4' : 'overflow-hidden rounded-control bg-fill'}`}>
        {options.map((opt) => {
          const checked = opt.value === value
          return (
            <li key={String(opt.value)}>
              <label className="flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-accent">
                <input
                  type="radio"
                  name={name}
                  value={String(opt.value)}
                  checked={checked}
                  onChange={() => onChange(opt.value)}
                  className="sr-only"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-base leading-snug text-label">{opt.title}</span>
                  {opt.hint && <span className="block text-xs leading-snug text-label-2">{opt.hint}</span>}
                </span>
                <Check size={18} strokeWidth={2.6} aria-hidden="true" className={`shrink-0 text-accent ${checked ? '' : 'invisible'}`} />
              </label>
            </li>
          )
        })}
      </ul>
    </fieldset>
  )
}
