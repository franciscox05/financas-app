import { t } from '../i18n/index.js'
import { monthTotals } from './monthTotals.js'
// Insights do Balanço: categorias com gasto este mês >= 20 % acima da média
// dos meses anteriores (até 3).
//
// S2-8 (auditoria de 15/11): a média divide só pelos meses anteriores em que
// HÁ movimentos. Antes dividia sempre por 3, contando como 0 os meses em que a
// app ainda não era usada, e a percentagem saía inflacionada nos primeiros meses.
export function categoryInsights(currentBreakdown, priorBuckets, lendingCategoryIds = new Set()) {
  const withData = priorBuckets.filter((b) => b.txs.length > 0)
  if (withData.length === 0) return []

  const priorByCategory = new Map()
  for (const bucket of withData) {
    for (const tx of bucket.txs) {
      if (tx.type !== 'expense' || lendingCategoryIds.has(tx.category_id)) continue
      const name = tx.categories?.name ?? t('common.noCategory')
      priorByCategory.set(name, (priorByCategory.get(name) ?? 0) + Number(tx.amount))
    }
  }

  const results = []
  for (const c of currentBreakdown) {
    const priorAvg = (priorByCategory.get(c.name) ?? 0) / withData.length
    if (priorAvg < 1) continue // evita percentagens absurdas sobre base ~0
    const diffPct = ((c.amount - priorAvg) / priorAvg) * 100
    if (diffPct >= 20) results.push({ name: c.name, diffPct: Math.round(diffPct) })
  }
  return results.sort((a, b) => b.diffPct - a.diffPct).slice(0, 3)
}

// Nos primeiros dias do mês um só pagamento (a renda) decide tudo: ainda não há o que comparar.
const MIN_DAYS = 5

// Quanto mudou o gasto em relação ao mês anterior: { pct, day }. Com o mês a decorrer, `day` é o dia
// de hoje e comparam-se os mesmos dias dos dois meses; null sem base para comparar.
export function compareWithPrevious(current, previous, categories, day = null) {
  if (day !== null && day < MIN_DAYS) return null
  const spent = (txs) =>
    monthTotals(day === null ? txs : txs.filter((tx) => Number(tx.occurred_on.slice(8, 10)) <= day), categories).expense
  const before = spent(previous)
  if (before < 1) return null
  return { pct: Math.round(((spent(current) - before) / before) * 100), day }
}
