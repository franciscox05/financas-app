import { t } from '../i18n/index.js'
import { replayLedger } from './ledgerReplay.js'
// "Ele pagou por mim": o que um amigo pagou por ti é consumo teu, mas o gasto só conta
// no dia em que LHE PAGAS (como qualquer gasto, é quando o dinheiro sai de ti). Fica
// ligado à dívida original: leva a categoria e a descrição que lhe deste, e a data
// da dívida diz quando ficaste com ela. Se ele te perdoar a dívida, nunca saiu dinheiro
// teu e por isso não conta nada. Um pagamento parcial conta só o que pagou.
// O pagamento em si (categoria de empréstimos) não conta outra vez: só esta linha.

// Fatias de pagamento a dívidas "ele pagou por mim", de UM amigo. `entries` = só os
// movimentos dessa pessoa que contam para o saldo. Cada fatia: { id, amount, paidOn,
// debtOn, categoryId, note } (amount em euros; paidOn = dia do pagamento).
export function owedPaymentSlices(entries) {
  const out = []
  replayLedger(entries, {
    onConsume: (e, item, used) => {
      if (e.kind !== 'repaid_to_them' || e.is_forgiveness) return
      if (item.entry.kind !== 'paid_for_me') return
      out.push({
        id: `${e.id}:${item.entry.id}`,
        amount: used / 100,
        paidOn: e.occurred_on,
        debtOn: item.entry.occurred_on,
        categoryId: item.entry.category_id ?? null,
        note: item.entry.note ?? null,
      })
    },
  })
  return out
}

// Fatias -> "transações de mentira" (só para as somas e as categorias do Balanço e do Registo).
// `categories` = as tuas categorias; sem categoria (ou já apagada) conta em "Pago por amigos".
export function owedExpensesAsTransactions(slices, categories = []) {
  const names = new Map(categories.map((c) => [c.id, c.name]))
  return (slices ?? []).map((s) => {
    const known = s.categoryId && names.has(s.categoryId)
    return {
      id: `owed-${s.id}`,
      synthetic: true,
      is_owed_expense: true,
      type: 'expense',
      amount: s.amount,
      occurred_on: s.paidOn,
      debt_on: s.debtOn,
      category_id: known ? s.categoryId : null,
      note: s.note,
      categories: { name: known ? names.get(s.categoryId) : t('owed.category') },
    }
  })
}
