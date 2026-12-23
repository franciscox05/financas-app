import test from 'node:test'
import assert from 'node:assert/strict'
import { lendingDetail } from './lendingDetail.js'
import { applyFriendShares, monthTotals } from './monthTotals.js'

const cats = [
  { id: 'emp', is_lending: true },
  { id: 'dev', is_lending: true },
  { id: 'res' },
]

const txs = [
  { id: 'cao', type: 'expense', amount: 22.97, category_id: 'emp', occurred_on: '2026-11-28', note: 'Coisas para o cão' },
  { id: 'dev', type: 'income', amount: 22.97, category_id: 'dev', occurred_on: '2026-11-29' },
  { id: 'jan', type: 'expense', amount: 30, category_id: 'res', occurred_on: '2026-11-10', note: 'Jantar' },
  { id: 'sol', type: 'expense', amount: 5, category_id: 'emp', occurred_on: '2026-11-02' },
]
const links = [
  { transaction_id: 'cao', friend_id: 'avo', kind: 'paid_for_them', amount: 22.97 },
  { transaction_id: 'dev', friend_id: 'avo', kind: 'repaid_to_me', amount: 22.97 },
  { transaction_id: 'jan', friend_id: 'ana', kind: 'paid_for_them', amount: 10 },
  { transaction_id: 'jan', friend_id: 'rui', kind: 'paid_for_them', amount: 10 },
]

test('lendingDetail: agrupa por pessoa e bate com os totais do mês', () => {
  const shares = new Map([['jan', 20]])
  const adjusted = applyFriendShares(txs, shares, cats)
  const d = lendingDetail(adjusted, links, cats)
  const totals = monthTotals(adjusted, cats)

  const sum = (groups) => Math.round(groups.reduce((s, g) => s + g.total * 100, 0)) / 100
  assert.equal(sum(d.out), totals.lentOut)
  assert.equal(sum(d.back), totals.lentBack)

  assert.deepEqual(
    d.out.map((g) => [g.friendId, g.total]),
    [['avo', 22.97], ['ana', 10], ['rui', 10], [null, 5]],
  )
  assert.deepEqual(d.back.map((g) => [g.friendId, g.total]), [['avo', 22.97]])
  assert.equal(d.out[0].items[0].note, 'Coisas para o cão')
})

test('lendingDetail: sem movimentos devolve listas vazias', () => {
  assert.deepEqual(lendingDetail([], [], cats), { out: [], back: [], paid: [], borrowed: [] })
})

test('lendingDetail: o que pagas a amigos aparece à parte e bate com paidToFriends', async () => {
  const { monthTotals, applyLendingKinds } = await import('./monthTotals.js')
  const cats = [{ id: 'L', is_lending: true }]
  const txs = applyLendingKinds(
    [
      { id: 'a', type: 'expense', amount: 10, category_id: 'L', occurred_on: '2026-12-01' },
      { id: 'b', type: 'expense', amount: 4, category_id: 'L', occurred_on: '2026-12-02' },
    ],
    new Map([['a', 'paid_for_them'], ['b', 'repaid_to_them']]),
  )
  const links = [{ transaction_id: 'a', friend_id: 'f1', kind: 'paid_for_them', amount: 10 }, { transaction_id: 'b', friend_id: 'f2', kind: 'repaid_to_them', amount: 4 }]
  const d = lendingDetail(txs, links, cats)
  assert.equal(d.paid.reduce((s, g) => s + g.total, 0), monthTotals(txs, cats).paidToFriends)
  assert.equal(d.out.reduce((s, g) => s + g.total, 0), monthTotals(txs, cats).lentOut)
  assert.equal(d.paid[0].friendId, 'f2')
})
