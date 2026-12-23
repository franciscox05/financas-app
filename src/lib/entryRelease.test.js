import assert from 'node:assert/strict'
import { test } from 'node:test'
import { otherCategoryId } from './categoryDefaults.js'
import { keepCategoryId, maxShare, othersShare, releaseEffect } from './entryRelease.js'

const entry = (over = {}) => ({ id: 'e1', kind: 'paid_for_them', amount: '15.00', transaction_id: 't1', ...over })
const purchase = (over = {}) => ({ id: 't1', amount: 15, group_id: null, others: 0, parts: [], ...over })

test('sem transação ligada não mexe em conta nenhuma', () => {
  assert.equal(releaseEffect(entry({ transaction_id: null }), null), 'none')
  assert.equal(releaseEffect(entry(), null), 'none')
})

test('devolução e empréstimo recebido saem da conta', () => {
  assert.equal(releaseEffect(entry({ kind: 'repaid_to_me' }), purchase()), 'delete')
  assert.equal(releaseEffect(entry({ kind: 'repaid_to_them' }), purchase()), 'delete')
  assert.equal(releaseEffect(entry({ kind: 'paid_for_me', is_loan: true }), purchase()), 'delete')
})

test('compra dividida fica na conta', () => {
  assert.equal(releaseEffect(entry(), purchase({ amount: 60 })), 'share')
  assert.equal(releaseEffect(entry(), purchase({ group_id: 'g1' })), 'share')
  assert.equal(releaseEffect(entry(), purchase({ others: 5 })), 'share')
})

test('compra inteira do amigo: sai, ou fica se quem cancela quiser', () => {
  assert.equal(releaseEffect(entry(), purchase()), 'whole')
  assert.equal(releaseEffect(entry({ amount: 15 }), purchase({ amount: '15.00' })), 'whole')
})

test('othersShare soma só as partes de outras pessoas que ainda contam', () => {
  assert.equal(
    othersShare([
      { kind: 'paid_for_them', status: 'pending', amount: '10.10' },
      { kind: 'paid_for_them', status: 'confirmed', amount: '5.05' },
      { kind: 'paid_for_them', status: 'declined', amount: '1' },
      { kind: 'paid_for_them', status: 'cancelled', amount: '99' },
      { kind: 'repaid_to_me', status: 'confirmed', amount: '99' },
    ]),
    16.15,
  )
  assert.equal(othersShare(null), 0)
})

test('maxShare: valor da compra menos o que é dos outros', () => {
  assert.equal(maxShare({ amount: 60, others: 15 }), 45)
  assert.equal(maxShare({ amount: 0.3, others: 0.1 }), 0.2)
  assert.equal(maxShare({ amount: 10, others: 12 }), 0)
})

const categories = [
  { id: 'emp', name: 'Empréstimos', type: 'expense', is_lending: true },
  { id: 'com', name: 'Alimentação', type: 'expense' },
  { id: 'laz', name: 'Lazer', type: 'expense' },
  { id: 'out', name: 'Outros Gastos', type: 'expense' },
  { id: 'gan', name: 'Outros Ganhos', type: 'income' },
]

test('keepCategoryId: a que já tem, a da maior outra parte ou "Outros Gastos"', () => {
  const parts = [
    { id: 't1', amount: 50, category_id: 'emp' },
    { id: 't2', amount: 10, category_id: 'laz' },
    { id: 't3', amount: 20, category_id: 'com' },
    { id: 't4', amount: 30, category_id: 'emp' },
  ]
  assert.equal(keepCategoryId({ id: 't1', category_id: 'laz', parts }, categories), 'laz')
  assert.equal(keepCategoryId({ id: 't1', category_id: 'emp', parts }, categories), 'com')
  assert.equal(keepCategoryId({ id: 't1', category_id: 'emp', parts: [parts[0], parts[3]] }, categories), 'out')
  assert.equal(keepCategoryId(null, categories), 'out')
  assert.equal(keepCategoryId(null, []), '')
})

test('otherCategoryId: "Outros Gastos" em qualquer idioma, nunca uma de empréstimos', () => {
  assert.equal(otherCategoryId(categories, 'expense'), 'out')
  assert.equal(otherCategoryId(categories, 'income'), 'gan')
  const english = [
    { id: 'l', name: 'Loans', type: 'expense', is_lending: true },
    { id: 'f', name: 'Food', type: 'expense' },
    { id: 'o', name: 'Other expenses', type: 'expense' },
  ]
  assert.equal(otherCategoryId(english, 'expense'), 'o')
  assert.equal(otherCategoryId(english.slice(0, 2), 'expense'), 'f')
  assert.equal(otherCategoryId(english.slice(0, 1), 'expense'), '')
})
