import { t } from '../i18n/index.js'
import { forgivenessByDebtDate } from './forgiveness.js'
import { entryCounts, entryStates, paymentCoverage } from './ledgerMath.js'
import { owedPaymentSlices } from './owedExpenses.js'

// Tudo o que o Registo e o Balanço precisam de saber dos movimentos de amigos sai de UMA leitura
// (friendsDb listAllEntries) e é calculado aqui, sem mais pedidos ao servidor.

function byFriend(entries) {
  const groups = new Map()
  for (const e of entries) {
    if (!groups.has(e.friend_id)) groups.set(e.friend_id, [])
    groups.get(e.friend_id).push(e)
  }
  return groups
}

const counting = (entries) => (entries ?? []).filter(entryCounts)
const round = (v) => Math.round(v * 100) / 100

// Dívidas perdoadas cujo registo cai em [from, to) (datas ISO): ver forgiveness.js.
export function forgivenessIn(entries, { from, to }) {
  return [...byFriend(counting(entries)).values()]
    .flatMap(forgivenessByDebtDate)
    .filter((e) => e.occurred_on >= from && e.occurred_on < to)
}

// O que pagaste a amigos por dívidas "ele pagou por mim", com o pagamento em [from, to): ver
// owedExpenses.js.
export function owedPaymentsIn(entries, { from, to }) {
  return [...byFriend(counting(entries)).values()]
    .flatMap(owedPaymentSlices)
    .filter((s) => s.paidOn >= from && s.paidOn < to)
}

// Parte dos amigos nas despesas divididas: Map(id da transação -> euros).
export function friendShares(entries) {
  const shares = new Map()
  for (const e of counting(entries)) {
    if (e.kind !== 'paid_for_them' || !e.transaction_id) continue
    shares.set(e.transaction_id, round((shares.get(e.transaction_id) ?? 0) + Number(e.amount)))
  }
  return shares
}

// Tipo do movimento a que cada transação está ligada: Map(id da transação -> kind).
export function lendingKinds(entries) {
  return new Map(counting(entries).filter((e) => e.transaction_id).map((e) => [e.transaction_id, e.kind]))
}

// Movimento de um amigo ligado a cada transação, conte ou não para o saldo (o "por confirmar" e o
// "contestado" também se mostram). `names` = Map(id do amigo -> nome).
export function linkedByTransaction(entries, names) {
  return new Map(
    (entries ?? [])
      .filter((e) => e.transaction_id)
      .map((e) => [e.transaction_id, { ...e, friendName: names.get(e.friend_id) ?? t('fl.aFriend') }]),
  )
}

// Estado de cada dívida ligada a uma transação: quanto falta ("Ana deve 6,20 €") ou, num pagamento,
// que dívidas cobriu. Usa o histórico inteiro de cada pessoa, porque um pagamento cobre as dívidas
// mais antigas primeiro. Map(id da transação -> [{ friendId, friendName, kind, amount, left, … }]).
export function debtsByTransaction(entries, names) {
  const out = new Map()
  for (const [friendId, list] of byFriend(counting(entries))) {
    const linked = list.filter((e) => e.transaction_id)
    if (linked.length === 0) continue
    const states = entryStates(list)
    const coverage = paymentCoverage(list)
    const friendName = names.get(friendId) ?? t('fl.aFriend')
    for (const e of linked) {
      const base = { friendId, entryId: e.id, friendName, kind: e.kind }
      let debt
      if (e.kind === 'repaid_to_me' || e.kind === 'repaid_to_them') {
        // Nada coberto = só perdoou ou ficou a mais: não há nada a dizer.
        const covers = coverage.get(e.id) ?? []
        if (covers.length > 0) debt = { ...base, amount: Number(e.amount), covers }
      } else {
        const s = states.get(e.id)
        if (s) debt = { ...base, amount: s.total, left: s.left, settled: s.settled, forgiven: s.forgiven }
      }
      if (!debt) continue
      if (!out.has(e.transaction_id)) out.set(e.transaction_id, [])
      out.get(e.transaction_id).push(debt)
    }
  }
  return out
}
