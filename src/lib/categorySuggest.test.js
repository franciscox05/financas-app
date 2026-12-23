import assert from 'node:assert/strict'
import { test } from 'node:test'
import { suggestAmount, suggestCategoryId } from './categorySuggest.js'

const tx = (note, category_id, amount, occurred_on, type = 'expense') => ({ note, category_id, amount, occurred_on, type })
const history = [
  tx('Gasolina', 'transporte', '35.00', '2026-12-10'),
  tx('Jantar com Ana', 'lazer', '22.50', '2026-12-15'),
  tx('Jantar de anos', 'prendas', '80.00', '2026-12-18'),
  tx('Continente', 'comida', '41.20', '2026-12-01'),
  tx('Gasolina', 'transporte', '40.00', '2026-11-02'),
  tx('Gasolina', 'outros-ganhos', '5.00', '2026-12-20', 'income'),
]

test('sugere pela palavra que diz o que foi, sem acentos nem maiúsculas', () => {
  assert.equal(suggestCategoryId('gasolína', 'expense', history), 'transporte')
  assert.equal(suggestCategoryId('Continente Bragança', 'expense', history), 'comida')
  assert.equal(suggestCategoryId('Farmácia', 'expense', history), null)
})

test('palavras comuns não contam ("com", "para", "de")', () => {
  assert.equal(suggestCategoryId('Pão com queijo', 'expense', history), null)
  assert.equal(suggestAmount('Pão com queijo', 'expense', history), null)
})

test('mais palavras em comum ganha à mais recente', () => {
  assert.equal(suggestCategoryId('Jantar Ana', 'expense', history), 'lazer')
  assert.equal(suggestCategoryId('Jantar', 'expense', history), 'prendas')
})

test('o valor só se sugere com a mesma nota, e é o mais recente desse tipo', () => {
  assert.equal(suggestAmount('gasolina', 'expense', history), 35)
  assert.equal(suggestAmount('gasolina', 'income', history), 5)
  assert.equal(suggestAmount('Jantar', 'expense', history), null)
  assert.equal(suggestAmount('', 'expense', history), null)
})
