import test from 'node:test'
import assert from 'node:assert/strict'
import { overshootNote, defaultCategoryId, giftCategoryId, repaymentGap } from './repaymentInput.js'

const norm = (s) => s.replace(/ /g, ' ')

test('sem aviso quando não ultrapassa o saldo', () => {
  assert.equal(overshootNote('repaid_to_me', 10, 10), null)
  assert.equal(overshootNote('repaid_to_me', 10, 1.5), null)
})
test('repaid_to_me (saldo 10, valor 11,5): passo a dever-lhe 1,50', () => {
  assert.equal(norm(overshootNote('repaid_to_me', 10, 11.5)), 'Passa a ficar a dever-lhe 1,50 €')
})
test('repaid_to_them (saldo -10, valor 11,5): ele passa a dever-me 1,50', () => {
  assert.equal(norm(overshootNote('repaid_to_them', -10, 11.5)), 'Passa a ficar a dever-te 1,50 €')
})
test('categoria por defeito', () => {
  const cats = [
    { id: 'a', type: 'expense', name: 'Comida' },
    { id: 'b', type: 'expense', name: 'Outros Gastos' },
    { id: 'c', type: 'income', name: 'Salário' },
  ]
  assert.equal(defaultCategoryId(cats, 'repaid_to_them'), 'b')
  assert.equal(defaultCategoryId(cats, 'repaid_to_me'), 'c')
  assert.equal(defaultCategoryId([], 'repaid_to_me'), '')
})
test('"Empréstimos"/"Devoluções" têm prioridade sobre "Outros Gastos"/"Outros Ganhos"', () => {
  const cats = [
    { id: 'a', type: 'expense', name: 'Outros Gastos' },
    { id: 'b', type: 'expense', name: 'Empréstimos' },
    { id: 'c', type: 'income', name: 'Outros Ganhos' },
    { id: 'd', type: 'income', name: 'Devoluções' },
  ]
  assert.equal(defaultCategoryId(cats, 'repaid_to_them'), 'b')
  assert.equal(defaultCategoryId(cats, 'repaid_to_me'), 'd')
})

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
