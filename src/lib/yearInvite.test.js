import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { MIN_RECORDS, hasYear, markYearSeen, yearReady, yearToInvite } from './yearInvite.js'

const november = new Date(2026, 10, 30)
const december = new Date(2026, 11, 1)
const january = new Date(2027, 0, 31)
const february = new Date(2027, 1, 1)

beforeEach(() => {
  const saved = new Map()
  globalThis.localStorage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) }
})
afterEach(() => {
  delete globalThis.localStorage
})

test('o ano atual abre em dezembro; os anteriores estão sempre abertos', () => {
  assert.equal(yearReady(2026, november), false)
  assert.equal(yearReady(2026, december), true)
  assert.equal(yearReady(2027, december), false)
  assert.equal(yearReady(2025, november), true)
  assert.equal(yearReady(2026, january), true)
})

test('o convite aparece em dezembro com o ano a decorrer e em janeiro com o que acabou', () => {
  assert.equal(yearToInvite(november), null)
  assert.equal(yearToInvite(december), 2026)
  assert.equal(yearToInvite(january), 2026)
  assert.equal(yearToInvite(february), null)
})

test('visto em dezembro, o convite só volta em janeiro, e uma vez', () => {
  markYearSeen(2026, december)
  assert.equal(yearToInvite(new Date(2026, 11, 31)), null)
  assert.equal(yearToInvite(january), 2026)
  markYearSeen(2026, january)
  assert.equal(yearToInvite(january), null)
})

test('sem armazenamento no aparelho não há convite nem erro', () => {
  delete globalThis.localStorage
  assert.equal(yearToInvite(december), null)
  assert.doesNotThrow(() => markYearSeen(2026, december))
})

test('só se propõe um ano com registos que cheguem', () => {
  const rows = (n, year) => Array.from({ length: n }, () => ({ occurred_on: `${year}-05-02` }))
  assert.equal(hasYear(rows(MIN_RECORDS, 2026), 2026), true)
  assert.equal(hasYear([...rows(MIN_RECORDS - 1, 2026), ...rows(40, 2025)], 2026), false)
  assert.equal(hasYear([], 2026), false)
})
