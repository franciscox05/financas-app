import test from 'node:test'
import assert from 'node:assert/strict'
import { dueOccurrences, monthlyRecurringTotals, occurrenceDate, recurringState } from './recurring.js'

const rec = (over = {}) => ({ id: 'r', active: true, day_of_month: 10, last_generated_month: null, created_at: '2026-01-01T10:00:00Z', amount: 10, type: 'expense', ...over })

test('estado ao longo do mês', () => {
  assert.equal(recurringState(rec(), '2026-11-09'), 'upcoming')
  assert.equal(recurringState(rec(), '2026-11-10'), 'due')
  assert.equal(recurringState(rec(), '2026-11-30'), 'due')
  assert.equal(recurringState(rec({ last_generated_month: '2026-11-01' }), '2026-11-20'), 'done')
  assert.equal(recurringState(rec({ last_generated_month: '2026-10-01' }), '2026-11-20'), 'due')
  assert.equal(recurringState(rec({ active: false }), '2026-11-20'), 'paused')
})

test('lançado em dezembro não volta em dezembro; em janeiro volta', () => {
  const r = rec({ day_of_month: 1, last_generated_month: '2026-12-01' })
  assert.equal(recurringState(r, '2026-12-31'), 'done')
  assert.equal(recurringState(r, '2027-01-01'), 'due')
})

test('data do lançamento com zero à esquerda', () => {
  assert.equal(occurrenceDate(rec({ day_of_month: 5 }), '2026-11-21'), '2026-11-05')
})

test('dia 31 nos meses mais curtos conta no último dia', () => {
  const r = rec({ day_of_month: 31 })
  assert.equal(occurrenceDate(r, '2027-02-10'), '2027-02-28')
  assert.equal(occurrenceDate(r, '2028-02-10'), '2028-02-29')
  assert.equal(occurrenceDate(r, '2026-12-10'), '2026-12-31')
  assert.equal(recurringState(r, '2026-11-29'), 'upcoming')
  assert.equal(recurringState(r, '2026-11-30'), 'due')
})

test('lista por lançar, ordenada pela data', () => {
  const list = [rec({ id: 'b', day_of_month: 15 }), rec({ id: 'a', day_of_month: 3 }), rec({ id: 'c', day_of_month: 25 })]
  assert.deepEqual(dueOccurrences(list, '2026-11-20').map((o) => o.rec.id), ['a', 'b'])
})

test('o do mês anterior que ficou por lançar aparece nos primeiros 10 dias', () => {
  const done = (month) => ({ last_generated_month: month })
  const last = rec({ day_of_month: 31, ...done('2026-11-01') })
  assert.deepEqual(dueOccurrences([last], '2027-01-02').map((o) => [o.month, o.date]), [['2026-12-01', '2026-12-31']])
  assert.deepEqual(dueOccurrences([last], '2027-01-11'), [])
  // Lançado o de dezembro, aparece o de janeiro no dia dele.
  const first = rec({ day_of_month: 1, ...done('2026-12-01') })
  assert.deepEqual(dueOccurrences([first], '2027-01-02').map((o) => o.date), ['2027-01-01'])
  // Criado depois dessa data: não se pede o que ainda não existia.
  assert.deepEqual(dueOccurrences([rec({ day_of_month: 28, created_at: '2026-12-29T10:00:00Z' })], '2027-01-02'), [])
})

test('totais mensais só dos ativos, em cêntimos', () => {
  const list = [rec({ amount: '0.10' }), rec({ amount: '0.20' }), rec({ amount: 500, type: 'income' }), rec({ amount: 99, active: false })]
  assert.deepEqual(monthlyRecurringTotals(list), { income: 500, expense: 0.3 })
})
