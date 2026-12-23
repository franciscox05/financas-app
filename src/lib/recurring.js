// Movimentos recorrentes (tabela `recurring_transactions`): modelos que o
// utilizador lança com um toque quando chega o dia. Sem cron: o Registo mostra
// os que estão por lançar neste mês.
//
// - `day_of_month` vai de 1 a 31; nos meses mais curtos conta o último dia.
// - `last_generated_month` é o dia 1 do último mês em que foi lançado; um
//   recorrente já lançado este mês não volta a aparecer até ao mês seguinte.
// - Datas sempre como texto 'AAAA-MM-DD' (sem passar por Date em UTC).

export function monthOf(isoDate) {
  return `${isoDate.slice(0, 7)}-01`
}

// Data do lançamento no mês de `isoDate`: o dia do recorrente, ou o último do mês se não chegar lá.
export function occurrenceDate(rec, isoDate) {
  const [year, month] = isoDate.split('-').map(Number)
  const lastDay = new Date(year, month, 0).getDate()
  return `${isoDate.slice(0, 7)}-${String(Math.min(rec.day_of_month, lastDay)).padStart(2, '0')}`
}

export function launchedThisMonth(rec, isoDate) {
  return Boolean(rec.last_generated_month) && rec.last_generated_month >= monthOf(isoDate)
}

// 'paused' | 'done' (já lançado este mês) | 'due' (dia chegou, por lançar) |
// 'upcoming' (dia ainda não chegou).
export function recurringState(rec, isoToday) {
  if (!rec.active) return 'paused'
  if (launchedThisMonth(rec, isoToday)) return 'done'
  return isoToday >= occurrenceDate(rec, isoToday) ? 'due' : 'upcoming'
}

// Nos primeiros dias do mês ainda se lança o que ficou por lançar no mês anterior: sem isto, um
// recorrente do dia 31 só podia ser lançado nesse próprio dia.
const LATE_DAYS = 10

function previousMonth(isoDate) {
  const [year, month] = isoDate.split('-').map(Number)
  return month === 1 ? `${year - 1}-12-01` : `${year}-${String(month - 1).padStart(2, '0')}-01`
}

// O que o Registo mostra para lançar, por data: [{ rec, month, date }], com o mês em falta mais
// antigo de cada recorrente.
export function dueOccurrences(list, isoToday) {
  const late = Number(isoToday.slice(8, 10)) <= LATE_DAYS ? previousMonth(isoToday) : null
  const due = []
  for (const rec of list ?? []) {
    if (!rec.active) continue
    const lateDate = late && occurrenceDate(rec, late)
    if (lateDate && !launchedThisMonth(rec, late) && lateDate >= rec.created_at.slice(0, 10)) {
      due.push({ rec, month: late, date: lateDate })
    } else if (recurringState(rec, isoToday) === 'due') {
      due.push({ rec, month: monthOf(isoToday), date: occurrenceDate(rec, isoToday) })
    }
  }
  return due.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

// Total mensal dos recorrentes ativos (ganhos e gastos à parte), para o resumo
// em Gestão. Em cêntimos.
export function monthlyRecurringTotals(list) {
  let income = 0
  let expense = 0
  for (const r of list ?? []) {
    if (!r.active) continue
    const c = Math.round(Number(r.amount) * 100)
    if (r.type === 'income') income += c
    else expense += c
  }
  return { income: income / 100, expense: expense / 100 }
}
