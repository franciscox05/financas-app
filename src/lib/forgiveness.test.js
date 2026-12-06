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
