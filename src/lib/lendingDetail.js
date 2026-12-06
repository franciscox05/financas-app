// Detalhe do bloco "Empréstimos e devoluções" do Balanço: de onde vêm os
// valores "Emprestado" e "Recebido de volta", agrupados por pessoa.
//
// Usa exatamente as mesmas linhas que monthTotals (as transações do mês já
// passadas por applyFriendShares), para os totais do detalhe baterem sempre
// com os do bloco:
//  - Emprestado = transações de gasto em categoria de empréstimo + parte dos
//    amigos nas despesas divididas (`friend_share`);
//  - Recebido de volta = transações de ganho em categoria de empréstimo.
// `links` = movimentos de amigos ligados a essas transações (friendsDb
// listLedgerLinksForTransactions). Sem ligação, a linha fica em "sem pessoa".
const toCents = (v) => Math.round(Number(v) * 100)

export function lendingDetail(txs, links, categories) {
  const lending = new Set((categories ?? []).filter((c) => c.is_lending).map((c) => c.id))
  const byTx = new Map()
  for (const l of links ?? []) {
    if (!byTx.has(l.transaction_id)) byTx.set(l.transaction_id, [])
    byTx.get(l.transaction_id).push(l)
  }

  const groups = { out: new Map(), back: new Map(), paid: new Map(), borrowed: new Map() }
  function add(direction, friendId, tx, cents) {
    if (cents <= 0) return
    const map = groups[direction]
    const key = friendId ?? ''
    if (!map.has(key)) map.set(key, { friendId: friendId ?? null, total: 0, items: [] })
    const g = map.get(key)
    g.total += cents
    g.items.push({
      key: `${tx.id}:${key}`,
      transactionId: tx.id,
      note: tx.note ?? null,
      occurredOn: tx.occurred_on,
      occurredTime: tx.occurred_time ?? null,
      accountName: tx.accounts?.name ?? tx.account_name ?? null,
      amount: cents / 100,
    })
  }

  for (const tx of txs ?? []) {
    const txLinks = byTx.get(tx.id) ?? []
    if (lending.has(tx.category_id)) {
      // Pagar de volta a um amigo não é emprestar (ver monthTotals): vai à parte, em "paid".
      const direction =
        tx.type === 'income' ? (tx.lending_kind === 'paid_for_me' ? 'borrowed' : 'back') : tx.lending_kind === 'repaid_to_them' ? 'paid' : 'out'
      const total = toCents(tx.amount)
      if (txLinks.length === 1) {
        add(direction, txLinks[0].friend_id, tx, total)
      } else {
        let left = total
        for (const l of txLinks) {
          const part = Math.min(toCents(l.amount), left)
          add(direction, l.friend_id, tx, part)
          left -= part
        }
        add(direction, null, tx, left)
      }
    } else if (tx.friend_share) {
      let left = toCents(tx.friend_share)
      for (const l of txLinks.filter((x) => x.kind === 'paid_for_them')) {
        const part = Math.min(toCents(l.amount), left)
        add('out', l.friend_id, tx, part)
        left -= part
      }
      add('out', null, tx, left)
    }
  }

  const finish = (map) =>
    [...map.values()]
      .map((g) => ({
        ...g,
        total: g.total / 100,
        items: g.items.sort((a, b) => (a.occurredOn < b.occurredOn ? 1 : a.occurredOn > b.occurredOn ? -1 : 0)),
      }))
      .sort((a, b) => b.total - a.total)
  return { out: finish(groups.out), back: finish(groups.back), paid: finish(groups.paid), borrowed: finish(groups.borrowed) }
}
