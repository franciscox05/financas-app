import { decimalSeparator } from './format.js'

// CSV para abrir numa folha de cálculo: onde a vírgula é a casa decimal (português), as colunas separam-se
// por ponto e vírgula, que é o que o Excel espera nesses países.

// Uma nota que comece assim era lida como fórmula, e pode ter sido escrita por outra pessoa.
const FORMULA = /^[=+\-@\t\r]/

function field(value, { separator, decimal }) {
  if (typeof value === 'number') return value.toFixed(2).replace('.', decimal)
  const text = String(value ?? '')
  const safe = FORMULA.test(text) ? `'${text}` : text
  return safe.includes(separator) || /["\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

// `headers`: [{ label, value: (linha) => texto ou número }]. Os números saem com duas casas.
export function toCsv(rows, headers) {
  const decimal = decimalSeparator()
  const style = { decimal, separator: decimal === ',' ? ';' : ',' }
  const line = (values) => values.map((v) => field(v, style)).join(style.separator)
  // A marca no início diz ao Excel que os acentos estão em UTF-8.
  return `\uFEFF${[line(headers.map((h) => h.label)), ...rows.map((row) => line(headers.map((h) => h.value(row))))].join('\r\n')}`
}
