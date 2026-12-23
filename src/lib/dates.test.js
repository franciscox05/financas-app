import assert from 'node:assert/strict'
import { test } from 'node:test'
import { monthKey, parseMonthKey } from './dates.js'

test('parseMonthKey é o contrário de monthKey', () => {
  assert.equal(monthKey(parseMonthKey('2026-11')), '2026-11')
  assert.deepEqual(parseMonthKey('2026-01'), new Date(2026, 0, 1))
})

test('parseMonthKey ignora o que não é um mês', () => {
  for (const text of [null, undefined, '', '2026', '2026-00', '2026-13', '2026-1', 'novembro']) {
    assert.equal(parseMonthKey(text), null, String(text))
  }
})
