import test from 'node:test'
import assert from 'node:assert/strict'
import { categoriesForTotals, normalizeSettings, splitFriendShares } from './appSettings.js'
import { applyFriendShares, monthTotals } from './monthTotals.js'

const cats = [
  { id: 'emp', is_lending: true },
  { id: 'dev', is_lending: true },
  { id: 'fam' },
  { id: 'cas' },
]
const tx = (type, amount, category_id, id) => ({ type, amount, category_id, id })

test('normalizeSettings: valores inválidos voltam ao padrão', () => {
  const all = { daily: true, monthly: true, friends: true }
  assert.deepEqual(normalizeSettings(null), { theme: 'system', lendingInTotals: false, notify: all })
  assert.deepEqual(normalizeSettings({ theme: 'roxo', lendingInTotals: 'sim' }), {
    theme: 'system',
    lendingInTotals: false,
    notify: all,
  })
  assert.deepEqual(normalizeSettings({ theme: 'dark', lendingInTotals: true, goals: ['x'], notify: { monthly: false } }), {
    theme: 'dark',
    lendingInTotals: true,
    notify: { daily: true, monthly: false, friends: true },
  })
})

// Caso real (avó, 28-29/11): pagaste 22,97 € por ela, ela deu 25 € e ficaste
// com 2,03 € (registados à parte, em Família/Mesada).
const avo = [
  tx('expense', 22.97, 'emp'),
  tx('income', 22.97, 'dev'),
  tx('income', 2.03, 'fam'),
]

test('modo padrão: só a oferta conta como ganho, o empréstimo fica à parte', () => {
  const s = { lendingInTotals: false }
  const totals = monthTotals(avo, categoriesForTotals(cats, s))
  assert.equal(totals.income, 2.03)
  assert.equal(totals.expense, 0)
  assert.equal(totals.lentOut, 22.97)
  assert.equal(totals.lentBack, 22.97)
})

test('modo "conta tudo": empréstimo é gasto e devolução é ganho', () => {
  const s = { lendingInTotals: true }
  const totals = monthTotals(avo, categoriesForTotals(cats, s))
  assert.equal(totals.income, 25)
  assert.equal(totals.expense, 22.97)
  assert.equal(totals.lentOut, 0)
  assert.equal(totals.lentBack, 0)
})

test('divisão com amigo: no modo "conta tudo" o valor inteiro é gasto', () => {
  const txs = [tx('expense', 20, 'cas', 'u')]
  const shares = new Map([['u', 10]])
  const off = { lendingInTotals: false }
  const on = { lendingInTotals: true }
  const keep = (s) => (splitFriendShares(s) ? applyFriendShares(txs, shares, cats) : txs)
  assert.equal(monthTotals(keep(off), categoriesForTotals(cats, off)).expense, 10)
  assert.equal(monthTotals(keep(on), categoriesForTotals(cats, on)).expense, 20)
})
