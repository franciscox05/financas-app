import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseSmartQuery } from './smartSearch.js'

const now = new Date(2026, 11, 22)
const parse = (q) => parseSmartQuery(q, now)

test('texto: cada palavra conta, sem acentos nem maiúsculas', () => {
  assert.deepEqual(parse('  Café  da MANHÃ ').terms, ['cafe', 'da', 'manha'])
  assert.deepEqual(parse(''), { dates: null, compare: [], anyOf: [], terms: [] })
})

test('um número procura no valor e no texto; só é ano se fizer sentido', () => {
  assert.deepEqual(parse('1150').anyOf, ['search_text.ilike."*1150*",and(amount.gte.1150,amount.lt.1151)'])
  assert.match(parse('2025').anyOf[0], /occurred_on\.gte\.2025-01-01,occurred_on\.lt\.2026-01-01/)
  assert.deepEqual(parse('12,50').anyOf, ['search_text.ilike."*12,50*",amount.eq.12.5'])
  assert.match(parse('1.150€').anyOf[0], /amount\.gte\.1150/)
})

test('comparações de valor', () => {
  assert.deepEqual(parse('ikea >50 <=1.200,50').compare, [{ op: 'gt', value: 50 }, { op: 'lte', value: 1200.5 }])
  assert.deepEqual(parse('ikea >50').terms, ['ikea'])
  assert.deepEqual(parse('>abc').terms, ['>abc'])
})

test('meses em português e inglês: o mais recente, ou o do ano escrito', () => {
  assert.deepEqual(parse('outubro').dates, { from: '2026-10-01', to: '2026-11-01' })
  assert.deepEqual(parse('March 25').dates, { from: '2025-03-01', to: '2025-04-01' })
  assert.deepEqual(parse('dezembro 2025').dates, { from: '2025-12-01', to: '2026-01-01' })
  assert.deepEqual(parseSmartQuery('dezembro', new Date(2027, 0, 5)).dates, { from: '2026-12-01', to: '2027-01-01' })
})

test('dias: 25/12 é o último que passou', () => {
  assert.deepEqual(parse('20/12').dates, { from: '2026-12-20', to: '2026-12-21' })
  assert.deepEqual(parse('25/12').dates, { from: '2025-12-25', to: '2025-12-26' })
  assert.deepEqual(parse('31-01-2026').dates, { from: '2026-01-31', to: '2026-02-01' })
  assert.deepEqual(parse('12/25').terms, ['12/25'])
})
