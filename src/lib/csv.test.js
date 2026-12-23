import test from 'node:test'
import assert from 'node:assert/strict'
import { toCsv } from './csv.js'
import { setFormat } from './format.js'

const headers = [
  { label: 'Valor', value: (r) => r.amount },
  { label: 'Nota', value: (r) => r.note },
]
const lines = (rows) => toCsv(rows, headers).replace('\uFEFF', '').split('\r\n')

test('em português: ponto e vírgula entre colunas e vírgula nos cêntimos', () => {
  assert.deepEqual(lines([{ amount: 1234.5, note: 'Pão, leite' }, { amount: -3, note: null }]), ['Valor;Nota', '1234,50;Pão, leite', '-3,00;'])
})

test('em inglês: vírgula entre colunas e ponto nos cêntimos', () => {
  setFormat({ locale: 'en-GB' })
  assert.deepEqual(lines([{ amount: 1234.5, note: 'Bread, milk' }]), ['Valor,Nota', '1234.50,"Bread, milk"'])
  setFormat({ locale: 'pt-PT' })
})

test('aspas, separador e mudança de linha dentro da nota', () => {
  assert.deepEqual(lines([{ amount: 1, note: 'a;b "c"' }]), ['Valor;Nota', '1,00;"a;b ""c"""'])
})

test('uma nota nunca sai como fórmula', () => {
  for (const note of ['=1+1', '+351', '-5', '@SUM(A1)']) assert.equal(lines([{ amount: 1, note }])[1], `1,00;'${note}`)
})
