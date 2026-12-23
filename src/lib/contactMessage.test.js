import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizePhone, openDebtsText, reminderText, whatsappUrl, smsUrl, ledgerSummaryText } from './contactMessage.js'
import { eur } from './format.js'

test('normalizePhone: formatos portugueses convergem para 351 + 9 dígitos', () => {
  for (const raw of ['912 345 678', '+351 912345678', '00351912345678', '351912345678']) {
    assert.equal(normalizePhone(raw), '351912345678', raw)
  }
})

test('normalizePhone: inválidos dão null', () => {
  for (const raw of ['', null, undefined, 'abc', '123']) {
    assert.equal(normalizePhone(raw), null, String(raw))
  }
})

test('normalizePhone: números estrangeiros mantêm o indicativo', () => {
  assert.equal(normalizePhone('+44 7700 900123'), '447700900123')
})

test('reminderText: completo', () => {
  assert.equal(
    reminderText({ friendName: 'Miguel', amount: 8.8, note: 'Almoço de ontem', mbwayPhone: '912345678' }),
    `Olá Miguel! Ficou pendente ${eur(8.8)} (Almoço de ontem). Podes enviar por MB WAY para 912 345 678 quando puderes? Obrigado!`,
  )
})

test('reminderText: sem nota omite o parêntesis', () => {
  assert.equal(
    reminderText({ friendName: 'Miguel', amount: 8.8, mbwayPhone: '912345678' }),
    `Olá Miguel! Ficou pendente ${eur(8.8)}. Podes enviar por MB WAY para 912 345 678 quando puderes? Obrigado!`,
  )
})

test('reminderText: sem MB WAY troca a frase', () => {
  assert.equal(
    reminderText({ friendName: 'Miguel', amount: 8.8, note: 'Almoço de ontem' }),
    `Olá Miguel! Ficou pendente ${eur(8.8)} (Almoço de ontem). Podes enviar quando puderes? Obrigado!`,
  )
})

test('reminderText: MB WAY com 351 à frente mostra só os 9 dígitos agrupados', () => {
  const text = reminderText({ friendName: 'Miguel', amount: 8.8, mbwayPhone: '351912345678' })
  assert.ok(text.includes('para 912 345 678 quando'), text)
  assert.ok(!text.includes('351'), text)
})

test('openDebtsText: só as dívidas por pagar, das mais antigas para as mais recentes', () => {
  const debt = (id, note, amount, day, over = {}) => ({
    id, kind: 'paid_for_them', amount, note, occurred_on: `2026-12-${day}`, created_at: `2026-12-${day}T10:00:00Z`, status: 'confirmed', ...over,
  })
  const cinema = debt('a', 'Cinema', 10, '01')
  const dinner = debt('b', 'Jantar', 20, '05')
  const paid = { ...debt('c', 'Gelado', 5, '08'), target_entry_id: null }
  // Pagou 10: cobre o Cinema (o mais antigo); ficam o Jantar e o Gelado.
  const payment = { id: 'p', kind: 'repaid_to_me', amount: 10, occurred_on: '2026-12-10', created_at: '2026-12-10T10:00:00Z', status: 'confirmed' }
  assert.equal(openDebtsText([payment, paid, dinner, cinema]), 'Jantar, Gelado')
  // Pagou só a mais recente (escolhida): o lembrete não a pode pedir outra vez.
  assert.equal(openDebtsText([{ ...payment, amount: 5, target_entry_id: 'c' }, paid, dinner, cinema]), 'Cinema, Jantar')
  assert.equal(openDebtsText([]), '')
  assert.equal(openDebtsText([debt('x', null, 3, '02')]), '')
  const many = ['A', 'B', 'C', 'D', 'E'].map((n, i) => debt(n, n, 1, `0${i + 1}`))
  assert.equal(openDebtsText(many), 'A, B, C e mais 2')
})

test('whatsappUrl', () => {
  assert.equal(whatsappUrl('351912345678', 'Olá'), 'https://wa.me/351912345678?text=Ol%C3%A1')
  assert.equal(whatsappUrl(null, 'Olá'), 'https://wa.me/?text=Ol%C3%A1')
})

test('smsUrl', () => {
  assert.equal(smsUrl('351912345678', 'Olá'), 'sms:+351912345678?&body=Ol%C3%A1')
  assert.equal(smsUrl(null, 'Olá'), 'sms:?&body=Ol%C3%A1')
})

test('ledgerSummaryText: lista movimentos que contam e termina com o saldo', () => {
  const entries = [
    { kind: 'paid_for_them', amount: 25, note: 'Empréstimo', occurred_on: '2026-10-20', status: 'confirmed' },
    { kind: 'repaid_to_me', amount: 25, note: '', occurred_on: '2026-10-20', status: 'confirmed' },
    { kind: 'paid_for_them', amount: 999, occurred_on: '2026-10-19', status: 'declined', created_by: 'outro', user_id: 'eu' },
  ]
  const text = ledgerSummaryText({ friendName: 'Prima', entries, balance: 0 })
  assert.ok(text.includes('Conta-corrente com Prima'))
  assert.ok(text.includes(`20 out 2026 · Empréstimo: +${eur(25)}`))
  assert.ok(text.includes(`20 out 2026 · devolveu-me: -${eur(25)}`))
  assert.ok(!text.includes('999'))
  assert.ok(text.includes('Estão quites.'))
})

test('ledgerSummaryText: saldo diferente de zero em cada sentido', () => {
  assert.ok(
    ledgerSummaryText({ friendName: 'Prima', entries: [], balance: 12.5 }).includes(
      `Saldo atual: Prima deve-te ${eur(12.5)}.`,
    ),
  )
  assert.ok(
    ledgerSummaryText({ friendName: 'Prima', entries: [], balance: -12.5 }).includes(
      `Saldo atual: deves ${eur(12.5)} a Prima.`,
    ),
  )
})

test('formatPhoneDisplay mostra números portugueses legíveis e estrangeiros com +', async () => {
  const { formatPhoneDisplay } = await import('./contactMessage.js')
  assert.equal(formatPhoneDisplay('351912345678'), '912 345 678')
  assert.equal(formatPhoneDisplay('447911123456'), '+447911123456')
  assert.equal(formatPhoneDisplay(''), '')
})
