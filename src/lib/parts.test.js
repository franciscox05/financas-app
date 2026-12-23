import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emptyPart, groupSummary, partsFromTransactions, planPartsSave, remainingCents, validateParts } from './parts.js'

const LENDING = 'cat-lend'

test('o caso da pia: 15,20 dividido em capa 9,00 e parte da avó 6,20', () => {
  const parts = [
    { ...emptyPart(), id: 'tx1', amount: '9.00', note: 'Capa volante', categoryId: 'lazer' },
    emptyPart({ amount: '6.20', note: 'Pia do cão', friendId: 'avo' }),
  ]
  assert.equal(remainingCents(1520, parts), 0)
  assert.equal(validateParts(1520, parts, { type: 'expense' }), null)
  const existing = [{ id: 'tx1', amount: '15.20', category_id: 'lazer', note: 'Capa volante + manípulo' }]
  const plan = planPartsSave(parts, existing, { lendingCategoryId: LENDING })
  assert.deepEqual(plan.updates, [{ id: 'tx1', amount: 9, category_id: 'lazer', note: 'Capa volante' }])
  assert.deepEqual(plan.inserts, [{ amount: 6.2, categoryId: LENDING, note: 'Pia do cão', friendId: 'avo' }])
  assert.deepEqual(plan.deletes, [])
})

test('a soma tem de bater com o total, ao cêntimo', () => {
  const parts = [emptyPart({ amount: '0.95', categoryId: 'a' }), emptyPart({ amount: '0.69', categoryId: 'b' })]
  assert.equal(remainingCents(165, parts), 1)
  assert.equal(validateParts(165, parts, { type: 'expense' }), 'parts.err.sum')
})

test('pede pelo menos duas partes, categoria e valor', () => {
  assert.equal(validateParts(100, [emptyPart({ amount: '1', categoryId: 'a' })], { type: 'expense' }), 'parts.err.two')
  assert.equal(
    validateParts(100, [emptyPart({ amount: '0.5', categoryId: 'a' }), emptyPart({ amount: '0.5' })], { type: 'expense' }),
    'parts.err.category',
  )
  assert.equal(
    validateParts(100, [emptyPart({ amount: '1', categoryId: 'a' }), emptyPart({ amount: '', categoryId: 'b' })], { type: 'expense' }),
    'parts.err.amount',
  )
})

test('pessoa só em gastos e sem repetir', () => {
  const twice = [
    emptyPart({ amount: '1', categoryId: 'a' }),
    emptyPart({ amount: '1', friendId: 'f' }),
    emptyPart({ amount: '1', friendId: 'f' }),
  ]
  assert.equal(validateParts(300, twice, { type: 'expense' }), 'parts.err.repeatFriend')
  const income = [emptyPart({ amount: '1', categoryId: 'a' }), emptyPart({ amount: '1', friendId: 'f' })]
  assert.equal(validateParts(200, income, { type: 'income' }), 'parts.err.personIncome')
})

test('divisão antiga com amigo fica presa dentro da parte e entra no total', () => {
  const tx = { id: 'tx1', amount: '15.20', category_id: 'lazer', note: 'x' }
  const links = [{ transaction_id: 'tx1', friend_id: 'avo', amount: '6.20' }]
  const [p] = partsFromTransactions([tx], links, new Set([LENDING]), new Map([['avo', 'Avó']]))
  assert.equal(p.amount, '9.00')
  assert.equal(p.lockedCents, 620)
  assert.deepEqual(p.lockedNames, ['Avó'])
  const parts = [{ ...p, amount: '5.00' }, emptyPart({ amount: '4.00', categoryId: 'transp' })]
  assert.equal(validateParts(1520, parts, { type: 'expense' }), null)
  const plan = planPartsSave(parts, [tx], { lendingCategoryId: LENDING })
  // A transação original fica com a sua parte + a do amigo (11,20).
  assert.equal(plan.updates[0].amount, 11.2)
})

test('parte de pessoa já criada fica presa e não se apaga nem muda', () => {
  const txs = [
    { id: 'a', amount: '9.00', category_id: 'lazer', note: 'Capa' },
    { id: 'b', amount: '6.20', category_id: LENDING, note: 'Pia' },
  ]
  const links = [{ transaction_id: 'b', friend_id: 'avo', amount: '6.20' }]
  const parts = partsFromTransactions(txs, links, new Set([LENDING]))
  assert.equal(parts[1].locked, true)
  const edited = [{ ...parts[0], amount: '4.00' }, parts[1], emptyPart({ amount: '5.00', categoryId: 'x' })]
  assert.equal(validateParts(1520, edited, { type: 'expense' }), null)
  const plan = planPartsSave(edited, txs, { lendingCategoryId: LENDING })
  assert.deepEqual(plan.deletes, [])
  assert.equal(plan.updates.length, 1)
  assert.equal(plan.inserts.length, 1)
})

test('tirar uma parte apaga a transação dela', () => {
  const txs = [
    { id: 'a', amount: '1', category_id: 'x', note: null },
    { id: 'b', amount: '1', category_id: 'y', note: null },
    { id: 'c', amount: '1', category_id: 'z', note: null },
  ]
  const parts = partsFromTransactions(txs, [], new Set())
  const plan = planPartsSave([parts[0], { ...parts[1], amount: '2.00' }], txs, { lendingCategoryId: LENDING })
  assert.deepEqual(plan.deletes, ['c'])
})

test('resumo do grupo na linha', () => {
  const g = [
    { id: 'b', amount: '6.20', created_at: '2026-12-01T10:00:01Z' },
    { id: 'a', amount: '9.00', created_at: '2026-12-01T10:00:00Z' },
  ]
  assert.deepEqual(groupSummary(g, 'b'), { index: 2, count: 2, total: 15.2 })
})

test('collapseGroups junta as partes numa linha e deixa o resto', async () => {
  const { collapseGroups } = await import('./parts.js')
  const row = (id, group_id, amount, created_at) => ({ id, source: 'transaction', group_id, amount, type: 'expense', occurred_on: '2026-12-03', account_name: 'Cartão', created_at })
  const rows = [row('a', 'g', '0.90', '1'), { id: 'x', source: 'transaction', group_id: null, amount: '5', created_at: '2' }, row('b', 'g', '0.98', '3'), row('c', 'solo', '2', '4')]
  const out = collapseGroups(rows)
  assert.equal(out.length, 3)
  assert.equal(out[0].source, 'group')
  assert.deepEqual(out[0].parts.map((p) => p.id), ['a', 'b'])
  assert.equal(out[1].id, 'x')
  assert.equal(out[2].id, 'c')
})

test('collapseGroups usa o nome do registo quando existe', async () => {
  const { collapseGroups } = await import('./parts.js')
  const full = new Map([['g', [
    { id: 'a', group_id: 'g', group_title: 'Compras KFC', amount: '6', type: 'expense', created_at: '1' },
    { id: 'b', group_id: 'g', group_title: 'Compras KFC', amount: '4', type: 'expense', created_at: '2' },
  ]]])
  const rows = [{ id: 'a', source: 'transaction', group_id: 'g', amount: '6', type: 'expense', created_at: '1' }, { id: 'b', source: 'transaction', group_id: 'g', amount: '4', type: 'expense', created_at: '2' }]
  assert.equal(collapseGroups(rows, full)[0].title, 'Compras KFC')
  assert.equal(collapseGroups(rows)[0].title, null)
})

test('validateParts com requireNote pede a descrição de cada parte', () => {
  const parts = [emptyPart({ amount: '6', categoryId: 'a', note: 'Menu' }), emptyPart({ amount: '4', categoryId: 'a' })]
  assert.equal(validateParts(1000, parts, { type: 'expense', requireNote: true }), 'parts.err.note')
  assert.equal(validateParts(1000, parts, { type: 'expense' }), null)
  parts[1].note = 'Gelado'
  assert.equal(validateParts(1000, parts, { type: 'expense', requireNote: true }), null)
})

test('planPartsSave: parte existente que passa a pessoa é trocada por uma nova (cria o movimento)', () => {
  const existing = [
    { id: 't1', amount: 10, category_id: 'c1', note: 'Mine' },
    { id: 't2', amount: 5, category_id: 'c1', note: 'Outra' },
  ]
  const parts = [
    { key: 't1', id: 't1', amount: '10.00', note: 'Mine', categoryId: 'c1', friendId: '', lockedCents: 0, locked: false },
    { key: 't2', id: 't2', amount: '5.00', note: 'Outra', categoryId: '', friendId: 'f1', lockedCents: 0, locked: false },
  ]
  const plan = planPartsSave(parts, existing, { lendingCategoryId: 'L' })
  assert.deepEqual(plan.deletes, ['t2'])
  assert.deepEqual(plan.updates, [])
  assert.equal(plan.inserts.length, 1)
  assert.equal(plan.inserts[0].friendId, 'f1')
  assert.equal(plan.inserts[0].categoryId, 'L')
})

test('validateParts: parte com pessoas ligadas já não troca para outra pessoa', () => {
  const parts = [
    { key: 'a', id: 'a', amount: '5.00', note: 'x', categoryId: '', friendId: 'f1', lockedCents: 500, locked: false },
    { key: 'b', id: null, amount: '5.00', note: 'y', categoryId: 'c', friendId: '', lockedCents: 0, locked: false },
  ]
  assert.equal(validateParts(1500, parts, { type: 'expense' }), 'parts.err.lockedSwitch')
})
