import { createTransaction, deleteTransaction, updateTransaction } from './db'
import { createLinkedEntry, deleteLocalEntryById } from './friendsDb'
import { cancelPendingEntry, createSharedEntry } from './linkedDb'
import { notifyPendingChanged } from './pendingEvents'
import { planPartsSave } from './parts'
import { friendEntryMode } from './quickEntryFriend'

// Grava as partes de um registo (ver lib/parts.js). `base` tem o que é comum a
// todas: tipo, conta, data e hora. `existing` são as transações atuais do grupo
// (num registo novo, vazio). Primeiro cria as partes novas (e, se alguma
// falhar, desfaz o que criou), depois atualiza e apaga as antigas: assim uma
// falha a meio nunca deixa dinheiro a menos na conta.
export async function savePartsGroup({ base, groupId, parts, existing, lendingCategoryId, friends }) {
  const id = parts.length > 1 ? (groupId ?? crypto.randomUUID()) : null
  const plan = planPartsSave(parts, existing, { lendingCategoryId })

  const created = []
  const entries = []
  try {
    for (const ins of plan.inserts) {
      const tx = await createTransaction({
        amount: ins.amount,
        type: base.type,
        accountId: base.accountId,
        categoryId: ins.categoryId,
        occurredOn: base.occurredOn,
        occurredTime: base.occurredTime || undefined,
        note: ins.note,
        groupId: id,
      })
      created.push(tx)
      if (ins.friendId) {
        const friend = friends.find((f) => f.id === ins.friendId)
        const fields = {
          friendId: ins.friendId,
          kind: 'paid_for_them',
          amount: ins.amount,
          note: ins.note ?? '',
          occurredOn: base.occurredOn,
          transactionId: tx.id,
        }
        const shared = friendEntryMode('expense', friend?.status) === 'shared-expense'
        const row = shared ? await createSharedEntry(fields) : await createLinkedEntry(fields)
        entries.push({ shared, id: row?.id ?? row })
        if (shared) notifyPendingChanged()
      }
    }
  } catch (err) {
    for (const e of entries) {
      if (e.shared) await cancelPendingEntry(e.id).catch(() => {})
      else await deleteLocalEntryById(e.id).catch(() => {})
    }
    for (const tx of created) await deleteTransaction(tx.id).catch(() => {})
    throw err
  }

  // A transação que se dividiu (e as que ficam) passam a ter o group_id certo,
  // mesmo que valor, categoria e descrição não tenham mudado.
  const updates = new Map(plan.updates.map((u) => [u.id, u]))
  for (const p of parts) {
    if (!p.id) continue
    const tx = existing.find((x) => x.id === p.id)
    if ((tx?.group_id ?? null) !== id) updates.set(p.id, { ...(updates.get(p.id) ?? { id: p.id }), group_id: id })
  }
  for (const { id: txId, ...patch } of updates.values()) {
    await updateTransaction(txId, patch)
  }
  for (const txId of plan.deletes) await deleteTransaction(txId)

  return { groupId: id, created: created.length, updated: updates.size, deleted: plan.deletes.length }
}
