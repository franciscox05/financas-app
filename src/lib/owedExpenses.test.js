import test from 'node:test'
import assert from 'node:assert/strict'
import { owedExpensesAsTransactions, owedPaymentSlices } from './owedExpenses.js'
import { monthTotals } from './monthTotals.js'

const cats = [{ id: 'c1', name: 'Saúde', type: 'expense' }]

test('o gasto conta no dia em que pagas ao amigo, com a categoria da dívida', () => {
  const entries = [
    { id: 'd', kind: 'paid_for_me', amount: 10, category_id: 'c1', note: 'creatina', occurred_on: '2026-10-05', created_at: '1' },
    { id: 'p', kind: 'repaid_to_them', amount: 10, occurred_on: '2026-12-02', created_at: '2' },
  ]
  const txs = owedExpensesAsTransactions(owedPaymentSlices(entries), cats)
  assert.equal(txs.length, 1)
  assert.equal(txs[0].occurred_on, '2026-12-02')
  assert.equal(txs[0].debt_on, '2026-10-05')
  assert.equal(txs[0].categories.name, 'Saúde')
  assert.equal(monthTotals(txs, cats).expense, 10)
})

test('dívida por pagar não conta; perdoada pelo amigo também não', () => {
  const unpaid = [{ id: 'd', kind: 'paid_for_me', amount: 10, occurred_on: '2026-10-05', created_at: '1' }]
  assert.deepEqual(owedPaymentSlices(unpaid), [])
  const forgiven = [...unpaid, { id: 'f', kind: 'repaid_to_them', amount: 10, is_forgiveness: true, occurred_on: '2026-12-02', created_at: '2' }]
  assert.deepEqual(owedPaymentSlices(forgiven), [])
})

test('pagamentos parciais contam só o que foi pago, cada um no seu dia', () => {
  const entries = [
    { id: 'd', kind: 'paid_for_me', amount: 10, occurred_on: '2026-10-05', created_at: '1' },
    { id: 'p1', kind: 'repaid_to_them', amount: 4, occurred_on: '2026-11-02', created_at: '2' },
    { id: 'p2', kind: 'repaid_to_them', amount: 3, occurred_on: '2026-12-02', created_at: '3' },
  ]
  const s = owedPaymentSlices(entries)
  assert.deepEqual(s.map((x) => [x.paidOn, x.amount]), [['2026-11-02', 4], ['2026-12-02', 3]])
})

test('pagar a dívida escolhida deixa a outra por contar', () => {
  const entries = [
    { id: 'a', kind: 'paid_for_me', amount: 6, note: 'A', occurred_on: '2026-10-01', created_at: '1' },
    { id: 'b', kind: 'paid_for_me', amount: 2, note: 'B', occurred_on: '2026-11-01', created_at: '2' },
    { id: 'p', kind: 'repaid_to_them', amount: 2, occurred_on: '2026-12-01', created_at: '3', target_entry_id: 'b' },
  ]
  assert.deepEqual(owedPaymentSlices(entries).map((x) => x.note), ['B'])
})

test('categoria que já não existe cai em "Pago por amigos"', () => {
  const [tx] = owedExpensesAsTransactions([{ id: 'x', amount: 1, paidOn: '2026-12-01', debtOn: '2026-11-01', categoryId: 'apagada' }], [])
  assert.equal(tx.category_id, null)
})
