import test from 'node:test'
import assert from 'node:assert/strict'
import { pdfText } from './pdfText.js'

test('fica o que o PDF sabe desenhar, incluindo o euro e os acentos', () => {
  assert.equal(pdfText('Água, pão e “café” – 4\u00A0164,25\u00A0€'), 'Água, pão e “café” – 4 164,25 €')
})

test('emojis caem e as letras de fora passam à mais próxima', () => {
  assert.equal(pdfText('🍕 Pizza → casa da Łucja'), 'Pizza -> casa da Lucja')
  assert.equal(pdfText('Jiří Dvořák 👨‍👩‍👧 1️⃣'), 'Jirí Dvorák 1')
})

test('outros alfabetos ficam assinalados, e vazio continua vazio', () => {
  assert.equal(pdfText('Мир'), '???')
  assert.equal(pdfText('🍕'), '')
  assert.equal(pdfText(null), '')
})
