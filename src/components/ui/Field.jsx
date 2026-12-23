import { labelClass } from './styles'

// Etiqueta + campo + mensagem de erro por baixo do próprio campo. `hint` é um texto pequeno à frente
// da etiqueta (ex.: "sugerida"). O campo recebe o mesmo `id` e deve ter `aria-invalid` com o erro.
export default function Field({ id, label, hint, error, children }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={labelClass}>
        {label}
        {hint && <span className="font-normal"> · {hint}</span>}
      </label>
      {children}
      <FieldError id={id} error={error} />
    </div>
  )
}

export function FieldError({ id, error }) {
  if (!error) return null
  return (
    <p id={`${id}-error`} role="alert" className="mt-1 text-xs leading-snug text-negative">
      {error}
    </p>
  )
}
