import test from 'node:test'
import assert from 'node:assert/strict'
import { owedExpensesAsTransactions } from './owedExpenses.js'
import { monthTotals } from './monthTotals.js'

test('o que um amigo pagou por ti é gasto teu, na categoria escolhida', () => {
  const cats = [{ id: 'c1', name: 'Saúde', type: 'expense' }]
  const txs = owedExpensesAsTransactions(
    [
      { id: 'a', amount: '7.00', occurred_on: '2026-11-10', category_id: 'c1', note: 'creatina' },
      { id: 'b', amount: 3, occurred_on: '2026-11-12', category_id: null },
    ],
    cats,
  )
  assert.equal(txs[0].categories.name, 'Saúde')
  assert.equal(txs[0].category_id, 'c1')
  assert.equal(txs[1].category_id, null)
  assert.equal(monthTotals(txs, cats).expense, 10)
})

test('categoria que já não existe cai em "sem categoria"', () => {
  const [tx] = owedExpensesAsTransactions([{ id: 'a', amount: 1, occurred_on: '2026-11-10', category_id: 'apagada' }], [])
  assert.equal(tx.category_id, null)
})
