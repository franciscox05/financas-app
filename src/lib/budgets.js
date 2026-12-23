// Orçamentos: um limite MENSAL por categoria de despesa (tabela `budgets`), que vale para todos os meses.
// O gasto é o dos mesmos movimentos que o Balanço soma (ver monthData.js). Categorias de empréstimo nunca
// têm orçamento: não são consumo (mesma regra de `monthTotals`). Somas em cêntimos.
const WARN_AT = 0.8

const toCents = (v) => Math.round(Number(v) * 100)

// Map(id da categoria -> gasto no mês, em euros).
export function spentByCategory(monthTxs) {
  const cents = new Map()
  for (const tx of monthTxs ?? []) {
    if (tx.type !== 'expense' || !tx.category_id) continue
    cents.set(tx.category_id, (cents.get(tx.category_id) ?? 0) + toCents(tx.amount))
  }
  return new Map([...cents].map(([id, c]) => [id, c / 100]))
}

// 'ok', 'warn' a partir de 80 % do limite, 'over' quando se chega a ele.
export function budgetStatus(spent, limit) {
  if (!(limit > 0)) return 'ok'
  const ratio = spent / limit
  if (ratio >= 1) return 'over'
  return ratio >= WARN_AT ? 'warn' : 'ok'
}

// Limite e gasto somados de todas as categorias com orçamento.
export function budgetTotals(budgets, spent) {
  const limit = budgets.reduce((sum, b) => sum + toCents(b.amount), 0)
  const used = budgets.reduce((sum, b) => sum + toCents(spent.get(b.category_id) ?? 0), 0)
  return { limit: limit / 100, spent: used / 100 }
}
