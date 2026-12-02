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
