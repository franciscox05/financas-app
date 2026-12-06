import { test } from 'node:test'
import assert from 'node:assert/strict'
import { t } from '../i18n/index.js'
import { errorText } from './errorText.js'

test('falha de rede em qualquer browser, com ou sem o prefixo do postgrest', () => {
  for (const message of ['Failed to fetch', 'TypeError: Load failed', 'NetworkError when attempting to fetch resource.', 'TypeError: fetch failed', 'TypeError: A server with the specified hostname could not be found.']) {
    assert.equal(errorText({ message, code: '' }), t('err.network'))
  }
})

test('erro técnico do servidor ou do código vira mensagem genérica', () => {
  assert.equal(errorText({ message: 'duplicate key value violates unique constraint', code: '23505' }), t('err.generic'))
  assert.equal(errorText({ message: 'JSON object requested', code: 'PGRST116' }), t('err.generic'))
  assert.equal(errorText(new TypeError("Cannot read properties of undefined (reading 'id')")), t('err.generic'))
})

test('mensagens escritas para a pessoa passam tal e qual', () => {
  assert.equal(errorText({ message: 'Já estão ligados.', code: 'P0001' }), 'Já estão ligados.')
  assert.equal(errorText(new Error('Escolhe a conta.')), 'Escolhe a conta.')
  assert.equal(errorText(undefined), '')
})
