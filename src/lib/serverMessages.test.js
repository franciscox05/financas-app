import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { serverMessageInEnglish } from './serverMessages.js'

const folder = new URL('../../supabase/migrations/', import.meta.url)

// Mensagens da última versão de cada função que ainda existe.
function currentMessages() {
  const functions = new Map()
  for (const file of readdirSync(folder).sort()) {
    const sql = readFileSync(new URL(file, folder), 'utf8').replace(/\r\n/g, '\n')
    const steps =
      /create (?:or replace )?function public\.(\w+)[\s\S]*?as (\$\w*\$)([\s\S]*?)\2|drop function (?:if exists )?public\.(\w+)/gi
    for (const [, created, , body, dropped] of sql.matchAll(steps)) {
      if (dropped) functions.delete(dropped)
      else functions.set(created, body)
    }
    // Migração que só troca o texto de funções que já existem.
    if (file.endsWith('_mensagens_sem_genero.sql')) {
      for (const [, name, before, after] of sql.matchAll(/\('(\w+)', '([^']+)', '([^']+)'\)/g)) {
        functions.set(name, functions.get(name).replaceAll(before, after))
      }
    }
  }
  const messages = new Set()
  for (const body of functions.values()) {
    for (const [, text] of body.matchAll(/raise (?:exception|unique_violation using message =)\s+'((?:[^']|'')*)'/g)) {
      messages.add(text.replaceAll("''", "'"))
    }
  }
  return [...messages]
}

test('todas as mensagens da base de dados têm versão inglesa', () => {
  const messages = currentMessages()
  assert.ok(messages.length > 50, `só encontrou ${messages.length} mensagens`)
  // As do onboarding são técnicas e já estão em inglês.
  const missing = messages
    .filter((m) => /[A-ZÀ-Ú]/.test(m[0]))
    .filter((m) => {
      const shown = m.replaceAll('%', 'X')
      return serverMessageInEnglish(shown) === shown
    })
  assert.deepEqual(missing, [])
})

test('mantém os valores no sítio e não toca no que não conhece', () => {
  assert.equal(
    serverMessageInEnglish('Essa categoria é de gastos: escolhe uma de ganhos.'),
    'That category is for expenses: pick one for income.',
  )
  assert.equal(serverMessageInEnglish('As partes têm de somar 12,50.'), 'The parts have to add up to 12,50.')
  assert.equal(
    serverMessageInEnglish('Este registo está ligado a Zé (casa) na Stingy: apaga-o em Amigos.'),
    'This record is connected to Zé (casa) on Stingy: delete it in Friends.',
  )
  assert.equal(serverMessageInEnglish('outra coisa'), 'outra coisa')
})
