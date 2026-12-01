import test from 'node:test'
import assert from 'node:assert/strict'
import { wantsNotification } from '../../supabase/functions/_shared/notifyPrefs.js'

test('wantsNotification: sem preferências recebe tudo', () => {
  assert.equal(wantsNotification(null, 'daily'), true)
  assert.equal(wantsNotification({ goals: [] }, 'monthly'), true)
  assert.equal(wantsNotification({ notify: 'x' }, 'friends'), true)
})

test('wantsNotification: só desliga o tipo marcado como false', () => {
  const p = { notify: { daily: false, monthly: true } }
  assert.equal(wantsNotification(p, 'daily'), false)
  assert.equal(wantsNotification(p, 'monthly'), true)
  assert.equal(wantsNotification(p, 'friends'), true)
})
