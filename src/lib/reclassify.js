import { normalize } from './categorySuggest.js'

// Grupos da ferramenta "Corrigir categorias em massa": registos do mês com a mesma nota. Um grupo só
// se grava se lhe mexeres, e só no que mexeste: antes gravava tudo com a categoria e a conta do
// primeiro registo, o que juntava "Jantar" em Lazer e "Jantar" em Alimentação sem ninguém pedir.
//
// Ficam de fora as transferências (são outra tabela) e as categorias de empréstimos (ligadas à ficha
// de um amigo). Registos antigos sem nota ficam um a um: não têm nada em comum entre si.
export function buildNoteGroups(transactions, lendingIds = new Set()) {
  const groups = new Map()
  for (const tx of transactions) {
    if (tx.source === 'transfer' || lendingIds.has(tx.category_id)) continue
    const note = String(tx.note ?? '').trim()
    const key = `${tx.type}|${note ? normalize(note) : `#${tx.id}`}`
    if (!groups.has(key)) groups.set(key, { key, type: tx.type, note, items: [], categoryId: null, accountId: null })
    groups.get(key).items.push(tx)
  }
  return [...groups.values()]
    .map((g) => ({ ...g, total: g.items.reduce((s, tx) => s + Math.round(Number(tx.amount) * 100), 0) / 100 }))
    .sort((a, b) => b.items.length - a.items.length || b.total - a.total)
}

// Valor comum a todos os registos do grupo, ou '' se houver vários.
export function commonValue(items, field) {
  const first = items[0]?.[field] ?? ''
  return items.every((tx) => tx[field] === first) ? first : ''
}

// O que gravar: [{ ids, fields }] só com o que mudou mesmo. A conta é do registo inteiro: se um
// deles for parte de um registo dividido, as outras partes mudam com ele.
export function planReclassify(groups, transactions) {
  const plan = []
  for (const g of groups) {
    if (g.categoryId) {
      const ids = g.items.filter((tx) => tx.category_id !== g.categoryId).map((tx) => tx.id)
      if (ids.length > 0) plan.push({ ids, fields: { category_id: g.categoryId } })
    }
    if (g.accountId) {
      const splitIds = new Set(g.items.map((tx) => tx.group_id).filter(Boolean))
      const ids = transactions
        .filter((tx) => tx.source !== 'transfer' && (g.items.includes(tx) || splitIds.has(tx.group_id)))
        .filter((tx) => tx.account_id !== g.accountId)
        .map((tx) => tx.id)
      if (ids.length > 0) plan.push({ ids, fields: { account_id: g.accountId } })
    }
  }
  return plan
}
