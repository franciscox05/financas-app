// A regra única de "que dívida cada pagamento cobre", usada por tudo o que mostra
// o estado de uma dívida (quanto falta, o que um pagamento cobre, a data de um
// perdão). Percorre os movimentos de UMA pessoa por ordem de data; cada pagamento
// (ou perdão) cobre dívidas do lado contrário:
//  1. primeiro a que foi escolhida (`target_entry_id`), se ainda estiver em aberto;
//  2. depois as mais antigas, por ordem.
// O que sobra (pagou a mais) fica como crédito do outro lado. Em cêntimos.
// `entries` já só com os movimentos que contam para o saldo.
const SIGN = { paid_for_them: 1, repaid_to_them: 1, paid_for_me: -1, repaid_to_me: -1 }
const PAYMENT_KINDS = new Set(['repaid_to_me', 'repaid_to_them'])
const cents = (v) => Math.round(Number(v) * 100)

const byDate = (a, b) =>
  a.occurred_on !== b.occurred_on
    ? (a.occurred_on < b.occurred_on ? -1 : 1)
    : (a.created_at ?? '') < (b.created_at ?? '') ? -1 : (a.created_at ?? '') > (b.created_at ?? '') ? 1 : 0

// `onConsume(entry, item, usedCents)`: `entry` cobriu `usedCents` da dívida `item.entry`.
// `onRest(entry, restCents)`: sobrou isto, sem dívida para cobrir.
// Devolve as filas finais { 1: [...], -1: [...] } de { entry, left } (o que ainda está em aberto).
export function replayLedger(entries, { onConsume, onRest } = {}) {
  const queues = { 1: [], [-1]: [] }
  for (const e of [...entries].sort(byDate)) {
    const sign = SIGN[e.kind]
    let rest = cents(e.amount)
    if (!sign || !(rest > 0)) continue
    const other = queues[-sign]
    const take = (index) => {
      const used = Math.min(rest, other[index].left)
      onConsume?.(e, other[index], used)
      other[index].left -= used
      rest -= used
      if (other[index].left === 0) other.splice(index, 1)
    }
    if (e.target_entry_id && PAYMENT_KINDS.has(e.kind)) {
      const i = other.findIndex((x) => x.entry.id === e.target_entry_id)
      if (i >= 0) take(i)
    }
    while (rest > 0 && other.length > 0) take(0)
    if (rest > 0) {
      onRest?.(e, rest)
      queues[sign].push({ entry: e, left: rest })
    }
  }
  return queues
}
