import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findDuplicates } from './importDuplicates.js'

const tx = (note, amount, day = '2026-12-01', extra = {}) => ({ note, amount, occurred_on: day, type: 'expense', ...extra })
const row = (note, amount, day = '2026-12-01', extra = {}) => ({ note, amount, occurredOn: day, type: 'expense', ...extra })

test('mesma nota: igual; nota diferente com mesmo dia e valor: provável', () => {
  const out = findDuplicates([tx('Café', '0.65'), tx('Creatina', '14.47')], [row('cafe', 0.65), row('ZUMUB PT LISBOA', 14.47)])
  assert.deepEqual(out.map((o) => o.level), ['same', 'likely'])
  assert.equal(out[1].match, 'Creatina')
})

test('um registo só cobre uma linha do banco', () => {
  const out = findDuplicates([tx('Café', '0.65')], [row('PAG CAFE', 0.65), row('PAG CAFE', 0.65)])
  assert.deepEqual(out.map((o) => o.level), ['likely', null])
})

test('a igual não é gasta por uma parecida que vem antes', () => {
  const out = findDuplicates([tx('Café', '0.65')], [row('OUTRA COISA', 0.65), row('café', 0.65)])
  assert.deepEqual(out.map((o) => o.level), [null, 'same'])
})

test('registo dividido conta pelo total do grupo', () => {
  const existing = [tx('Capa', '9.00', '2026-11-29', { group_id: 'g' }), tx('Pia', '6.20', '2026-11-29', { group_id: 'g' })]
  const out = findDuplicates(existing, [row('AUTO LOJA', 15.2, '2026-11-29'), row('AUTO LOJA', 9, '2026-11-29')])
  assert.deepEqual(out.map((o) => o.level), ['likely', null])
})

test('outro dia, outro valor, outro tipo ou linha ilegível: nada', () => {
  const out = findDuplicates([tx('Café', '0.65')], [
    row('Café', 0.65, '2026-12-02'),
    row('Café', 0.66),
    row('Café', 0.65, '2026-12-01', { type: 'income' }),
    row('Café', 0.65, '2026-12-01', { invalid: true }),
  ])
  assert.deepEqual(out.map((o) => o.level), [null, null, null, null])
})

test('devolução com oferta: duas transações no mesmo dia somam o valor do banco', () => {
  const existing = [
    { occurred_on: '2026-12-01', type: 'income', amount: 22.97, note: 'Avó pagou a pia' },
    { occurred_on: '2026-12-01', type: 'income', amount: 2.03, note: 'Diferença oferecida' },
  ]
  const rows = [{ occurredOn: '2026-12-01', amount: 25, type: 'income', note: 'TRF AVO' }]
  const [r] = findDuplicates(existing, rows)
  assert.equal(r.level, 'likely')
  assert.match(r.match, /Avó pagou a pia/)
})

test('duas transações que não somam o valor não são duplicado', () => {
  const existing = [
    { occurred_on: '2026-12-01', type: 'income', amount: 22.97, note: 'a' },
    { occurred_on: '2026-12-01', type: 'income', amount: 1, note: 'b' },
  ]
  const [r] = findDuplicates(existing, [{ occurredOn: '2026-12-01', amount: 25, type: 'income', note: 'x' }])
  assert.equal(r.level, null)
})
