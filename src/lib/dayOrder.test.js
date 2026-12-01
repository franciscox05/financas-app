import test from 'node:test'
import assert from 'node:assert/strict'
import { applyDayOrder, groupByDay, isMovable, planDayOrder } from './dayOrder.js'

const day = '2026-11-28'
const tx = (id, sortAt, extra = {}) => ({
  id,
  source: 'transaction',
  occurred_on: day,
  occurred_time: null,
  sort_at: sortAt,
  ...extra,
})

// Ordem final (topo primeiro) depois de aplicar e reordenar como a vista faz.
function finalOrder(rows, updates) {
  return applyDayOrder(rows, updates)
    .slice()
    .sort((a, b) => new Date(b.sort_at) - new Date(a.sort_at))
    .map((r) => r.id)
}

test('isMovable: só transações/transferências sem hora', () => {
  assert.equal(isMovable(tx('a', 'x')), true)
  assert.equal(isMovable(tx('a', 'x', { occurred_time: '14:00:00' })), false)
  assert.equal(isMovable({ source: 'ledger', occurred_time: null }), false)
  assert.equal(isMovable({ source: 'transfer', occurred_time: null }), true)
})

test('sem hora: a ordem arrastada é a ordem final', () => {
  const a = tx('a', '2026-11-28T20:00:00Z')
  const b = tx('b', '2026-11-28T19:00:00Z')
  const c = tx('c', '2026-11-28T18:00:00Z')
  const newOrder = [c, a, b]
  const { updates } = planDayOrder(newOrder)
  assert.equal(updates.length, 3)
  assert.deepEqual(finalOrder(newOrder, updates), ['c', 'a', 'b'])
})

test('entre dois com hora: fica entre eles e eles não mexem', () => {
  const h15 = tx('h15', '2026-11-28T15:00:00Z', { occurred_time: '15:00:00' })
  const h14 = tx('h14', '2026-11-28T14:00:00Z', { occurred_time: '14:00:00' })
  const free = tx('free', '2026-11-28T22:00:00Z')
  const newOrder = [h15, free, h14]
  const { updates } = planDayOrder(newOrder)
  assert.deepEqual(updates.map((u) => u.id), ['free'])
  const v = new Date(updates[0].manual_sort_at).getTime()
  assert.ok(v < Date.parse(h15.sort_at) && v > Date.parse(h14.sort_at))
  assert.deepEqual(finalOrder(newOrder, updates), ['h15', 'free', 'h14'])
})

test('dois com hora trocados: recusa', () => {
  const h15 = tx('h15', '2026-11-28T15:00:00Z', { occurred_time: '15:00:00' })
  const h14 = tx('h14', '2026-11-28T14:00:00Z', { occurred_time: '14:00:00' })
  assert.deepEqual(planDayOrder([h14, h15]), { error: 'timed' })
})

test('no topo e no fundo à volta de um fixo', () => {
  const fixed = tx('f', '2026-11-28T12:00:00Z', { occurred_time: '12:00:00' })
  const top1 = tx('t1', '2026-11-28T08:00:00Z')
  const top2 = tx('t2', '2026-11-28T09:00:00Z')
  const bottom = tx('b', '2026-11-28T23:00:00Z')
  const newOrder = [top1, top2, fixed, bottom]
  const { updates } = planDayOrder(newOrder)
  assert.deepEqual(finalOrder(newOrder, updates), ['t1', 't2', 'f', 'b'])
})

test('registos em bloco com o mesmo instante ficam na ordem escolhida', () => {
  const same = '2026-11-28T10:00:00Z'
  const rows = [tx('x', same), tx('y', same), tx('z', same)]
  const newOrder = [rows[2], rows[0], rows[1]]
  const { updates } = planDayOrder(newOrder)
  assert.deepEqual(finalOrder(newOrder, updates), ['z', 'x', 'y'])
})

test('groupByDay mantém a ordem', () => {
  const rows = [
    { id: 1, occurred_on: '2026-11-29' },
    { id: 2, occurred_on: '2026-11-29' },
    { id: 3, occurred_on: '2026-11-28' },
  ]
  assert.deepEqual(groupByDay(rows).map((d) => [d.day, d.rows.length]), [
    ['2026-11-29', 2],
    ['2026-11-28', 1],
  ])
})
