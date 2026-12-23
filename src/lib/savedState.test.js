import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { clearSaved, readSaved, setSavedOwner, writeSaved } from './savedState.js'

let full = false
beforeEach(() => {
  full = false
  const store = {}
  Object.defineProperties(store, {
    getItem: { value: (k) => store[k] ?? null },
    setItem: {
      value: (k, v) => {
        if (full) throw new Error('QuotaExceededError')
        store[k] = v
      },
    },
    removeItem: { value: (k) => delete store[k] },
  })
  globalThis.localStorage = store
  setSavedOwner('ana')
})

test('cada pessoa só lê o que é dela, e sem dono não se guarda nada', () => {
  writeSaved('month', { total: 5 })
  assert.deepEqual(readSaved('month'), { total: 5 })
  setSavedOwner('rui')
  assert.equal(readSaved('month'), null)
  setSavedOwner(null)
  writeSaved('month', { total: 9 })
  assert.deepEqual(Object.keys(localStorage), ['stingy.saved.ana.month'])
})

test('terminar sessão apaga tudo, sem tocar nas outras chaves', () => {
  localStorage.setItem('stingy.theme', 'dark')
  writeSaved('month', 1)
  writeSaved('lists', 2)
  clearSaved()
  assert.deepEqual(Object.keys(localStorage), ['stingy.theme'])
})

test('sem espaço não fica a leitura antiga', () => {
  writeSaved('month', 'antiga')
  full = true
  writeSaved('month', 'nova')
  assert.equal(readSaved('month'), null)
})
