import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { defaultAccountId, rememberAccount } from './defaultAccount.js'

const accounts = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]

beforeEach(() => {
  const store = new Map()
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) }
})

test('sem histórico: a primeira conta', () => {
  assert.equal(defaultAccountId(accounts, 'expense'), 'a')
  assert.equal(defaultAccountId([], 'expense'), '')
})

test('a última usada, separada por tipo de registo', () => {
  rememberAccount('expense', 'c')
  assert.equal(defaultAccountId(accounts, 'expense'), 'c')
  assert.equal(defaultAccountId(accounts, 'income'), 'a')
})

test('conta apagada ou de outra pessoa: volta à primeira', () => {
  rememberAccount('expense', 'x')
  assert.equal(defaultAccountId(accounts, 'expense'), 'a')
})

test('a conta que o movimento já tinha ganha à última usada', () => {
  rememberAccount('income', 'c')
  assert.equal(defaultAccountId(accounts, 'income', 'b'), 'b')
  assert.equal(defaultAccountId(accounts, 'income', 'x'), 'c')
})

test('sem localStorage não rebenta', () => {
  globalThis.localStorage = {
    getItem() {
      throw new Error('bloqueado')
    },
    setItem() {
      throw new Error('bloqueado')
    },
  }
  rememberAccount('expense', 'b')
  assert.equal(defaultAccountId(accounts, 'expense'), 'a')
})
