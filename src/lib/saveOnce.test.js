import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSaveOnce } from './saveOnce.js'

const counter = () => {
  let n = 0
  return () => `id${++n}`
}
const lost = new TypeError('Failed to fetch')

test('o mesmo conteúdo repetido depois de uma falha leva o mesmo id', async () => {
  const saveOnce = createSaveOnce(counter())
  const ids = []
  const failing = async (id) => {
    ids.push(id)
    throw lost
  }
  await assert.rejects(saveOnce({ amount: 5 }, failing), lost)
  await assert.rejects(saveOnce({ amount: 5 }, failing), lost)
  await assert.rejects(saveOnce({ amount: 6 }, failing), lost)
  assert.deepEqual(ids, ['id1', 'id1', 'id2'])
})

test('depois de gravado, um registo igual é outro registo', async () => {
  const saveOnce = createSaveOnce(counter())
  const ids = []
  const ok = async (id) => ids.push(id)
  await saveOnce({ note: 'café' }, ok)
  await saveOnce({ note: 'café' }, ok)
  assert.deepEqual(ids, ['id1', 'id2'])
})

test('se já lá estava, conta como gravado; outros valores repetidos são erro', async () => {
  const saveOnce = createSaveOnce(counter())
  const failWith = (message) => async () => {
    throw Object.assign(new Error(message), { code: '23505' })
  }
  await saveOnce(1, failWith('duplicate key value violates unique constraint "transactions_pkey"'))
  await saveOnce(2, failWith('Isto já tinha ficado registado.'))
  await assert.rejects(saveOnce(3, failWith('duplicate key value violates unique constraint "categories_user_id_name_key"')))
})
