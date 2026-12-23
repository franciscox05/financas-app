import { supabase } from './supabase'
import { notifyPendingChanged } from './pendingEvents'
import { planPartsSave, toCents } from './parts'

// Grava as partes de um registo (ver lib/parts.js) numa só chamada à função
// `save_transaction_parts` (migração 20261222110000): criar, atualizar e tirar
// partes acontece numa transação só, e a base de dados confirma no fim que as
// partes somam o total. Se algo falhar, nada fica gravado.
// `groupId`: o do registo dividido que se está a mudar; num registo novo, o id que lhe fica (lib/saveOnce.js);
// null ao dividir um registo que ainda era um só.
// `base` tem o que é comum a todas: tipo, conta, data e hora. `existing` são
// as transações atuais do grupo (num registo novo, vazio).
export async function savePartsGroup({ base, groupId, groupTitle, parts, existing, lendingCategoryId, friends, totalCents }) {
  const plan = planPartsSave(parts, existing, { lendingCategoryId })
  const changed = new Set(plan.updates.map((u) => u.id))
  const deleted = new Set(plan.deletes)
  const keep = parts.filter((p) => p.id && !changed.has(p.id) && !deleted.has(p.id)).map((p) => p.id)
  const total = (totalCents ?? parts.reduce((s, p) => s + (p.locked ? toCents(p.amount) : toCents(p.amount || 0) + (p.lockedCents || 0)), 0)) / 100

  const { error } = await supabase.rpc('save_transaction_parts', {
    p_group_id: groupId ?? null,
    p_type: base.type,
    p_account_id: base.accountId,
    p_occurred_on: base.occurredOn,
    p_occurred_time: base.occurredTime || null,
    p_total: total,
    p_updates: plan.updates,
    p_inserts: plan.inserts.map((i) => ({ amount: i.amount, category_id: i.categoryId, note: i.note, friend_id: i.friendId })),
    p_keep: keep,
    p_deletes: plan.deletes,
    p_group_title: groupTitle?.trim() || null,
  })
  if (error) throw error

  // Partes para amigos ligados ficam pendentes do lado deles: atualiza o aviso.
  if (plan.inserts.some((i) => i.friendId && friends.find((f) => f.id === i.friendId)?.status === 'connected')) {
    notifyPendingChanged()
  }
}
