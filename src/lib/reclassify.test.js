import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildNoteGroups, commonValue, planReclassify } from './reclassify.js'

const tx = (id, note, over = {}) => ({ id, note, type: 'expense', amount: '10.00', category_id: 'com', account_id: 'co', ...over })

test('agrupa pela mesma nota (sem acentos nem maiúsculas) e tipo', () => {
  const groups = buildNoteGroups([tx('1', 'Café'), tx('2', 'cafe '), tx('3', 'Café', { type: 'income' })])
  assert.deepEqual(groups.map((g) => [g.type, g.items.length, g.total]), [['expense', 2, 20], ['income', 1, 10]])
})

test('sem nota ficam um a um; transferências e empréstimos ficam de fora', () => {
  const groups = buildNoteGroups(
    [tx('1', null), tx('2', ''), tx('3', 'XTB', { source: 'transfer' }), tx('4', 'Bilhete', { category_id: 'emp' })],
    new Set(['emp']),
  )
  assert.deepEqual(groups.map((g) => g.items.map((i) => i.id)), [['1'], ['2']])
})

test('commonValue: vazio quando há categorias diferentes', () => {
  assert.equal(commonValue([tx('1', 'x'), tx('2', 'x')], 'category_id'), 'com')
  assert.equal(commonValue([tx('1', 'x'), tx('2', 'x', { category_id: 'laz' })], 'category_id'), '')
})

test('sem mexer em nada não grava nada', () => {
  const list = [tx('1', 'Jantar'), tx('2', 'Jantar', { category_id: 'laz', account_id: 'din' })]
  assert.deepEqual(planReclassify(buildNoteGroups(list), list), [])
})

test('grava só o campo mudado e só nos registos que mudam', () => {
  const list = [tx('1', 'Jantar'), tx('2', 'Jantar', { category_id: 'laz' }), tx('3', 'Cinema')]
  const groups = buildNoteGroups(list).map((g) => (g.note === 'Jantar' ? { ...g, categoryId: 'laz' } : g))
  assert.deepEqual(planReclassify(groups, list), [{ ids: ['1'], fields: { category_id: 'laz' } }])
})

test('mudar a conta de uma parte muda o registo dividido inteiro', () => {
  const list = [tx('1', 'Continente', { group_id: 'g' }), tx('2', 'Prenda', { group_id: 'g' }), tx('3', 'Continente')]
  const groups = buildNoteGroups(list).map((g) => (g.note === 'Continente' ? { ...g, accountId: 'din' } : g))
  assert.deepEqual(planReclassify(groups, list), [{ ids: ['1', '2', '3'], fields: { account_id: 'din' } }])
})
