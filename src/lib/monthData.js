import { categoriesForTotals, splitFriendShares } from './appSettings'
import { addMonths, monthStart, monthText, toIsoDate } from './dates'
import { listCategories, listTransactionsInRange } from './db'
import { listAllEntries } from './friendsDb'
import { adjustTransactions } from './monthAdjust'
import { RECAP_DAYS, shouldShowRecap, topExpenseCategory } from './monthRecap'
import { monthTotals } from './monthTotals'

// Movimentos de [from, to) (datas ISO) prontos a somar, para o Registo, o Balanço e os orçamentos.
// `friendsFailed`: não deu para ler os movimentos de amigos, por isso os valores podem estar
// incompletos (o ecrã tem de o dizer).
export async function loadMonths({ from, to }) {
  const [txs, categories, entries] = await Promise.all([
    listTransactionsInRange({ from, to }),
    listCategories(),
    splitFriendShares() ? listAllEntries().catch(() => null) : [],
  ])
  return {
    transactions: adjustTransactions(txs, entries ?? [], { categories, from, to }),
    categories: categoriesForTotals(categories),
    friendsFailed: entries === null,
  }
}

// Saldo do mês e, nos primeiros dias, o resumo do mês passado (as duas coisas numa só leitura).
export async function loadRegisterSummary(now = new Date()) {
  const start = monthStart(now)
  const previous = addMonths(start, -1)
  const withRecap = now.getDate() <= RECAP_DAYS
  const { transactions, categories, friendsFailed } = await loadMonths({
    from: toIsoDate(withRecap ? previous : start),
    to: toIsoDate(addMonths(start, 1)),
  })
  const cut = toIsoDate(start)
  const totals = monthTotals(transactions.filter((tx) => tx.occurred_on >= cut), categories)
  const past = transactions.filter((tx) => tx.occurred_on < cut)
  const { income, expense } = monthTotals(past, categories)
  const recap = withRecap &&
    shouldShowRecap({ day: now.getDate(), income, expense }) && {
      monthKey: toIsoDate(previous).slice(0, 7),
      month: monthText(previous),
      income,
      expense,
      top: topExpenseCategory(past, categories),
    }
  return { totals, recap: recap || null, friendsFailed }
}
