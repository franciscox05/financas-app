import test from 'node:test'
import assert from 'node:assert/strict'
import { startingCategoryId } from './importCategories.js'

const categories = [
  { id: 'food', name: 'Alimentação', type: 'expense' },
  { id: 'loans', name: 'Empréstimos', type: 'expense', is_lending: true },
  { id: 'other', name: 'Outros Gastos', type: 'expense' },
]
const rule = (keyword, id) => ({ keyword, category_id: id, categories: { type: 'expense' } })

test('primeiro a regra, depois a sugestão e por fim Outros', () => {
  const base = { categories, type: 'expense', note: 'Sushi com a Rita' }
  assert.equal(startingCategoryId({ ...base, rules: [rule('sushi', 'food')], suggest: () => 'other' }), 'food')
  assert.equal(startingCategoryId({ ...base, rules: [], suggest: () => 'food' }), 'food')
  assert.equal(startingCategoryId({ ...base, rules: [] }), 'other')
})

test('nunca uma categoria de empréstimos, nem por regra nem por sugestão', () => {
  const base = { categories, type: 'expense', note: 'MB Way João' }
  assert.equal(startingCategoryId({ ...base, rules: [rule('mb way', 'loans')], suggest: () => 'loans' }), 'other')
})
