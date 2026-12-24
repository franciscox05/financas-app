import { categoriesForTotals, splitFriendShares } from './appSettings'
import { listCategories, listTransactionsInRange } from './db'
import { listAllEntries, listFriendNames } from './friendsDb'
import { adjustTransactions } from './monthAdjust'
import { getFullName } from './profileDb'
import { yearWrap } from './yearWrap'

// Lê o ano e o anterior (para comparar) e faz as contas, com a mesma regra do Balanço (ver loadMonths em
// monthData.js). Se alguma leitura falhar falha tudo: um resumo do ano com valores a menos não serve.
export async function loadYear(year) {
  const from = `${year - 1}-01-01`
  const to = `${year + 1}-01-01`
  const [txs, categories, entries, friendNames, fullName] = await Promise.all([
    listTransactionsInRange({ from, to }),
    listCategories(),
    listAllEntries(),
    listFriendNames(),
    getFullName().catch(() => ''),
  ])
  const transactions = adjustTransactions(txs, splitFriendShares() ? entries : [], { categories, from, to })
  return {
    ...yearWrap({ transactions, categories: categoriesForTotals(categories), entries, friendNames }, year),
    name: fullName.trim().split(/\s+/)[0] ?? '',
  }
}
