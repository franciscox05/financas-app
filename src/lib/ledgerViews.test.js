import assert from 'node:assert/strict'
import { test } from 'node:test'
import { debtsByTransaction, forgivenessIn, friendShares, lendingKinds, linkedByTransaction, owedPaymentsIn } from './ledgerViews.js'

let n = 0
const entry = (friend_id, kind, amount, occurred_on, extra = {}) => ({
  id: `e${++n}`,
  friend_id,
  kind,
  amount: String(amount),
  occurred_on,
  created_at: `${occurred_on}T10:00:0${n % 10}Z`,
  note: null,
  transaction_id: null,
  status: 'confirmed',
  user_id: 'eu',
  created_by: 'eu',
  ...extra,
})
const names = new Map([['ana', 'Ana'], ['rui', 'Rui']])
const december = { from: '2026-12-01', to: '2027-01-01' }

test('friendShares soma por transação e ignora o que não conta para o saldo', () => {
  const shares = friendShares([
    entry('ana', 'paid_for_them', 10.1, '2026-12-02', { transaction_id: 't1' }),
    entry('rui', 'paid_for_them', 5.2, '2026-12-02', { transaction_id: 't1' }),
    entry('rui', 'paid_for_them', 7, '2026-12-03', { transaction_id: 't2', status: 'cancelled' }),
    entry('rui', 'repaid_to_me', 5, '2026-12-04', { transaction_id: 't3' }),
    entry('rui', 'paid_for_them', 9, '2026-12-05'),
  ])
  assert.deepEqual([...shares], [['t1', 15.3]])
})

test('lendingKinds e linkedByTransaction: o pendente do amigo mostra-se mas não conta', () => {
  const entries = [
    entry('ana', 'paid_for_them', 10, '2026-12-02', { transaction_id: 't1' }),
    entry('rui', 'repaid_to_me', 5, '2026-12-04', { transaction_id: 't2', status: 'pending', created_by: 'rui' }),
  ]
  assert.deepEqual([...lendingKinds(entries)], [['t1', 'paid_for_them']])
  const linked = linkedByTransaction(entries, names)
  assert.equal(linked.get('t2').friendName, 'Rui')
  assert.equal(linked.get('t2').status, 'pending')
})

test('debtsByTransaction: o pagamento cobre a dívida mais antiga, pessoa a pessoa', () => {
  const first = entry('ana', 'paid_for_them', 20, '2026-11-02', { transaction_id: 't1', note: 'Jantar' })
  const debts = debtsByTransaction(
    [
      first,
      entry('ana', 'paid_for_them', 8, '2026-12-02', { transaction_id: 't2' }),
      entry('ana', 'repaid_to_me', 20, '2026-12-10', { transaction_id: 't3' }),
      entry('rui', 'paid_for_them', 4, '2026-12-02', { transaction_id: 't2' }),
    ],
    names,
  )
  assert.equal(debts.get('t1')[0].settled, true)
  assert.equal(debts.get('t1')[0].entryId, first.id)
  assert.deepEqual(debts.get('t2').map((d) => [d.friendName, d.left, d.settled]), [['Ana', 8, false], ['Rui', 4, false]])
  assert.equal(debts.get('t3')[0].covers.length, 1)
})

test('perdões contam na data da dívida e pagamentos na data em que pagaste', () => {
  const entries = [
    entry('ana', 'paid_for_them', 12, '2026-11-20'),
    entry('ana', 'repaid_to_me', 12, '2026-12-05', { is_forgiveness: true }),
    entry('rui', 'paid_for_me', 30, '2026-11-25', { note: 'Creatina' }),
    entry('rui', 'repaid_to_them', 30, '2026-12-08'),
  ]
  assert.equal(forgivenessIn(entries, december).length, 0)
  assert.deepEqual(forgivenessIn(entries, { from: '2026-11-01', to: '2026-12-01' }).map((e) => e.amount), [12])
  assert.deepEqual(owedPaymentsIn(entries, december).map((s) => [s.amount, s.note]), [[30, 'Creatina']])
  assert.equal(owedPaymentsIn(entries, { from: '2026-11-01', to: '2026-12-01' }).length, 0)
})
