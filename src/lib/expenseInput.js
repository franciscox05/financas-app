// Texto de um campo de valor -> número escrito com ponto ("1234.5"), que é como as contas o leem.
// Aceita vírgula ou ponto (o teclado do iPhone dá um ou outro, conforme a região), milhares colados
// de outro sítio ("1.234,50 €") e não deixa passar dos cêntimos. Ver components/ui/AmountInput.jsx.
export function cleanAmount(raw) {
  let text = String(raw ?? '').replace(/[^\d.,]/g, '')
  // Segundo separador acabado de escrever ("12,5,"): ignora-se.
  if (/[.,].*[.,]$/.test(text)) text = text.slice(0, -1)
  const at = Math.max(text.lastIndexOf('.'), text.lastIndexOf(','))
  if (at === -1) return text
  const whole = text.slice(0, at)
  // O mesmo separador repetido só pode ser o dos milhares ("1.234.567").
  if (whole.includes(text[at])) return text.replace(/[.,]/g, '')
  return `${whole.replace(/[.,]/g, '')}.${text.slice(at + 1, at + 3)}`
}

// Valor de um gasto escrito pelo utilizador: aceita vírgula ou ponto decimal,
// arredonda a cêntimos inteiros. Devolve null se vazio, não numérico, <= 0.
export function parseExpenseAmount(raw) {
  const text = String(raw ?? '').trim().replace(',', '.')
  if (text === '') return null
  const value = Math.round(Number(text) * 100) / 100
  if (!Number.isFinite(value) || value <= 0) return null
  return value
}
