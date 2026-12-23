import test from 'node:test'
import assert from 'node:assert/strict'
import { budgetStatus, budgetTotals, spentByCategory } from './budgets.js'

const tx = (category_id, amount, type = 'expense') => ({ category_id, amount, type })

test('estado: abaixo de 80 %, a partir de 80 % e a partir de 100 %', () => {
  assert.equal(budgetStatus(79.99, 100), 'ok')
  assert.equal(budgetStatus(80, 100), 'warn')
  assert.equal(budgetStatus(100, 100), 'over')
  assert.equal(budgetStatus(5, 0), 'ok')
})

test('gasto por categoria em cêntimos: só gastos, e o reembolso (negativo) desce', () => {
  const spent = spentByCategory([tx('food', '0.10'), tx('food', '0.20'), tx('food', '150'), tx('fun', 30), tx('fun', -10), tx('food', 500, 'income'), tx(null, 9)])
  assert.deepEqual([...spent], [['food', 150.3], ['fun', 20]])
})

test('totais só das categorias com orçamento', () => {
  const spent = new Map([['food', 20.1], ['fun', 60.2], ['other', 99]])
  const budgets = [
    { category_id: 'food', amount: '100.00' },
    { category_id: 'fun', amount: 50 },
    { category_id: 'unused', amount: 10 },
  ]
  assert.deepEqual(budgetTotals(budgets, spent), { limit: 160, spent: 80.3 })
})
