import { cleanAmount } from '../../lib/expenseInput'
import { decimalSeparator } from '../../lib/format'

// Campo de valor de toda a app. `value` anda sempre com ponto ("12.5"), pronto para `Number()`; no
// ecrã aparece o separador do idioma ("12,5"). É texto com teclado decimal, e não type="number": com
// esse, no iOS em português, a vírgula chegava vazia e o valor perdia-se.
export default function AmountInput({ value, onChange, className = '', ...props }) {
  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={cleanAmount(value).replace('.', decimalSeparator())}
      onChange={(e) => onChange(cleanAmount(e.target.value))}
      className={`amount ${className}`}
      {...props}
    />
  )
}
