import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { RELOCK_AFTER_MS, isUnlockedThisSession, markUnlocked, noteAppHidden, relockIfAway } from './appLock.js'

beforeEach(() => {
  const store = new Map()
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v),
      removeItem: (k) => store.delete(k),
    },
  })
})

function returnAfter(t, ms) {
  t.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 })
  markUnlocked('ana')
  noteAppHidden()
  t.mock.timers.setTime(1_800_000_000_000 + ms)
  return relockIfAway()
}

test('voltar logo não pede o Face ID outra vez', (t) => {
  assert.equal(returnAfter(t, RELOCK_AFTER_MS), false)
  assert.equal(isUnlockedThisSession('ana'), true)
})

test('voltar passado muito tempo bloqueia, mesmo que a página tenha sido carregada de novo', (t) => {
  // Nada fica em memória: o que se lê vem todo do armazenamento da sessão.
  assert.equal(returnAfter(t, RELOCK_AFTER_MS + 1), true)
  assert.equal(isUnlockedThisSession('ana'), false)
})

test('página recarregada em segundo plano: conta desde a primeira saída', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 })
  markUnlocked('ana')
  noteAppHidden()
  t.mock.timers.setTime(1_800_000_000_000 + RELOCK_AFTER_MS)
  noteAppHidden()
  t.mock.timers.setTime(1_800_000_000_000 + RELOCK_AFTER_MS + 60_000)
  assert.equal(relockIfAway(), true)
})

test('com a hora do telemóvel atrasada também bloqueia', (t) => {
  assert.equal(returnAfter(t, -60_000), true)
})

test('sem ter saído, nada muda; e a marca é só de quem desbloqueou', () => {
  markUnlocked('ana')
  assert.equal(relockIfAway(), false)
  assert.equal(isUnlockedThisSession('ana'), true)
  assert.equal(isUnlockedThisSession('rui'), false)
})
