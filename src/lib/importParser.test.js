import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildImportRows, detectMonthHeader, parseMonthText, unreadLines } from './importParser.js'

test('lê "Dia N ±valor€ nota" e ignora o resto do texto', () => {
  const text = 'Maio 25\nDia 3 -100€ aparelho\nDia 4 + 20,5 prenda\nRendimentos 500€\nBalanço: 20€'
  assert.deepEqual(parseMonthText(text), [
    { day: 3, sign: '-', amount: 100, note: 'aparelho' },
    { day: 4, sign: '+', amount: 20.5, note: 'prenda' },
  ])
  assert.deepEqual(detectMonthHeader(text), { month: 5, year: 2025 })
})

test('valores com milhares não ficam reduzidos a euros', () => {
  const amounts = parseMonthText('Dia 1 -1.200,50€ renda\nDia 1 -1.200€ renda\nDia 1 -1 200€ renda\nDia 1 -1200 renda')
  assert.deepEqual(amounts.map((r) => [r.amount, r.note]), [
    [1200.5, 'renda'],
    [1200, 'renda'],
    [1200, 'renda'],
    [1200, 'renda'],
  ])
  assert.deepEqual(parseMonthText('Dia 1 -20 100 laranjas')[0], { day: 1, sign: '-', amount: 20, note: '100 laranjas' })
})

test('linhas "Dia N" que não se leem são devolvidas, incluindo dias que não existem no mês', () => {
  const text = 'Dia 3 -100€ aparelho\nDia 6 50€ prenda\nDia 31 -2€ café\nGastos 30€'
  assert.deepEqual(unreadLines(text, 2026, 11), ['Dia 6 50€ prenda', 'Dia 31 -2€ café'])
  assert.deepEqual(unreadLines(text, 2026, 12), ['Dia 6 50€ prenda'])
  assert.deepEqual(buildImportRows(parseMonthText(text), 2026, 11).map((r) => r.occurredOn), ['2026-11-03'])
})
