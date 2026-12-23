import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { sharedFetch } from './sharedFetch.js'

const API = 'https://x.test/rest/v1/'
let calls
let release
beforeEach(() => {
  calls = []
  release = []
  globalThis.fetch = (url, init = {}) => {
    calls.push(`${init.method ?? 'GET'} ${url}`)
    return new Promise((resolve) => release.push(() => resolve(new Response('resposta'))))
  }
})
const finish = () => release.splice(0).forEach((r) => r())

test('leituras iguais ao mesmo tempo fazem um só pedido e cada uma lê a sua cópia', async () => {
  const all = Promise.all([sharedFetch(`${API}friends`), sharedFetch(`${API}friends`), sharedFetch(`${API}accounts`)])
  finish()
  const texts = await Promise.all((await all).map((r) => r.text()))
  assert.equal(calls.length, 2)
  assert.deepEqual(texts, ['resposta', 'resposta', 'resposta'])
})

test('depois de acabar, ou com outra sessão, há pedido novo', async () => {
  const a = sharedFetch(`${API}friends`, { headers: { Authorization: 'a' } })
  const b = sharedFetch(`${API}friends`, { headers: { Authorization: 'b' } })
  finish()
  await Promise.all([a, b])
  const c = sharedFetch(`${API}friends`, { headers: { Authorization: 'a' } })
  finish()
  await c
  assert.equal(calls.length, 3)
})

test('uma leitura pedida depois de uma gravação não apanha uma resposta anterior', async () => {
  const old = sharedFetch(`${API}friends`)
  const write = sharedFetch(`${API}friends`, { method: 'POST' })
  release.pop()() // só a gravação acabou
  await write
  const fresh = sharedFetch(`${API}friends`)
  assert.deepEqual(calls.map((c) => c.split(' ')[0]), ['GET', 'POST', 'GET'])
  finish()
  await Promise.all([old, fresh])
})

test('uma falha chega a todos e não fica guardada', async () => {
  globalThis.fetch = async () => {
    calls.push('GET')
    throw new TypeError('Failed to fetch')
  }
  const results = await Promise.allSettled([sharedFetch(`${API}friends`), sharedFetch(`${API}friends`)])
  assert.deepEqual(results.map((r) => r.status), ['rejected', 'rejected'])
  await assert.rejects(sharedFetch(`${API}friends`))
  assert.equal(calls.length, 2)
})
