import { getLanguage, languageInfo } from '../i18n/index.js'
// Formatação de montantes. Único sítio onde se formata dinheiro — evita cada
// ecrã ter o seu toFixed(2), que dava "483.83 €" (ponto decimal, estilo inglês).
// O idioma e a moeda vêm do perfil (onboarding); por defeito pt-PT e euro:
// "483,83 €". O nome `eur` mantém-se por compatibilidade, mas formata na moeda
// ativa.
let activeLocale = 'pt-PT'
let activeCurrency = 'EUR'
let fmt = build()

function build() {
  // `always`: por defeito o português só separa os milhares a partir de 10 000, e "10 029,25 €" ficava ao
  // lado de "4164,25 €".
  const money = { style: 'currency', currency: activeCurrency, useGrouping: 'always' }
  return {
    currency: new Intl.NumberFormat(activeLocale, money),
    cents: new Intl.NumberFormat(activeLocale, { ...money, minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    whole: new Intl.NumberFormat(activeLocale, { ...money, minimumFractionDigits: 0, maximumFractionDigits: 0 }),
  }
}

// Muda o idioma de formatação e a moeda (ex.: ao carregar o perfil).
export function setFormat({ locale, currency } = {}) {
  try {
    const nextLocale = locale || activeLocale
    const nextCurrency = currency || activeCurrency
    new Intl.NumberFormat(nextLocale, { style: 'currency', currency: nextCurrency })
    activeLocale = nextLocale
    activeCurrency = nextCurrency
    fmt = build()
  } catch {
    // locale ou moeda inválidos: mantém o que estava
  }
}

export function getFormat() {
  return { locale: activeLocale, currency: activeCurrency }
}

// Símbolo da moeda ativa ("€", "$", "R$"), para rótulos como "Valor (€)".
export function currencySymbol() {
  return fmt.currency.formatToParts(0).find((p) => p.type === 'currency')?.value ?? activeCurrency
}

// Separador decimal do idioma ativo ("," em português, "." em inglês), para os campos de valor.
export function decimalSeparator() {
  return fmt.cents.formatToParts(1.5).find((p) => p.type === 'decimal')?.value ?? ','
}

export function eur(value) {
  const n = Number(value)
  // Zero normalizado: somas em vírgula flutuante dão -5.5e-17 e o Intl mostraria "-0,00 €".
  return fmt.currency.format(Math.abs(n) < 0.005 ? 0 : n)
}

// Montante redondo, sem cêntimos: "10 €".
export function eurWhole(value) {
  return fmt.whole.format(value)
}

// Contagem com os milhares separados: "1 234".
export function count(value) {
  return Number(value).toLocaleString(activeLocale, { useGrouping: 'always', maximumFractionDigits: 0 })
}

// Montante com sinal explícito ("+479,02 €" / "-11,06 €"), para saldos e totais.
export function eurSigned(value) {
  const n = Number(value)
  const sign = Math.abs(n) < 0.005 ? '' : n < 0 ? '-' : '+'
  return `${sign}${eur(Math.abs(n))}`
}

// Versão compacta para as células do calendário, onde há pouco espaço: com
// cêntimos abaixo de 100 ("-11,06€", "-0,79€") e inteiros a partir daí
// ("-209€"), onde os cêntimos já não mudam nada. Sem arredondar a pequenos
// gastos para "-0€". Com `signed`, os valores positivos levam "+".
export function eurCompact(value, { signed = false } = {}) {
  const n = Number(value)
  const abs = Math.abs(n)
  const body = (abs < 100 ? fmt.cents : fmt.whole).format(abs).replace(/\s/g, '')
  const isZero = abs < 0.005
  const sign = isZero ? '' : n < 0 ? '-' : signed ? '+' : ''
  return `${sign}${body}`
}

// 'YYYY-MM-DD' -> '29/10/2026', sem passar por Date (sem desvios de fuso).
export function ptDate(iso) {
  const [year, month, day] = iso.split('-')
  return `${day}/${month}/${year}`
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

// 'YYYY-MM-DD' -> '19 out' (ou '19 out 2026' com `withYear`), sem passar por
// Date, para não haver desvios de fuso.
export function shortDate(iso, { withYear = false } = {}) {
  const [year, month, day] = iso.split('-').map(Number)
  // Em português mantém-se a forma curta da app ("19 out"); nos outros idiomas
  // usa-se o nome curto do mês desse idioma ("19 Oct").
  const monthName =
    getLanguage() === 'pt'
      ? MONTHS[month - 1]
      : new Date(2000, month - 1, 1).toLocaleDateString(languageInfo().locale, { month: 'short' }).replace('.', '')
  return `${day} ${monthName}${withYear ? ` ${year}` : ''}`
}

// Data de uma linha de lista: "22 dez 15:30", com o ano só quando não é o atual.
export function listDate(iso, time, now = new Date()) {
  const day = shortDate(iso, { withYear: !iso.startsWith(`${now.getFullYear()}-`) })
  return time ? `${day} ${time.slice(0, 5)}` : day
}
