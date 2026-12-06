import { t } from '../i18n/index.js'
// Dívida perdoada nos totais do mês. Perdoar o que te devem (kind
// "repaid_to_me") é dinheiro que saiu e não volta: conta como gasto teu, no dia
// em que a dívida foi registada (não no dia do perdão). Seres perdoado (kind
// "repaid_to_them") conta como ganho, também na data da dívida. O
// movimento não mexe em nenhuma conta, por isso aqui vira uma "transação de
// mentira" só para entrar nas somas e nas categorias do Balanço e do Registo.
// `entries` = o que devolve `forgivenessByDebtDate` (friendsDb listForgivenessInRange).
export function forgivenessAsTransactions(entries) {
  return (entries ?? []).map((e) => ({
    id: `forgive-${e.id}`,
    synthetic: true,
    is_forgiveness: true,
    type: e.kind === 'repaid_to_me' ? 'expense' : 'income',
    amount: Number(e.amount),
    occurred_on: e.occurred_on,
    category_id: null,
    note: e.note ?? null,
    categories: { name: t('forgive.category') },
  }))
}

const SIGN = { paid_for_them: 1, repaid_to_them: 1, paid_for_me: -1, repaid_to_me: -1 }
const cents = (v) => Math.round(Number(v) * 100)
const byDate = (a, b) =>
  a.occurred_on !== b.occurred_on
    ? (a.occurred_on < b.occurred_on ? -1 : 1)
    : (a.created_at ?? '') < (b.created_at ?? '') ? -1 : (a.created_at ?? '') > (b.created_at ?? '') ? 1 : 0

// Para cada perdão, que dívidas ele cobriu: pela mesma regra do resto da app,
// o que se paga (ou perdoa) cobre primeiro as dívidas mais antigas. Devolve
// uma linha por dívida coberta, com a DATA DA DÍVIDA, para o gasto (ou ganho)
// cair no dia em que a dívida foi registada. `entries` são os movimentos de UM
// amigo que contam para o saldo. O que não encontrar dívida para cobrir fica
// na data do próprio perdão.
export function forgivenessByDebtDate(entries) {
  const queues = { 1: [], [-1]: [] }
  const out = []
  for (const e of [...entries].sort(byDate)) {
    const sign = SIGN[e.kind]
    let rest = cents(e.amount)
    if (!sign || rest <= 0) continue
    const other = queues[-sign]
    while (rest > 0 && other.length > 0) {
      const used = Math.min(rest, other[0].left)
      if (e.is_forgiveness) {
        // Só dívidas verdadeiras têm data própria; um adiantamento sobrado usa a do perdão.
        const isDebt = other[0].entry.kind === 'paid_for_them' || other[0].entry.kind === 'paid_for_me'
        out.push({ id: `${e.id}:${other[0].entry.id}`, debtId: isDebt ? other[0].entry.id : null, kind: e.kind, amount: used / 100, note: e.note, occurred_on: isDebt ? other[0].entry.occurred_on : e.occurred_on })
      }
      other[0].left -= used
      rest -= used
      if (other[0].left === 0) other.shift()
    }
    if (rest > 0) {
      if (e.is_forgiveness) out.push({ id: `${e.id}:rest`, kind: e.kind, amount: rest / 100, note: e.note, occurred_on: e.occurred_on })
      queues[sign].push({ entry: e, left: rest })
    }
  }
  return out
}
