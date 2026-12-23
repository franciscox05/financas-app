import { t } from '../i18n/index.js'
import { replayLedger } from './ledgerReplay.js'
// Dívida perdoada nos totais do mês. Perdoar o que te devem (kind
// "repaid_to_me") é dinheiro que saiu e não volta: conta como gasto teu, no dia
// em que a dívida foi registada (não no dia do perdão). Seres perdoado (kind
// "repaid_to_them") não conta nada: nunca saiu dinheiro teu (o gasto de uma dívida
// "ele pagou por mim" só conta quando lhe pagas, ver owedExpenses.js). O
// movimento não mexe em nenhuma conta, por isso aqui vira uma "transação de
// mentira" só para entrar nas somas e nas categorias do Balanço e do Registo.
// `entries` = o que devolve `forgivenessByDebtDate` (ver forgivenessIn em ledgerViews.js).
export function forgivenessAsTransactions(entries) {
  return (entries ?? []).filter((e) => e.kind === 'repaid_to_me').map((e) => ({
    id: `forgive-${e.id}`,
    synthetic: true,
    is_forgiveness: true,
    type: 'expense',
    amount: Number(e.amount),
    occurred_on: e.occurred_on,
    category_id: null,
    friend_id: e.friend_id,
    note: e.note ?? null,
    categories: { name: t('forgive.category') },
  }))
}

// Para cada perdão, que dívidas ele cobriu: pela mesma regra do resto da app
// (`replayLedger`), o que se paga (ou perdoa) cobre as dívidas mais antigas.
// Devolve uma linha por dívida coberta, com a DATA DA DÍVIDA, para o gasto (ou
// ganho) cair no dia em que a dívida foi registada. `entries` são os movimentos
// de UM amigo que contam para o saldo. O que não encontrar dívida para cobrir
// fica na data do próprio perdão.
export function forgivenessByDebtDate(entries) {
  const out = []
  replayLedger(entries, {
    onConsume: (e, item, used) => {
      if (!e.is_forgiveness) return
      // Só dívidas verdadeiras têm data própria; um adiantamento sobrado usa a do perdão.
      const isDebt = item.entry.kind === 'paid_for_them' || item.entry.kind === 'paid_for_me'
      out.push({ id: `${e.id}:${item.entry.id}`, debtId: isDebt ? item.entry.id : null, friend_id: e.friend_id, kind: e.kind, amount: used / 100, note: e.note, occurred_on: isDebt ? item.entry.occurred_on : e.occurred_on })
    },
    onRest: (e, rest) => {
      if (e.is_forgiveness) out.push({ id: `${e.id}:rest`, friend_id: e.friend_id, kind: e.kind, amount: rest / 100, note: e.note, occurred_on: e.occurred_on })
    },
  })
  return out
}
