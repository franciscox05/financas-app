import test from 'node:test'
import assert from 'node:assert/strict'
import { giftCategoryId, repaymentGap } from './repaymentInput.js'

test('repaymentGap: a avó deu 25 € por 22,97 € de compras, sobram 2,03 €', () => {
  assert.deepEqual(repaymentGap(22.97, 25), { owed: 22.97, extra: 2.03, short: 0 })
})

test('repaymentGap: devolveu a menos e valor exato', () => {
  assert.deepEqual(repaymentGap(-9.99, 5), { owed: 9.99, extra: 0, short: 4.99 })
  assert.deepEqual(repaymentGap(9.99, 9.99), { owed: 9.99, extra: 0, short: 0 })
})

test('giftCategoryId: nunca escolhe categoria de empréstimo', () => {
  const cats = [
    { id: 'dev', name: 'Devoluções', type: 'income', is_lending: true },
    { id: 'fam', name: 'Família/Mesada', type: 'income' },
    { id: 'out', name: 'Outros Ganhos', type: 'income' },
    { id: 'g', name: 'Outros Gastos', type: 'expense' },
  ]
  assert.equal(giftCategoryId(cats, 'income'), 'out')
  assert.equal(giftCategoryId(cats, 'income', 'fam'), 'fam')
  assert.equal(giftCategoryId(cats, 'income', 'dev'), 'out')
  assert.equal(giftCategoryId(cats, 'expense'), 'g')
  assert.equal(giftCategoryId([], 'income'), '')
})
