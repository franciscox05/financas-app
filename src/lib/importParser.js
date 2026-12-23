// Extrai transações do formato de texto que o Francisco usava nas Notas do
// iPhone: "Dia N ±valor€ descrição", uma por linha. Tudo o resto (cabeçalho
// do mês, bloco de resumo manual com Rendimentos/Gastos/Balanço) é ignorado
// de propósito — não corresponde ao padrão, por isso nunca entra na lista.
import { parseAmountText } from './csvImportParser.js'

// O valor pode trazer milhares ("1.200,50€", "1 200€"). Com espaço, só se vier o € a seguir: sem ele,
// "20 100 laranjas" seria lido como vinte mil.
const LINE_PATTERN = /^Dia\s+(\d{1,2})\s*([+-])\s*(\d{1,3}(?:[ \u00A0\u202F]\d{3})+(?:,\d{1,2})?(?=\s*€)|\d[\d.,]*)\s*€?\s*(.*)$/i

const MONTH_NAME_TO_NUMBER = {
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6,
  julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
}

function normalizeSimple(text) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

// Deteta o cabeçalho do mês ("Maio 25", "Junho de 2026") no texto colado, para
// usar como fonte de verdade em vez de confiar só no dropdown de mês/ano —
// que pode voltar ao mês atual por defeito se a app recarregar/reiniciar
// entretanto (já aconteceu: Maio 2025 foi importado como Outubro 2026
// porque o dropdown tinha voltado ao mês corrente sem o utilizador notar).
export function detectMonthHeader(text) {
  for (const line of text.split('\n')) {
    const match = line.trim().match(/^([A-Za-zÀ-ÿ]+)\s+(?:de\s+)?(20\d{2}|\d{2})$/i)
    if (!match) continue
    const monthNum = MONTH_NAME_TO_NUMBER[normalizeSimple(match[1])]
    if (!monthNum) continue
    return { month: monthNum, year: match[2].length === 4 ? Number(match[2]) : 2000 + Number(match[2]) }
  }
  return null
}

function parseLine(line) {
  const match = line.trim().match(LINE_PATTERN)
  if (!match) return null
  const [, day, sign, amountText, note] = match
  const amount = parseAmountText(amountText)
  if (!amount) return null
  return { day: Number(day), sign, amount, note: note.trim() }
}

export function parseMonthText(text) {
  return text.split('\n').map(parseLine).filter(Boolean)
}

const dayExists = (day, year, month) => day >= 1 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate()

// Linhas que começam por "Dia N" mas não se conseguem ler (falta o + ou o -, ou o valor) ou cujo dia não
// existe nesse mês. Mostram-se a quem importa, em vez de ficarem de fora sem se dar por isso.
export function unreadLines(text, year, month) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => {
      if (!/^Dia\s+\d/i.test(line)) return false
      const entry = parseLine(line)
      return !entry || !dayExists(entry.day, year, month)
    })
}

export function buildImportRows(parsed, year, month) {
  return parsed.filter((entry) => dayExists(entry.day, year, month)).map((entry) => ({
    occurredOn: `${year}-${String(month).padStart(2, '0')}-${String(entry.day).padStart(2, '0')}`,
    type: entry.sign === '+' ? 'income' : 'expense',
    amount: entry.amount,
    note: entry.note,
  }))
}
