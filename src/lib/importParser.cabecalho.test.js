import { test } from 'node:test'
import assert from 'node:assert/strict'
import { detectMonthHeader } from './importParser.js'

test('cabeçalho do mês com o ano curto, completo ou com "de"', () => {
  for (const header of ['Maio 25', 'Maio 2025', 'Maio de 2025', 'MAIO DE 25']) {
    assert.deepEqual(detectMonthHeader(`${header}\nDia 3 -1€ café`), { month: 5, year: 2025 })
  }
  assert.equal(detectMonthHeader('Maio 1999'), null)
  assert.equal(detectMonthHeader('Dia 3 -25€ maio'), null)
})
