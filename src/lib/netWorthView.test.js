import assert from 'node:assert/strict'
import { test } from 'node:test'
import { netWorthView } from './netWorthView.js'

const NOW = new Date(2026, 11, 22)
const account = (id, type = 'cash', created = '2026-01-01') => ({ id, name: id, type, created_at: `${created}T10:00:00Z` })
const snapshot = (account_id, value, date) => ({ account_id, value, snapshot_date: date, created_at: `${date}T10:00:00Z` })
const tx = (account_id, type, amount, date) => ({ account_id, type, amount, occurred_on: date, created_at: `${date}T12:00:00Z` })

test('total, saldo de cada conta e diferença para o fim do mês anterior', () => {
  const view = netWorthView(
    {
      accounts: [account('a'), account('b', 'investment')],
      snapshots: [snapshot('a', 1000, '2026-10-01'), snapshot('b', 500, '2026-10-01'), snapshot('b', 620, '2026-12-10')],
      transactions: [tx('a', 'expense', 100.1, '2026-11-05'), tx('a', 'income', 50, '2026-12-20')],
      transfers: [],
    },
    NOW,
  )
  assert.equal(view.total, 1569.9)
  assert.equal(view.change, 170) // 30/11: 899,90 + 500
  assert.deepEqual(
    view.accounts.map((a) => [a.id, a.balance, a.updatedOn]),
    [
      ['a', 949.9, null],
      ['b', 620, '2026-12-10'],
    ],
  )
})

test('meses sem saldo conhecido ficam vazios e a diferença não se inventa', () => {
  const view = netWorthView(
    { accounts: [account('a')], snapshots: [snapshot('a', 1000, '2026-12-01')], transactions: [tx('a', 'expense', 20, '2025-02-01')], transfers: [] },
    NOW,
  )
  assert.equal(view.points.length, 6)
  assert.deepEqual(view.points.map((p) => p.value), [null, null, null, null, null, 1000])
  assert.equal(view.points.at(-1).date, '2026-12-22')
  assert.equal(view.change, null)
})

test('o saldo com que uma conta nova começa não é um ganho do mês', () => {
  const view = netWorthView(
    {
      accounts: [account('a'), account('nova', 'cash', '2026-12-10')],
      snapshots: [snapshot('a', 1000, '2026-10-01'), snapshot('nova', 300, '2026-12-10'), snapshot('nova', 320, '2026-12-15')],
      transactions: [tx('a', 'expense', 50, '2026-12-05'), tx('nova', 'income', 5, '2026-12-20')],
      transfers: [],
    },
    NOW,
  )
  assert.equal(view.total, 1275)
  assert.equal(view.change, -25) // -50 na antiga; 320 + 5 - 300 na nova
  assert.equal(view.points.at(-2).value, 1000)
})

test('quem começou este mês não tem meses anteriores nem diferença', () => {
  const accounts = [account('a', 'cash', '2026-12-20')]
  const withBalance = netWorthView({ accounts, snapshots: [snapshot('a', 850.5, '2026-12-20')], transactions: [], transfers: [] }, NOW)
  assert.deepEqual(withBalance.points.map((p) => p.value), [null, null, null, null, null, 850.5])
  assert.equal(withBalance.change, null)
  const without = netWorthView({ accounts, snapshots: [], transactions: [tx('a', 'expense', 10, '2026-12-21')], transfers: [] }, NOW)
  assert.deepEqual(without.points.map((p) => p.value), [null, null, null, null, null, -10])
  assert.equal(without.change, null)
})

test('com histórico mais antigo, os pontos vão até ao primeiro mês com base', () => {
  const view = netWorthView(
    { accounts: [account('a', 'cash', '2025-01-01')], snapshots: [snapshot('a', 10, '2025-09-15')], transactions: [], transfers: [] },
    NOW,
  )
  assert.equal(view.points[0].date, '2025-09-30')
  assert.equal(view.points.length, 16)
})

test('sem contas não falha', () => {
  const view = netWorthView({ accounts: [], snapshots: [], transactions: [], transfers: [] }, NOW)
  assert.equal(view.total, 0)
  assert.equal(view.points.length, 6)
})
