import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addMonths } from './dates.js'
import { monthView, splitByMonth } from './monthView.js'

const dec = new Date(2026, 11, 1)
const now = new Date(2026, 11, 22)
const categories = [{ id: 'food' }, { id: 'fun' }, { id: 'lend', is_lending: true }, { id: 'job' }]
const tx = (occurred_on, amount, category_id = 'food', type = 'expense') => ({
  id: `${occurred_on}-${amount}`, occurred_on, amount, category_id, type, categories: { name: category_id },
})

function view(txs, date = now) {
  const dates = Array.from({ length: 6 }, (_, i) => addMonths(dec, i - 5))
  return monthView({ months: splitByMonth(txs, dates), categories }, dec, date)
}

test('categorias por ordem, com percentagem, do movimento mais recente para o mais antigo', () => {
  const v = view([tx('2026-12-01', 30), tx('2026-12-20', 45), tx('2026-12-05', 25, 'fun'), tx('2026-12-05', 10, 'lend')])
  assert.deepEqual(v.expenses.map((c) => [c.name, c.amount, c.share]), [['food', 75, 0.75], ['fun', 25, 0.25]])
  assert.deepEqual(v.expenses[0].txs.map((x) => x.occurred_on), ['2026-12-20', '2026-12-01'])
  assert.equal(v.totals.lentOut, 10)
})

test('categoria negativa (reembolso maior do que o gasto) não estraga as percentagens', () => {
  const v = view([tx('2026-12-01', -20), tx('2026-12-05', 50, 'fun')])
  assert.deepEqual(v.expenses.map((c) => [c.name, c.share]), [['fun', 1], ['food', 0]])
})

test('mês a decorrer: compara os mesmos dias do mês anterior', () => {
  const txs = [tx('2026-11-10', 100), tx('2026-11-28', 500), tx('2026-12-10', 150)]
  assert.deepEqual(view(txs).comparison, { pct: 50, day: 22 })
  // Mês já fechado: compara os dois inteiros.
  assert.deepEqual(view(txs, new Date(2027, 0, 5)).comparison, { pct: -75, day: null })
})

test('sem base para comparar não há comparação', () => {
  assert.equal(view([tx('2026-12-10', 150)]).comparison, null)
  assert.equal(view([tx('2026-11-01', 100), tx('2026-12-01', 150)], new Date(2026, 11, 3)).comparison, null)
})

test('mês por ler é null; mês lido sem movimentos não é', () => {
  assert.equal(monthView({ months: {}, categories }, dec, now), null)
  const v = view([])
  assert.equal(v.totals.expense, 0)
  assert.equal(v.evolution.length, 6)
})
