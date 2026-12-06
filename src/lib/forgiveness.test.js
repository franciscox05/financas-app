import test from 'node:test'
import assert from 'node:assert/strict'
import { forgivenessAsTransactions } from './forgiveness.js'

test('perdoar o que te devem conta como gasto, ser perdoado como ganho', () => {
  const out = forgivenessAsTransactions([
    { id: 'a', kind: 'repaid_to_me', amount: '6.00', occurred_on: '2026-12-06' },
    { id: 'b', kind: 'repaid_to_them', amount: 2, occurred_on: '2026-12-07' },
  ])
  assert.equal(out[0].type, 'expense')
  assert.equal(out[0].amount, 6)
  assert.equal(out[0].id, 'forgive-a')
  assert.equal(out[1].type, 'income')
})

test('sem movimentos não há nada a somar', () => {
  assert.deepEqual(forgivenessAsTransactions(undefined), [])
})

import { forgivenessByDebtDate } from './forgiveness.js'

test('perdão cai na data da dívida, não na do perdão', () => {
  const entries = [
    { id: 'd1', kind: 'paid_for_them', amount: 10, occurred_on: '2026-11-10', created_at: '1' },
    { id: 'p1', kind: 'repaid_to_me', amount: 4, occurred_on: '2026-12-01', created_at: '2' },
    { id: 'f1', kind: 'repaid_to_me', amount: 6, occurred_on: '2026-12-06', created_at: '3', is_forgiveness: true },
  ]
  const out = forgivenessByDebtDate(entries)
  assert.equal(out.length, 1)
  assert.equal(out[0].amount, 6)
  assert.equal(out[0].occurred_on, '2026-11-10')
})

test('perdão que cobre duas dívidas divide-se pelas datas de cada uma', () => {
  const entries = [
    { id: 'd1', kind: 'paid_for_them', amount: 3, occurred_on: '2026-10-01', created_at: '1' },
    { id: 'd2', kind: 'paid_for_them', amount: 4, occurred_on: '2026-11-01', created_at: '2' },
    { id: 'f1', kind: 'repaid_to_me', amount: 7, occurred_on: '2026-12-06', created_at: '3', is_forgiveness: true },
  ]
  const out = forgivenessByDebtDate(entries)
  assert.deepEqual(out.map((o) => [o.occurred_on, o.amount]), [['2026-10-01', 3], ['2026-11-01', 4]])
})

test('ser perdoado: ganho na data da dívida que devias', () => {
  const entries = [
    { id: 'd1', kind: 'paid_for_me', amount: 5, occurred_on: '2026-11-20', created_at: '1' },
    { id: 'f1', kind: 'repaid_to_them', amount: 5, occurred_on: '2026-12-06', created_at: '2', is_forgiveness: true },
  ]
  const out = forgivenessByDebtDate(entries)
  assert.equal(out[0].kind, 'repaid_to_them')
  assert.equal(out[0].occurred_on, '2026-11-20')
})

test('devoluções normais não geram perdão', () => {
  const entries = [
    { id: 'd1', kind: 'paid_for_them', amount: 5, occurred_on: '2026-11-20', created_at: '1' },
    { id: 'p1', kind: 'repaid_to_me', amount: 5, occurred_on: '2026-12-06', created_at: '2' },
  ]
  assert.deepEqual(forgivenessByDebtDate(entries), [])
})
