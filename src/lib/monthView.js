import { t } from '../i18n/index.js'
import { addMonths, monthKey, shortMonthLabel } from './dates.js'
import { categoryInsights, compareWithPrevious } from './insights.js'
import { monthTotals } from './monthTotals.js'

// Tudo o que o Balanço mostra de um mês, calculado a partir dos movimentos já lidos.

export const EVOLUTION_MONTHS = 6

// { 'AAAA-MM': [movimento] } para cada um dos `dates`, com lista vazia nos meses sem movimentos.
export function splitByMonth(transactions, dates) {
  const months = Object.fromEntries(dates.map((d) => [monthKey(d), []]))
  for (const tx of transactions) months[tx.occurred_on.slice(0, 7)]?.push(tx)
  return months
}

// Total por categoria dos movimentos de um tipo, da maior para a menor: { name, amount, share, txs },
// com `share` a percentagem do total e os movimentos do mais recente para o mais antigo.
export function breakdownByCategory(txs, type, lendingIds) {
  const groups = new Map()
  for (const tx of txs) {
    if (tx.type !== type || lendingIds.has(tx.category_id)) continue
    const name = tx.categories?.name ?? t('common.noCategory')
    if (!groups.has(name)) groups.set(name, { name, cents: 0, txs: [] })
    const group = groups.get(name)
    group.cents += Math.round(Number(tx.amount) * 100)
    group.txs.push(tx)
  }
  const list = [...groups.values()].sort((a, b) => b.cents - a.cents)
  // Um reembolso maior do que o gasto deixa a categoria negativa: não entra na conta das percentagens.
  const total = list.reduce((sum, g) => sum + Math.max(0, g.cents), 0)
  return list.map((g) => ({
    name: g.name,
    amount: g.cents / 100,
    share: total > 0 ? Math.max(0, g.cents) / total : 0,
    txs: g.txs.sort((a, b) => (a.occurred_on < b.occurred_on ? 1 : a.occurred_on > b.occurred_on ? -1 : 0)),
  }))
}

// null se o mês ainda não foi lido. `months` como em splitByMonth.
export function monthView({ months, categories }, month, now = new Date()) {
  const at = (n) => months[monthKey(addMonths(month, n))]
  const txs = at(0)
  if (!txs) return null
  const lendingIds = new Set(categories.filter((c) => c.is_lending).map((c) => c.id))
  const expenses = breakdownByCategory(txs, 'expense', lendingIds)
  const running = monthKey(month) === monthKey(now)
  return {
    txs,
    lendingIds,
    totals: monthTotals(txs, categories),
    expenses,
    incomes: breakdownByCategory(txs, 'income', lendingIds),
    insights: categoryInsights(expenses, [at(-3), at(-2), at(-1)].map((list) => ({ txs: list ?? [] })), lendingIds),
    comparison: compareWithPrevious(txs, at(-1) ?? [], categories, running ? now.getDate() : null),
    evolution: Array.from({ length: EVOLUTION_MONTHS }, (_, i) => {
      const n = i + 1 - EVOLUTION_MONTHS
      const { income, expense } = monthTotals(at(n) ?? [], categories)
      return { label: shortMonthLabel(addMonths(month, n)), income, expense }
    }),
  }
}
