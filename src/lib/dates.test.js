import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setLanguage } from '../i18n/index.js'
import { dayMonth, monthKey, monthName, monthWord, parseMonthKey, weekdayName, weekdayShort } from './dates.js'

test('parseMonthKey é o contrário de monthKey', () => {
  assert.equal(monthKey(parseMonthKey('2026-11')), '2026-11')
  assert.deepEqual(parseMonthKey('2026-01'), new Date(2026, 0, 1))
})

test('parseMonthKey ignora o que não é um mês', () => {
  for (const text of [null, undefined, '', '2026', '2026-00', '2026-13', '2026-1', 'novembro']) {
    assert.equal(parseMonthKey(text), null, String(text))
  }
})

test('meses e dias da semana a meio de uma frase, em título e abreviados, nas duas línguas', () => {
  assert.deepEqual([monthWord(3), monthName(3), dayMonth('2026-03-05')], ['março', 'Março', '5 de março'])
  assert.deepEqual([weekdayName(1), weekdayName(7), weekdayShort(6)], ['segunda-feira', 'domingo', 'Sáb'])
  setLanguage('en')
  assert.deepEqual([monthWord(3), monthName(3), dayMonth('2026-03-05')], ['March', 'March', '5 March'])
  assert.deepEqual([weekdayName(1), weekdayShort(6)], ['Monday', 'Sat'])
  setLanguage('pt')
})
