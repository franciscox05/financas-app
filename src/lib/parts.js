// "Dividir em partes": um registo (o que saiu ou entrou na conta de uma vez)
// passa a ser várias transações verdadeiras com o mesmo `group_id`, cada uma
// com o seu valor, categoria e descrição. Assim os totais, orçamentos, saldos
// e categorias continuam a funcionar sem mudar nada nas contas: só o Registo
// e o detalhe sabem que as partes andam juntas.
//
// Uma parte pode ser "de uma pessoa" (só em gastos): fica na categoria de
// empréstimos e com um movimento "paguei por ele" na ficha do amigo, tal como
// um "Paguei por alguém" normal.
//
// Este ficheiro só tem contas e validação (sem Supabase), para se testar.

export function toCents(value) {
  const n = Number(value)
  return Number.isFinite(n) ? Math.round(n * 100) : NaN
}

export function fromCents(cents) {
  return cents / 100
}

// Parte nova, vazia. `key` só serve para o React (as partes novas não têm id).
let nextKey = 1
export function emptyPart(patch = {}) {
  return { key: `new-${nextKey++}`, id: null, amount: '', note: '', categoryId: '', friendId: '', lockedCents: 0, locked: false, ...patch }
}

// Valor que conta para o total: o que se escreveu mais o que já está preso a
// amigos dentro dessa transação (divisão antiga feita no registo rápido).
function partCents(part) {
  if (part.locked) return toCents(part.amount)
  const typed = part.amount === '' ? 0 : toCents(part.amount)
  return (Number.isNaN(typed) ? 0 : typed) + (part.lockedCents || 0)
}

export function partsTotalCents(parts) {
  return parts.reduce((sum, p) => sum + partCents(p), 0)
}

// Quanto falta distribuir (negativo = passou do total).
export function remainingCents(totalCents, parts) {
  return totalCents - partsTotalCents(parts)
}

// Partes a partir das transações de um grupo (ou de uma só transação, ao
// dividir pela primeira vez). `links` são os movimentos de amigos ligados a
// essas transações (listLedgerLinksForTransactions); `lendingIds` as
// categorias de empréstimos.
export function partsFromTransactions(txs, links, lendingIds, friendNames = new Map()) {
  return txs.map((tx) => {
    const own = links.filter((l) => l.transaction_id === tx.id)
    const ownCents = own.reduce((s, l) => s + toCents(l.amount), 0)
    const isPersonPart = lendingIds.has(tx.category_id) && own.length > 0
    const base = {
      key: tx.id,
      id: tx.id,
      note: tx.note ?? '',
      categoryId: tx.category_id ?? '',
      friendId: isPersonPart ? own[0].friend_id : '',
      friendName: isPersonPart ? (friendNames.get(own[0].friend_id) ?? '') : '',
    }
    if (isPersonPart) {
      // Parte de uma pessoa já criada: muda-se na ficha do amigo, não aqui.
      return { ...base, amount: fromCents(toCents(tx.amount)).toFixed(2), lockedCents: 0, locked: true }
    }
    const lockedCents = Math.min(ownCents, toCents(tx.amount))
    return {
      ...base,
      amount: fromCents(toCents(tx.amount) - lockedCents).toFixed(2),
      lockedCents,
      lockedNames: own.map((l) => friendNames.get(l.friend_id)).filter(Boolean),
      locked: false,
    }
  })
}

// Devolve a chave de tradução do primeiro erro, ou null se dá para gravar.
// `allowSingle`: num grupo que já existe, ficar com uma só parte é "juntar de
// novo" (deixa de ser dividido); num registo novo, dividir pede pelo menos 2.
export function validateParts(totalCents, parts, { type, allowSingle = false, requireNote = false }) {
  if (!Number.isFinite(totalCents) || totalCents <= 0) return 'parts.err.total'
  if (parts.length < (allowSingle ? 1 : 2)) return 'parts.err.two'
  for (const p of parts) {
    if (p.locked) continue
    const c = toCents(p.amount)
    if (p.amount === '' || Number.isNaN(c) || c < 0 || c + (p.lockedCents || 0) <= 0) return 'parts.err.amount'
    if (requireNote && !p.note.trim()) return 'parts.err.note'
    if (p.friendId) {
      if (type !== 'expense') return 'parts.err.personIncome'
      if (p.id && p.lockedCents > 0) return 'parts.err.lockedSwitch'
    } else if (!p.categoryId) {
      return 'parts.err.category'
    }
  }
  const ids = parts.filter((p) => p.friendId && !p.locked).map((p) => p.friendId)
  if (new Set(ids).size !== ids.length) return 'parts.err.repeatFriend'
  if (remainingCents(totalCents, parts) !== 0) return 'parts.err.sum'
  return null
}

// O que gravar: transações a atualizar, a criar e a apagar. `existing` são as
// transações atuais do grupo (vazio num registo novo). As partes presas
// (pessoa) não se tocam.
export function planPartsSave(parts, existing, { lendingCategoryId }) {
  const byId = new Map(existing.map((tx) => [tx.id, tx]))
  // Uma parte que já existia e passou a "de uma pessoa" não pode só mudar de
  // categoria (ficava em Empréstimos sem ninguém na ficha): troca-se pela parte
  // nova da pessoa, que cria o movimento.
  const switched = (p) => Boolean(p.id && p.friendId && !p.locked)
  const keep = new Set(parts.filter((p) => p.id && !switched(p)).map((p) => p.id))
  const updates = []
  const inserts = []
  for (const p of parts) {
    if (p.locked) continue
    const amount = fromCents(partCents(p))
    const categoryId = p.friendId ? lendingCategoryId : p.categoryId
    const note = p.note.trim() || null
    if (p.id && !switched(p)) {
      const tx = byId.get(p.id)
      if (!tx || toCents(tx.amount) !== toCents(amount) || tx.category_id !== categoryId || (tx.note ?? null) !== note) {
        updates.push({ id: p.id, amount, category_id: categoryId, note })
      }
    } else {
      inserts.push({ amount, categoryId, note, friendId: p.friendId || null })
    }
  }
  const deletes = existing.filter((tx) => !keep.has(tx.id)).map((tx) => tx.id)
  return { updates, inserts, deletes }
}

const byCreated = (a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1)

// Linhas do Registo com cada grupo de partes recolhido numa só linha (na
// posição da primeira parte da página). Linhas sem grupo ficam como estão.
// `groups`: {group_id: [transações]} completas; se faltar, usa as da página.
export function collapseGroups(rows, groups = new Map()) {
  const out = []
  const seen = new Set()
  for (const r of rows) {
    if (r.source !== 'transaction' || !r.group_id) {
      out.push(r)
      continue
    }
    if (seen.has(r.group_id)) continue
    const onPage = rows.filter((x) => x.source === 'transaction' && x.group_id === r.group_id)
    const full = groups.get(r.group_id)
    const parts = [...(full && full.length >= onPage.length ? full : onPage)].sort(byCreated)
    if (parts.length < 2) {
      out.push(r)
      continue
    }
    seen.add(r.group_id)
    const rowById = new Map(onPage.map((x) => [x.id, x]))
    out.push({
      source: 'group',
      id: `group-${r.group_id}`,
      group_id: r.group_id,
      type: r.type,
      occurred_on: r.occurred_on,
      occurred_time: r.occurred_time,
      account_id: r.account_id,
      account_name: r.account_name,
      title: parts.find((p) => p.group_title)?.group_title ?? null,
      parts: parts.map((p) => rowById.get(p.id) ?? { ...p, source: 'transaction', account_name: r.account_name }),
    })
  }
  return out
}

// Texto curto do registo inteiro para a linha do Registo: "1 de 3 · 15,20 €".
export function groupSummary(groupTxs, id) {
  const sorted = [...groupTxs].sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1))
  const index = sorted.findIndex((tx) => tx.id === id)
  const totalCents = groupTxs.reduce((s, tx) => s + toCents(tx.amount), 0)
  return { index: index + 1, count: groupTxs.length, total: fromCents(totalCents) }
}
