import { toIsoDate } from './dates.js'

// Pesquisa da lista do Registo, aplicada no servidor sobre todo o histórico. Cada palavra é uma
// condição e têm de bater todas certas: texto (nota, categoria, conta, amigo; sem acentos), valor
// ("12,50", "1150", ">50"), mês ("maio", "maio 2025"), ano ou dia ("25/12").
const MONTHS = [
  ['janeiro', 'january'], ['fevereiro', 'february'], ['marco', 'march'], ['abril', 'april'],
  ['maio', 'may'], ['junho', 'june'], ['julho', 'july'], ['agosto', 'august'],
  ['setembro', 'september'], ['outubro', 'october'], ['novembro', 'november'], ['dezembro', 'december'],
]
const COMPARE = { '>': 'gt', '>=': 'gte', '<': 'lt', '<=': 'lte', '=': 'eq' }

const normalize = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const fullYear = (text) => (text.length === 2 ? 2000 + Number(text) : Number(text))
const range = (from, to) => ({ from: toIsoDate(from), to: toIsoDate(to) })

// "12,50", "12.5", "1.150", "1.150,50", com ou sem €. null se não for um valor.
function parseAmount(word) {
  const text = word.replace(/€$/, '')
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(text)) return Number(text.replace(/\./g, '').replace(',', '.'))
  return /^\d+([.,]\d{1,2})?$/.test(text) ? Number(text.replace(',', '.')) : null
}

// Um número sozinho pode ser um valor, um pedaço da nota ou um ano: serve qualquer um.
function numberFilter(word, value, thisYear) {
  const options = [`search_text.ilike."*${word.replace(/€$/, '')}*"`]
  if (Number.isInteger(value)) {
    options.push(`and(amount.gte.${value},amount.lt.${value + 1})`) // "15" também encontra 15,40 €
    if (value >= 2000 && value <= thisYear + 1) options.push(`and(occurred_on.gte.${value}-01-01,occurred_on.lt.${value + 1}-01-01)`)
  } else {
    options.push(`amount.eq.${value}`)
  }
  return options.join(',')
}

// Devolve { dates: { from, to } | null, compare: [{ op, value }], anyOf: [filtro PostgREST], terms: [texto] }.
export function parseSmartQuery(query, now = new Date()) {
  const result = { dates: null, compare: [], anyOf: [], terms: [] }
  const words = normalize(query).split(/\s+/).filter(Boolean)

  for (let i = 0; i < words.length; i++) {
    const word = words[i]
    const comparison = word.match(/^([<>]=?|=)(.+)$/)
    const compared = comparison && parseAmount(comparison[2])
    const day = word.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?$/)
    const month = MONTHS.findIndex((names) => names.includes(word))
    const value = parseAmount(word)

    if (compared !== null && comparison) {
      result.compare.push({ op: COMPARE[comparison[1]], value: compared })
    } else if (day && !result.dates && Number(day[2]) >= 1 && Number(day[2]) <= 12) {
      // Sem ano, é a última vez que esse dia passou.
      const m = Number(day[2]) - 1
      let year = day[3] ? fullYear(day[3]) : now.getFullYear()
      if (!day[3] && new Date(year, m, Number(day[1])) > now) year -= 1
      result.dates = range(new Date(year, m, Number(day[1])), new Date(year, m, Number(day[1]) + 1))
    } else if (month !== -1 && !result.dates) {
      const next = words[i + 1]
      const hasYear = Boolean(next && /^(\d{4}|\d{2})$/.test(next))
      const year = hasYear ? fullYear(next) : now.getFullYear() - (month > now.getMonth() ? 1 : 0)
      if (hasYear) i++
      result.dates = range(new Date(year, month, 1), new Date(year, month + 1, 1))
    } else if (value !== null) {
      result.anyOf.push(numberFilter(word, value, now.getFullYear()))
    } else {
      result.terms.push(word)
    }
  }
  return result
}
