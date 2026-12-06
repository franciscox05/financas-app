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

test('compensação: emprestei 10, ele pagou 15 por mim, pago-lhe 5 → consumo de 15', () => {
  const entries = [
    { id: 'l', kind: 'paid_for_them', amount: 10, occurred_on: '2026-01-10', created_at: '1' },
    { id: 'd', kind: 'paid_for_me', amount: 15, note: 'comida', occurred_on: '2026-02-10', created_at: '2' },
    { id: 'p', kind: 'repaid_to_them', amount: 5, occurred_on: '2026-03-10', created_at: '3' },
  ]
  const s = owedPaymentSlices(entries)
  assert.equal(s.reduce((sum, x) => sum + x.amount, 0), 15)
  assert.deepEqual(s.map((x) => [x.paidOn, x.amount]), [['2026-02-10', 10], ['2026-03-10', 5]])
})

test('pagamento adiantado antes da dívida: o gasto conta no dia do pagamento', () => {
  const entries = [
    { id: 'p', kind: 'repaid_to_them', amount: 20, occurred_on: '2026-01-05', created_at: '1' },
    { id: 'd', kind: 'paid_for_me', amount: 20, note: 'bilhete', occurred_on: '2026-01-10', created_at: '2' },
  ]
  const s = owedPaymentSlices(entries)
  assert.deepEqual(s.map((x) => [x.paidOn, x.amount, x.note]), [['2026-01-05', 20, 'bilhete']])
})

test('pagamento adiantado criado antes da dívida no mesmo dia também conta', () => {
  const entries = [
    { id: 'p', kind: 'repaid_to_them', amount: 8, occurred_on: '2026-01-10', created_at: '1' },
    { id: 'd', kind: 'paid_for_me', amount: 8, occurred_on: '2026-01-10', created_at: '2' },
  ]
  assert.equal(owedPaymentSlices(entries).length, 1)
})

test('perdão nunca gera gasto de consumo, de nenhum dos lados', () => {
  const entries = [
    { id: 'd', kind: 'paid_for_me', amount: 10, occurred_on: '2026-01-10', created_at: '1' },
    { id: 'f', kind: 'repaid_to_them', amount: 10, is_forgiveness: true, occurred_on: '2026-02-10', created_at: '2' },
  ]
  assert.deepEqual(owedPaymentSlices(entries), [])
})

test('invariante: a soma das fatias nunca passa do que ele pagou por mim (2000 histórias)', () => {
  let seed = 7
  const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296)
  const KINDS = ['paid_for_them', 'paid_for_me', 'repaid_to_me', 'repaid_to_them']
  for (let run = 0; run < 2000; run++) {
    const h = Array.from({ length: 1 + Math.floor(rand() * 8) }, (_, i) => ({
      id: `e${i}`,
      kind: KINDS[Math.floor(rand() * 4)],
      amount: (1 + Math.floor(rand() * 3000)) / 100,
      occurred_on: `2026-${String(1 + Math.floor(rand() * 12)).padStart(2, '0')}-10`,
      created_at: String(i).padStart(3, '0'),
      is_forgiveness: rand() < 0.2,
    }))
    const consumed = h.filter((e) => e.kind === 'paid_for_me').reduce((s, e) => s + Math.round(e.amount * 100), 0)
    const counted = owedPaymentSlices(h).reduce((s, x) => s + Math.round(x.amount * 100), 0)
    assert.ok(counted <= consumed, `contou mais (${counted}) do que o consumido (${consumed}) na história ${run}`)
  }
})

test('dinheiro que um amigo me emprestou nunca é consumo, nem quando lho devolvo', () => {
  const entries = [
    { id: 'l', kind: 'paid_for_me', is_loan: true, amount: 100, occurred_on: '2026-01-10', created_at: '1' },
    { id: 'p', kind: 'repaid_to_them', amount: 100, occurred_on: '2026-03-10', created_at: '2' },
  ]
  assert.deepEqual(owedPaymentSlices(entries), [])
})

test('emprestou-me e ele também pagou uma compra: só a compra conta', () => {
  const entries = [
    { id: 'l', kind: 'paid_for_me', is_loan: true, amount: 100, occurred_on: '2026-01-10', created_at: '1' },
    { id: 'c', kind: 'paid_for_me', amount: 20, note: 'bilhete', occurred_on: '2026-01-12', created_at: '2' },
    { id: 'p', kind: 'repaid_to_them', amount: 120, occurred_on: '2026-03-10', created_at: '3' },
  ]
  const s = owedPaymentSlices(entries)
  assert.deepEqual(s.map((x) => [x.note, x.amount]), [['bilhete', 20]])
})
