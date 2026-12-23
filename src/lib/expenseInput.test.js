import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanAmount, parseExpenseAmount } from './expenseInput.js'

test('aceita vírgula e ponto decimal', () => {
  assert.equal(parseExpenseAmount('11,50'), 11.5)
  assert.equal(parseExpenseAmount('11.5'), 11.5)
})
test('cleanAmount: vírgula, ponto, milhares colados e nada além dos cêntimos', () => {
  const cases = {
    '12,5': '12.5',
    '12.50': '12.50',
    '1.234,50 €': '1234.50',
    '1,234.50': '1234.50',
    '1 234,50': '1234.50',
    '1.234.567': '1234567',
    '12,345': '12.34',
    '12,': '12.',
    '12,5,': '12.5',
    ',5': '.5',
    abc: '',
    '': '',
  }
  for (const [typed, clean] of Object.entries(cases)) assert.equal(cleanAmount(typed), clean, typed)
  assert.equal(cleanAmount(null), '')
})
test('arredonda a cêntimos inteiros', () => {
  assert.equal(parseExpenseAmount('10.239'), 10.24)
  assert.equal(parseExpenseAmount('0.004'), null)
})
test('rejeita vazio, zero, negativo e texto', () => {
  for (const v of ['', '  ', '0', '0,00', '-3', 'abc', '1,2,3', null, undefined]) {
    assert.equal(parseExpenseAmount(v), null, String(v))
  }
})
