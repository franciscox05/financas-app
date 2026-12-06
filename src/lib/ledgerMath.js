import { t } from '../i18n/index.js'
import { forgivenessByDebtDate } from './forgiveness.js'
// Valores em cêntimos para evitar erros de vírgula flutuante (0.1 + 0.2 = 0.3).
// Saldo positivo = o amigo deve-me; negativo = eu devo-lhe.
const cents = (value) => Math.round(Number(value) * 100)

// Sinal de cada tipo de movimento no saldo.
const SIGNS = {
  paid_for_them: 1, // paguei por ele
  paid_for_me: -1, // ele pagou por mim
  repaid_to_me: -1, // ele devolveu-me
  repaid_to_them: 1, // devolvi-lhe
}

// Neutros em género: o amigo tanto pode ser "ele" como "ela".
const LABELS = {
  paid_for_them: 'kind.paidForThem',
  paid_for_me: 'kind.paidForMe',
  repaid_to_me: 'kind.repaidToMe',
  repaid_to_them: 'kind.repaidToThem',
}

export const KINDS = Object.freeze(Object.keys(SIGNS))

export function signedCents(kind, amount) {
  if (!Object.hasOwn(SIGNS, kind)) throw new Error(`Tipo de movimento desconhecido: ${kind}`)
  return SIGNS[kind] * cents(amount)
}

// Conta para o saldo: confirmado (movimentos sem estado, antigos/locais, contam como
// confirmados) — ou ainda pendente/contestado/com anulação pedida mas do ponto de
// vista de quem agiu. Quem cria um movimento partilhado já o vê contar do seu lado,
// mesmo que o amigo recuse ("declined" é só um aviso, nunca reverte sozinho); quem
// pede a anulação deixa de o ver contar do seu lado já (sem apagar nada a sério: se
// o amigo recusar o pedido, volta a "confirmed" e reaparece sozinho); só o saldo da
// OUTRA pessoa é que espera pela resposta dela, em ambos os casos.
export function entryCounts(entry) {
  const status = entry.status ?? 'confirmed'
  if (status === 'confirmed') return true
  if (status === 'cancel_requested') return entry.cancel_requested_by !== entry.user_id
  if (status === 'pending' || status === 'declined') return entry.created_by === entry.user_id
  return false
}

export function balanceOf(entries) {
  return entries.filter(entryCounts).reduce((sum, e) => sum + signedCents(e.kind, e.amount), 0) / 100
}

// Saldo de conta-corrente até uma data (inclusive), para o gráfico de
// património no modo Global: um crédito só conta a partir do dia em que o
// dinheiro mudou de mãos (`occurred_on`), não desde sempre. Mesmas regras de
// `balanceOf` quanto ao que conta.
export function balanceOfAt(entries, asOfDate) {
  return balanceOf(entries.filter((e) => e.occurred_on <= asOfDate))
}

// Separa o saldo total em quanto há a receber e quanto há a pagar, por amigo —
// 50€ a receber de um e 30€ a pagar a outro não são "20€", são duas posições
// diferentes e o cartão do Património mostra as duas.
export function receivablesAndPayables(entriesByFriend) {
  let receivable = 0
  let payable = 0
  for (const entries of entriesByFriend) {
    const balance = balanceOf(entries)
    if (balance > 0) receivable += balance
    else if (balance < 0) payable += -balance
  }
  return { receivable, payable, net: receivable - payable }
}

// Igual a `receivablesAndPayables`, mas a partir dos saldos já calculados por
// amigo (a lista de Amigos recebe-os da vista `friend_balances`, sem os
// movimentos). Soma em cêntimos para não acumular erros de vírgula flutuante.
export function positionsFromBalances(balances) {
  let receivable = 0
  let payable = 0
  for (const balance of balances) {
    const c = cents(balance ?? 0)
    if (c > 0) receivable += c
    else if (c < 0) payable -= c
  }
  return { receivable: receivable / 100, payable: payable / 100, net: (receivable - payable) / 100 }
}

export function describeBalance(balance) {
  const c = cents(balance)
  if (c > 0) return { state: 'owes_me', amount: c / 100 }
  if (c < 0) return { state: 'i_owe', amount: -c / 100 }
  return { state: 'even', amount: 0 }
}

// Movimento que zera o saldo; null se já estiverem quites.
export function suggestedRepayment(balance) {
  const { state, amount } = describeBalance(balance)
  if (state === 'owes_me') return { kind: 'repaid_to_me', amount }
  if (state === 'i_owe') return { kind: 'repaid_to_them', amount }
  return null
}

// Movimento que perdoa a diferença depois de uma devolução por um valor diferente
// do que faltava (ex.: pagou 12€ de um bilhete quando só faltavam 9,99€, mas
// combinaram ficar quites na mesma) — zera o saldo que ficou depois dessa
// devolução, sem mexer no valor real já registado. null se não sobra diferença.
export function forgivenessEntry(kind, balanceBefore, amount) {
  const balanceAfter = balanceBefore + signedCents(kind, amount) / 100
  return suggestedRepayment(balanceAfter)
}

// O que ainda está por pagar, movimento a movimento: as devoluções pagam
// primeiro as coisas mais antigas. Devolve { owesMe, iOwe }, cada um uma lista
// de { entry, left } (left em euros, o que falta desse movimento), da mais
// antiga para a mais recente. Serve para a folha "Devolveu" mostrar o que um
// pagamento cobre ("Pia do cão 6,20 €…") em vez de só um número.
export function openItems(entries) {
  const counting = entries
    .filter(entryCounts)
    .slice()
    .sort((a, b) =>
      a.occurred_on !== b.occurred_on
        ? (a.occurred_on < b.occurred_on ? -1 : 1)
        : (a.created_at ?? '') < (b.created_at ?? '') ? -1 : (a.created_at ?? '') > (b.created_at ?? '') ? 1 : 0,
    )
  const queues = { 1: [], [-1]: [] }
  for (const e of counting) {
    const s = signedCents(e.kind, e.amount)
    if (s === 0) continue
    const sign = s > 0 ? 1 : -1
    let rest = Math.abs(s)
    const other = queues[-sign]
    while (rest > 0 && other.length > 0) {
      const used = Math.min(rest, other[0].left)
      other[0].left -= used
      rest -= used
      if (other[0].left === 0) other.shift()
    }
    if (rest > 0) queues[sign].push({ entry: e, left: rest })
  }
  const out = (q) => q.map((i) => ({ entry: i.entry, left: i.left / 100 }))
  return { owesMe: out(queues[1]), iOwe: out(queues[-1]) }
}

// Estado de pagamento de cada dívida (movimento "paguei por ele" ou "ele pagou
// por mim"), pela mesma regra de `openItems`: as devoluções pagam primeiro as
// mais antigas. Devolve Map(id do movimento -> { total, left, paid, settled })
// em euros. `settled` = já não falta nada. Só para mostrar "Ana deve 6,20 €" ou
// "pago" ao lado do registo; não mexe em nenhum saldo.
export function entryStates(entries) {
  const { owesMe, iOwe } = openItems(entries)
  const leftById = new Map([...owesMe, ...iOwe].map((i) => [i.entry.id, cents(i.left)]))
  // Parte de cada dívida que foi perdoada (e não paga): "Perdoada" em vez de "Pago".
  const forgivenById = new Map()
  for (const f of forgivenessByDebtDate(entries.filter(entryCounts))) {
    if (f.debtId) forgivenById.set(f.debtId, (forgivenById.get(f.debtId) ?? 0) + cents(f.amount))
  }
  const out = new Map()
  for (const e of entries.filter(entryCounts)) {
    if (e.kind !== 'paid_for_them' && e.kind !== 'paid_for_me') continue
    const total = cents(e.amount)
    const left = Math.min(total, leftById.get(e.id) ?? 0)
    const forgiven = Math.min(total - left, forgivenById.get(e.id) ?? 0)
    out.set(e.id, { total: total / 100, left: left / 100, paid: (total - left - forgiven) / 100, forgiven: forgiven / 100, settled: left === 0 })
  }
  return out
}

// Que dívidas cobriu cada pagamento (devolução), pela mesma regra de `openItems`
// (os mais antigos primeiro). Devolve Map(id do pagamento -> [{ note, amount,
// occurredOn }]) em euros, uma linha por dívida coberta (total ou em parte).
// Serve para a linha do Registo dizer "Paga: Gelado da Ana".
export function paymentCoverage(entries) {
  const counting = entries
    .filter(entryCounts)
    .slice()
    .sort((a, b) =>
      a.occurred_on !== b.occurred_on
        ? (a.occurred_on < b.occurred_on ? -1 : 1)
        : (a.created_at ?? '') < (b.created_at ?? '') ? -1 : (a.created_at ?? '') > (b.created_at ?? '') ? 1 : 0,
    )
  const queues = { 1: [], [-1]: [] }
  const out = new Map()
  for (const e of counting) {
    const s = signedCents(e.kind, e.amount)
    if (s === 0) continue
    const sign = s > 0 ? 1 : -1
    let rest = Math.abs(s)
    const other = queues[-sign]
    const isPayment = e.kind === 'repaid_to_me' || e.kind === 'repaid_to_them'
    while (rest > 0 && other.length > 0) {
      const used = Math.min(rest, other[0].left)
      const debt = other[0].entry
      if (isPayment && (debt.kind === 'paid_for_them' || debt.kind === 'paid_for_me')) {
        const list = out.get(e.id) ?? []
        list.push({ note: debt.note ?? null, amount: used / 100, occurredOn: debt.occurred_on })
        out.set(e.id, list)
      }
      other[0].left -= used
      rest -= used
      if (other[0].left === 0) other.shift()
    }
    if (rest > 0) queues[sign].push({ entry: e, left: rest })
  }
  return out
}

// Que movimentos um pagamento de `amount` cobre (dos mais antigos), e quanto
// sobra. items vem de openItems. Cada linha: { entry, paid, left } em euros.
export function coveredBy(items, amount) {
  let rest = cents(amount)
  const lines = []
  for (const item of items) {
    if (rest <= 0) break
    const left = cents(item.left)
    const paid = Math.min(rest, left)
    lines.push({ entry: item.entry, paid: paid / 100, left: left / 100 })
    rest -= paid
  }
  return { lines, extra: Math.max(0, rest) / 100 }
}

export function entryLabel(kind) {
  return LABELS[kind] ? t(LABELS[kind]) : undefined
}

// Totais históricos (desde sempre), por direção — ao contrário do saldo, uma devolução
// não reduz o que já foi emprestado: só diz quanto falta. Útil para "quanto já lhe
// emprestei no total", independente de já estar tudo pago ou não.
export function lifetimeTotals(entries) {
  const counting = entries.filter(entryCounts)
  const sumKind = (kind) =>
    counting.filter((e) => e.kind === kind).reduce((total, e) => total + cents(e.amount), 0) / 100
  return {
    lent: sumKind('paid_for_them'),
    borrowed: sumKind('paid_for_me'),
    repaidToMe: sumKind('repaid_to_me'),
    repaidToThem: sumKind('repaid_to_them'),
  }
}
