import { forgivenessAsTransactions } from './forgiveness.js'
import { forgivenessIn, friendShares, lendingKinds, owedPaymentsIn } from './ledgerViews.js'
import { applyFriendShares, applyLendingKinds } from './monthTotals.js'
import { owedExpensesAsTransactions } from './owedExpenses.js'
import { applyRefunds } from './refunds.js'

// Os movimentos de [from, to) prontos a somar, com a mesma regra em toda a app: um reembolso desce o
// gasto da compra, numa despesa dividida só conta a tua parte, e o que perdoaste ou pagaste a amigos
// por compras tuas conta no mês certo. `entries` = todos os movimentos de amigos (listAllEntries);
// vazio quando os empréstimos contam como os outros movimentos (Definições).
export function adjustTransactions(txs, entries, { categories, from, to }) {
  return [
    ...applyFriendShares(
      applyLendingKinds(applyRefunds(txs, categories), lendingKinds(entries)),
      friendShares(entries),
      categories,
    ),
    ...forgivenessAsTransactions(forgivenessIn(entries, { from, to })),
    ...owedExpensesAsTransactions(owedPaymentsIn(entries, { from, to }), categories),
  ]
}
