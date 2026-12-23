import { otherCategoryId } from './categoryDefaults.js'

// O que acontece ao registo na conta quando um movimento com um amigo deixa de valer (cancelado,
// anulado, substituído ou apagado). É a mesma regra do servidor (`_release_entry_transaction`,
// migração 20261222000000): aqui só serve para dizer a verdade antes de confirmar.

const LIVE_STATUSES = ['pending', 'confirmed', 'declined', 'cancel_requested']

const cents = (value) => Math.round(Number(value) * 100)

// Soma do que outras pessoas devem nesta mesma compra. `linked` são os outros movimentos ligados à
// mesma transação.
export function othersShare(linked) {
  const total = (linked ?? [])
    .filter((e) => e.kind === 'paid_for_them' && LIVE_STATUSES.includes(e.status ?? 'confirmed'))
    .reduce((sum, e) => sum + cents(e.amount), 0)
  return total / 100
}

// `purchase` é a transação ligada: { amount, group_id, others } (null se não houver).
//  - 'none':   não há nada nas contas;
//  - 'delete': devolução ou empréstimo recebido: o registo na conta sai com o movimento;
//  - 'share':  é só a parte de uma pessoa numa compra: a compra fica e a parte passa a gasto teu;
//  - 'whole':  é a compra (ou o empréstimo) inteira: sai, a não ser que a queiras manter como tua.
export function releaseEffect(entry, purchase) {
  if (!entry?.transaction_id || !purchase) return 'none'
  if (entry.kind !== 'paid_for_them') return 'delete'
  const isPart = Boolean(purchase.group_id) || Number(purchase.others) > 0 || cents(purchase.amount) !== cents(entry.amount)
  return isPart ? 'share' : 'whole'
}

// Até quanto pode ir a parte desta pessoa: o valor da compra menos o que já é dos outros.
export function maxShare(purchase) {
  return Math.max(0, cents(purchase.amount) - cents(purchase.others ?? 0)) / 100
}

// Categoria com que a parte fica ao passar a gasto teu: a que o registo já tem, se for um gasto
// normal (a base de dados não lhe mexe); senão a da maior outra parte do mesmo registo; senão
// "Outros Gastos". '' só se não houver nenhuma categoria de gastos.
export function keepCategoryId(purchase, categories) {
  const own = new Set((categories ?? []).filter((c) => c.type === 'expense' && !c.is_lending).map((c) => c.id))
  if (own.has(purchase?.category_id)) return purchase.category_id
  const best = (purchase?.parts ?? [])
    .filter((p) => p.id !== purchase.id && own.has(p.category_id))
    .sort((a, b) => cents(b.amount) - cents(a.amount))[0]
  return best?.category_id ?? otherCategoryId(categories, 'expense')
}
