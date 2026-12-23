import test from 'node:test'
import assert from 'node:assert/strict'
import { applyRefunds, restoreRefunds } from './refunds.js'
import { monthTotals } from './monthTotals.js'

const cats = [
  { id: 'vest', name: 'Vestuário', type: 'expense' },
  { id: 'dev', name: 'Devoluções', type: 'income', is_lending: true },
  { id: 'reemb', name: 'Reembolsos', type: 'income' },
]
const compra = { id: 'c', type: 'expense', amount: 100, category_id: 'vest', occurred_on: '2026-01-20' }
const reembolso = (date, amount = 100) => ({ id: 'r', type: 'income', amount, category_id: 'reemb', refund_category_id: 'vest', occurred_on: date })

test('reembolso no mesmo mês: gasto líquido 0 e não conta como ganho', () => {
  const t = monthTotals(applyRefunds([compra, reembolso('2026-01-25')], cats), cats)
  assert.equal(t.income, 0)
  assert.equal(t.expense, 0)
})

test('reembolso parcial desce só o que foi devolvido', () => {
  const t = monthTotals(applyRefunds([compra, reembolso('2026-01-25', 30)], cats), cats)
  assert.equal(t.expense, 70)
  assert.equal(t.income, 0)
})

test('meses diferentes: janeiro fica com o gasto e fevereiro com o reembolso', () => {
  const jan = monthTotals(applyRefunds([compra], cats), cats)
  const fev = monthTotals(applyRefunds([reembolso('2026-02-05')], cats), cats)
  assert.equal(jan.expense, 100)
  assert.equal(fev.expense, -100)
  assert.equal(fev.income, 0)
  assert.equal(fev.income - fev.expense, 100) // o saldo do mês sobe 100, como o dinheiro na conta
})

test('um ganho normal (sem reembolso) não muda', () => {
  const normal = { id: 'g', type: 'income', amount: 50, category_id: 'reemb', occurred_on: '2026-01-25' }
  const out = applyRefunds([normal], cats)
  assert.equal(out[0], normal)
  assert.equal(monthTotals(out, cats).income, 50)
})

test('categoria do reembolso aparece na categoria da compra e restoreRefunds devolve o ganho original', () => {
  const [tx] = applyRefunds([reembolso('2026-01-25')], cats)
  assert.equal(tx.categories.name, 'Vestuário')
  assert.equal(restoreRefunds([tx])[0].type, 'income')
})

test('reembolso nunca é "devolução de amigo": não entra em Recebido de volta', () => {
  const t = monthTotals(applyRefunds([reembolso('2026-01-25')], cats), cats)
  assert.equal(t.lentBack, 0)
})
