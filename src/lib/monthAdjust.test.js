import assert from 'node:assert/strict'
import { test } from 'node:test'
import { adjustTransactions } from './monthAdjust.js'
import { monthTotals } from './monthTotals.js'

const categories = [
  { id: 'comida', name: 'Alimentação', type: 'expense' },
  { id: 'emprestimos', name: 'Empréstimos', type: 'expense', is_lending: true },
  { id: 'volta', name: 'Devoluções', type: 'income', is_lending: true },
  { id: 'reembolsos', name: 'Reembolsos', type: 'income' },
]
const range = { categories, from: '2026-12-01', to: '2027-01-01' }
const tx = (id, type, amount, category_id, extra = {}) => ({ id, type, amount, category_id, occurred_on: '2026-12-10', ...extra })
const entry = (id, kind, amount, extra = {}) => ({
  id, kind, amount, friend_id: 'ana', occurred_on: '2026-12-10', created_at: `2026-12-10T10:00:0${id}Z`,
  status: 'confirmed', user_id: 'eu', created_by: 'eu', transaction_id: null, ...extra,
})

test('jantar dividido, reembolso, dívida perdoada e compra paga a um amigo no mesmo mês', () => {
  const txs = [
    tx('t1', 'expense', 60, 'comida'), // 15 são da Ana
    tx('t2', 'income', 20, 'reembolsos', { refund_category_id: 'comida' }),
    tx('t3', 'expense', 30, 'emprestimos'), // devolvi à Ana o que ela pagou por mim
  ]
  const entries = [
    entry('1', 'paid_for_them', 15, { transaction_id: 't1' }),
    entry('2', 'repaid_to_me', 15, { is_forgiveness: true }),
    entry('3', 'paid_for_me', 30, { category_id: 'comida', note: 'Bilhete' }),
    entry('4', 'repaid_to_them', 30, { transaction_id: 't3' }),
  ]
  const totals = monthTotals(adjustTransactions(txs, entries, range), categories)
  // 45 do jantar - 20 do reembolso + 15 perdoados + 30 do bilhete
  assert.equal(totals.expense, 70)
  assert.equal(totals.income, 0)
  assert.equal(totals.paidToFriends, 30)
  assert.equal(totals.lentOut, 15)
})

test('sem movimentos de amigos ficam os valores inteiros', () => {
  const totals = monthTotals(adjustTransactions([tx('t1', 'expense', 60, 'comida')], [], range), categories)
  assert.equal(totals.expense, 60)
})
