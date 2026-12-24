import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EMPTY_ENTRY, entryProblems, hasContent } from './entryForm.js'
import { emptyPart } from './parts.js'

const missing = (entry) => Object.keys(entryProblems({ ...EMPTY_ENTRY, ...entry }))
const COMMON = { amount: '12.50', note: 'Café', accountId: 'banco', occurredOn: '2026-12-24' }
const EXPENSE = { ...COMMON, type: 'expense', categoryId: 'comida' }
const TRANSFER = { ...COMMON, type: 'transfer', transferToId: 'xtb', countsAsExpense: false }

test('nenhum campo vem preenchido', () => {
  const filled = Object.entries(EMPTY_ENTRY).filter(([, value]) => value && value.length !== 0)
  assert.deepEqual(filled, [])
  assert.equal(EMPTY_ENTRY.countsAsExpense, null) // "não conta como gasto" também tem de ser escolhido
})

test('por preencher, cada campo diz o que falta, pela ordem do ecrã', () => {
  assert.deepEqual(missing({}), ['qe-type', 'qe-amount', 'qe-note', 'qe-category', 'qe-account', 'qe-day'])
  assert.deepEqual(missing({ type: 'transfer' }), ['qe-amount', 'qe-note', 'qe-account', 'qe-to', 'qe-counts', 'qe-day'])
})

test('com tudo escolhido não falta nada', () => {
  assert.deepEqual(missing(EXPENSE), [])
  assert.deepEqual(missing({ ...EXPENSE, type: 'income' }), [])
  assert.deepEqual(missing(TRANSFER), [])
})

test('basta um campo por escolher para não gravar', () => {
  for (const [field, id] of Object.entries({
    type: 'qe-type', amount: 'qe-amount', note: 'qe-note', categoryId: 'qe-category', accountId: 'qe-account', occurredOn: 'qe-day',
  })) {
    assert.deepEqual(missing({ ...EXPENSE, [field]: '' }), [id])
  }
  assert.deepEqual(missing({ ...EXPENSE, note: '   ' }), ['qe-note'])
  assert.deepEqual(missing({ ...EXPENSE, amount: '0' }), ['qe-amount'])
})

test('"Outro dia" e a hora, depois de abertos, têm de ser preenchidos', () => {
  assert.deepEqual(missing({ ...EXPENSE, occurredOn: '', otherDay: true }), ['qe-date'])
  assert.deepEqual(missing({ ...EXPENSE, otherDay: true }), [])
  assert.deepEqual(missing({ ...EXPENSE, timeOn: true }), ['qe-time'])
  assert.deepEqual(missing({ ...EXPENSE, timeOn: true, occurredTime: '09:30' }), [])
})

test('transferência: contas diferentes, e escolhe-se se conta como gasto (e em que categoria)', () => {
  assert.deepEqual(missing({ ...TRANSFER, transferToId: 'banco' }), ['qe-to'])
  assert.deepEqual(missing({ ...TRANSFER, countsAsExpense: null }), ['qe-counts'])
  assert.deepEqual(missing({ ...TRANSFER, countsAsExpense: true }), ['qe-category'])
  assert.deepEqual(missing({ ...TRANSFER, countsAsExpense: true, categoryId: 'investir' }), [])
})

test('reembolso: em vez da categoria do ganho, a da compra', () => {
  const refund = { ...EXPENSE, type: 'income', categoryId: '', refundOn: true }
  assert.deepEqual(missing(refund), ['qe-refund'])
  assert.deepEqual(missing({ ...refund, refundCategoryId: 'roupa' }), [])
})

test('dividido: a categoria é a de cada parte, e as partes têm de somar o total', () => {
  const part = (amount) => emptyPart({ amount, note: 'Parte', categoryId: 'comida' })
  const split = { ...EXPENSE, categoryId: '', partsOn: true }
  assert.deepEqual(missing({ ...split, parts: [emptyPart(), emptyPart()] }), ['qe-parts'])
  assert.deepEqual(missing({ ...split, parts: [part('10'), part('2')] }), ['qe-parts'])
  assert.deepEqual(missing({ ...split, parts: [part('10'), part('2.50')] }), [])
})

test('só com valor ou nota é que há rascunho para guardar', () => {
  assert.equal(hasContent(EMPTY_ENTRY), false)
  assert.equal(hasContent({ ...EMPTY_ENTRY, type: 'expense', accountId: 'banco' }), false)
  assert.equal(hasContent({ ...EMPTY_ENTRY, amount: '3' }), true)
  assert.equal(hasContent({ ...EMPTY_ENTRY, note: 'Café' }), true)
})
