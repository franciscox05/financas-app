import { focusRing } from './styles'

// Interruptor ao estilo iOS (o mesmo desenho do de AppLockSection), para as
// linhas das Definições. Alvo de toque de 44 px de altura à volta do botão.
export default function Switch({ checked, onChange, disabled = false, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative my-[6.5px] h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200 disabled:opacity-40 motion-reduce:transition-none ${
        checked ? 'bg-positive' : 'bg-fill-strong'
      } ${focusRing}`}
    >
      <span
        aria-hidden="true"
        className={`absolute top-[2px] left-[2px] size-[27px] rounded-full bg-white shadow transition-transform duration-200 motion-reduce:transition-none ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  )
}
