import { languageInfo, t } from '../i18n/index.js'

export function monthStart(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

export function addMonths(date, n) {
  return new Date(date.getFullYear(), date.getMonth() + n, 1)
}

// Formata em hora LOCAL (YYYY-MM-DD). toISOString() converte para UTC e, num fuso
// com offset positivo (ex.: Portugal no verão), faz recuar a meia-noite local para
// o dia anterior (1 de outubro 00:00 -> "09-30").
export function toIsoDate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function today() {
  return toIsoDate(new Date())
}

// O mês dentro de uma frase: "Relatório de dezembro de 2026" ("Report for December 2026").
export function monthText(date) {
  return date.toLocaleDateString(languageInfo().locale, { month: 'long', year: 'numeric' })
}

// O mês sozinho, num título ou num botão: "Dezembro de 2026".
export function monthLabel(date) {
  const label = monthText(date)
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

// O contrário de `monthKey`: "2026-11" num endereço passa a 1 de novembro de 2026; null se não for um mês.
export function parseMonthKey(text) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(text ?? '')
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, 1) : null
}

export function endOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0)
}

// Título de um dia (YYYY-MM-DD) nas listas por dia: "Hoje", "Ontem" ou
// "sábado, 28 de novembro" no idioma ativo.
export function dayHeading(iso, now = new Date()) {
  if (iso === toIsoDate(now)) return t('day.today')
  const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (iso === toIsoDate(y)) return t('day.yesterday')
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(languageInfo().locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

// O mês (1 a 12) a meio de uma frase: "janeiro" / "January".
export function monthWord(month) {
  return new Date(2000, month - 1, 1).toLocaleDateString(languageInfo().locale, { month: 'long' })
}

// Nome do mês (1 a 12) num título: "Janeiro" / "January".
export function monthName(month) {
  const name = monthWord(month)
  return name.charAt(0).toUpperCase() + name.slice(1)
}

// Um dia dentro de uma frase, a partir de YYYY-MM-DD: "24 de dezembro" / "24 December".
export function dayMonth(iso) {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(languageInfo().locale, { day: 'numeric', month: 'long' })
}

// O dia da semana de YYYY-MM-DD.
export const weekdayOf = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return ((new Date(y, m - 1, d).getDay() + 6) % 7) + 1 // 1 = segunda
}

// Dia da semana (1 = segunda) no idioma ativo: "sábado", ou "Sáb" para onde há pouco espaço. 1/1/2024 foi
// uma segunda-feira.
export function weekdayName(weekday) {
  return new Date(2024, 0, weekday).toLocaleDateString(languageInfo().locale, { weekday: 'long' })
}

export function weekdayShort(weekday) {
  const name = weekdayName(weekday)
  return name.charAt(0).toUpperCase() + name.slice(1, 3)
}

export function shortMonthLabel(date) {
  return date.toLocaleDateString(languageInfo().locale, { month: 'short' }).replace('.', '')
}
