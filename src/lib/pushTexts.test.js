import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import {
  friendMessage,
  isOverdueReminderDay,
  monthlyMessage,
  overdueMessage,
} from '../../supabase/functions/_shared/texts.js'

const MIGRATIONS = new URL('../../supabase/migrations/', import.meta.url)

// O corpo da última versão de uma função nas migrações.
function latestFunction(name) {
  let latest = ''
  for (const file of readdirSync(MIGRATIONS).sort()) {
    const sql = readFileSync(new URL(file, MIGRATIONS), 'utf8')
    const start = sql.search(new RegExp(`create (or replace )?function public\\.${name}\\(\\)`))
    if (start !== -1) latest = sql.slice(start, sql.indexOf('end $$', start))
  }
  return latest
}

test('resumo do mês: abre o Balanço desse mês, no idioma da pessoa', () => {
  assert.deepEqual(monthlyMessage({ month: '2026-11', hasRecords: true, locale: null }), {
    title: 'Resumo de novembro',
    body: 'Já está pronto. Toca para veres como correu o mês.',
    url: '/balanco?mes=2026-11',
  })
  assert.equal(monthlyMessage({ month: '2026-11', hasRecords: true, locale: 'en' }).title, 'Your November summary')
})

test('resumo do mês: quem não registou nada recebe um convite, sem link para um Balanço vazio', () => {
  const message = monthlyMessage({ month: '2026-12', hasRecords: false, locale: 'pt' })
  assert.match(message.body, /Não registaste nada em dezembro/)
  assert.equal(message.url, '/')
})

test('prazo passado: avisa no dia a seguir e depois uma vez por semana', () => {
  const days = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-27', '2026-12-28', '2027-01-04']
  assert.deepEqual(days.filter((today) => isOverdueReminderDay('2026-12-20', today)), ['2026-12-21', '2026-12-28', '2027-01-04'])
})

test('prazo passado: a mudança da hora não estraga a conta dos dias', () => {
  assert.equal(isOverdueReminderDay('2026-03-28', '2026-03-29'), true)
  assert.equal(isOverdueReminderDay('2026-10-24', '2026-10-31'), false)
  assert.equal(isOverdueReminderDay('2026-10-24', '2026-11-01'), true)
})

test('prazo passado: com um amigo abre a ficha dele; com vários, a lista', () => {
  const one = overdueMessage({ friends: [{ id: 'f1', name: 'Miguel' }], locale: 'pt' })
  assert.deepEqual([one.title, one.url], ['Miguel', '/dividas/f1'])
  const two = overdueMessage({ friends: [{ id: 'f1', name: 'Miguel' }, { id: 'f2', name: 'Ana' }], locale: 'en' })
  assert.deepEqual([two.title, two.body, two.url], ['Stingy', '2 friends have a debt past its due date. Tap to see.', '/dividas'])
})

test('avisos de amigos: em português ficam como a base de dados os escreve', () => {
  const body = 'Ana aceitou o teu movimento.'
  assert.deepEqual(friendMessage({ title: 'Movimento aceite', body, locale: 'pt' }), { title: 'Movimento aceite', body })
  assert.equal(friendMessage({ title: '', body, locale: null }).title, 'Stingy')
})

test('avisos de amigos: um texto desconhecido segue em português', () => {
  const message = { title: 'Outra coisa', body: 'Um texto novo.' }
  assert.deepEqual(friendMessage({ ...message, locale: 'en' }), message)
})

test('avisos de amigos: todos os textos da base de dados têm tradução', () => {
  const sql = latestFunction('friend_requests_push') + latestFunction('ledger_entries_push')
  const bodies = [...sql.matchAll(/(\|\| )?'([^']+\.)'/g)].map((m) => (m[1] ? 'Ana' : '') + m[2])
  assert.ok(bodies.length >= 11, `só encontrei ${bodies.length} textos`)
  for (const body of bodies) {
    assert.notEqual(friendMessage({ title: 'Ana', body, locale: 'en' }).body, body, `falta traduzir: ${body}`)
  }
  const titles = [...sql.matchAll(/_push\([^,]+,\s*'([^']+)'/g), ...sql.matchAll(/(?:then|else) '([^'.]+)'/g)].map((m) => m[1])
  assert.ok(titles.length >= 8, `só encontrei ${titles.length} títulos`)
  for (const title of titles) {
    assert.notEqual(friendMessage({ title, body: 'Ana aceitou o teu movimento.', locale: 'en' }).title, title, `falta traduzir: ${title}`)
  }
})
