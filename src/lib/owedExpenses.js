import { t } from '../i18n/index.js'
import { replayLedger } from './ledgerReplay.js'
// "Ele pagou por mim": o que um amigo pagou por ti é consumo teu, mas o gasto só conta
// no dia em que LHE PAGAS (como qualquer gasto, é quando o dinheiro sai de ti). Fica
// ligado à dívida original: leva a categoria e a descrição que lhe deste, e a data
// da dívida diz quando ficaste com ela. Se ele te perdoar a dívida, nunca saiu dinheiro
// teu e por isso não conta nada. Um pagamento parcial conta só o que pagou.
// O pagamento em si (categoria de empréstimos) não conta outra vez: só esta linha.

// Fatias de gasto das dívidas "ele pagou por mim" (paid_for_me), de UM amigo. `entries` =
// só os movimentos dessa pessoa que contam para o saldo. O consumo conta quando a dívida
// fica coberta por qualquer coisa que NÃO seja perdão:
//  - um pagamento meu depois (repaid_to_them): conta no dia do pagamento;
//  - um pagamento meu ANTES da dívida (adiantamento): conta no dia do pagamento;
//  - uma compensação com dinheiro que lhe emprestei (paid_for_them): conta no dia em que
//    as duas coisas se encontram (a mais recente).
// Cada fatia: { id, friendId, amount, paidOn, debtOn, categoryId, note } (amount em euros).
export function owedPaymentSlices(entries) {
  const out = []
  replayLedger(entries, {
    onConsume: (e, item, used) => {
      const other = item.entry
      if (e.is_forgiveness || other.is_forgiveness) return
      // Dinheiro que um amigo te emprestou (não pagou uma compra tua) não é consumo.
      if ((e.kind === 'paid_for_me' && e.is_loan) || (other.kind === 'paid_for_me' && other.is_loan)) return
      let debt
      let paidOn
      if (e.kind === 'repaid_to_them' && other.kind === 'paid_for_me') {
        debt = other
        paidOn = e.occurred_on
      } else if (e.kind === 'paid_for_me' && other.kind === 'repaid_to_them') {
        debt = e
        paidOn = other.occurred_on
      } else if (e.kind === 'paid_for_them' && other.kind === 'paid_for_me') {
        debt = other
        paidOn = e.occurred_on
      } else if (e.kind === 'paid_for_me' && other.kind === 'paid_for_them') {
        debt = e
        paidOn = e.occurred_on
      } else {
        return
      }
      out.push({
        id: `${e.id}:${other.id}`,
        friendId: e.friend_id,
        amount: used / 100,
        paidOn,
        debtOn: debt.occurred_on,
        categoryId: debt.category_id ?? null,
        note: debt.note ?? null,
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
      friend_id: s.friendId,
      note: s.note,
      categories: { name: known ? names.get(s.categoryId) : t('owed.category') },
    }
  })
}
