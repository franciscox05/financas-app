import { t } from '../i18n/index.js'
import { monthText } from './dates.js'
// Contas do relatório de um mês e o resumo em texto (para colar numa conversa). Quem chama (Balance.jsx)
// já tem os dados do ecrã e passa-os para cá, sem pedidos novos à base de dados. O PDF está em
// monthlyReportPdf.js.
import { eur } from './format.js'

// Maiores despesas do mês, da maior para a menor.
export function topExpenses(transactions, howMany = 5) {
  return transactions
    .filter((tx) => tx.type === 'expense')
    .sort((a, b) => Number(b.amount) - Number(a.amount))
    .slice(0, howMany)
}

// Poupança líquida: o que sobrou no mês. Separada da parcela que foi
// deliberadamente para poupança/investimento (categorias marcadas com a
// mealheira) — são coisas diferentes e aparecem as duas no relatório.
export function netSavings(income, expense) {
  return income - expense
}

// Taxa de poupança com a base explícita, para nunca aparecer uma percentagem
// solta sem se ver de onde veio (o Francisco via "15% de poupança" em Out e
// não sabia a que se referia). `rate` fica null sem receitas no mês — 0% de
// uma base 0 não diz nada.
export function savingsRate(income, expense) {
  const saldo = netSavings(income, expense)
  return income > 0 ? Math.round((saldo / income) * 100) : null
}

// Dias do mês (28-31, com bissexto): `monthKeyValue` no formato "AAAA-MM",
// o mesmo que `monthKey()` (lib/dates.js) produz.
export function daysInMonth(monthKeyValue) {
  const [year, month] = monthKeyValue.split('-').map(Number)
  return new Date(year, month, 0).getDate()
}

// Ritmo de gasto: quanto se gastou, em média, por cada dia do mês (os 30/31
// dias do calendário — não só os dias já passados, mesmo no mês em curso,
// para o número não andar a subir artificialmente conforme o mês avança).
export function averageDailyExpense(expense, monthKeyValue) {
  return expense / daysInMonth(monthKeyValue)
}

// O dia do mês em que se gastou mais — soma as despesas por dia e devolve a
// data e o total desse dia. null se não houve despesas.
export function peakExpenseDay(transactions) {
  const byDay = new Map()
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue
    byDay.set(tx.occurred_on, (byDay.get(tx.occurred_on) ?? 0) + Number(tx.amount))
  }
  let peak = null
  for (const [date, amount] of byDay) {
    if (!peak || amount > peak.amount) peak = { date, amount }
  }
  return peak
}

// Quanto saiu de cada conta (só despesas — "de onde saiu o dinheiro", não
// "quanto entrou"), da maior para a menor.
export function expenseByAccount(transactions) {
  const byAccount = new Map()
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue
    const name = tx.accounts?.name ?? t('common.noAccount')
    byAccount.set(name, (byAccount.get(name) ?? 0) + Number(tx.amount))
  }
  return [...byAccount.entries()]
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount)
}

// Versão curta para partilhar: os números que interessam, sem as tabelas todas.
export function monthlyReportText(data) {
  const saldo = netSavings(data.income, data.expense)
  const lines = [
    t('r.reportOf', { month: monthText(data.month) }),
    '',
    `${t('list.incomes')}: ${eur(data.income)}`,
    `${t('list.expenses')}: ${eur(data.expense)}`,
    `${saldo >= 0 ? t('r.saved') : t('r.overspent')}: ${eur(Math.abs(saldo))}`,
  ]
  if (data.savingsAmount > 0) {
    lines.push(`${t('r.toSavings')}: ${eur(data.savingsAmount)}`)
  }

  const top = data.expenseByCategory.slice(0, 3)
  if (top.length > 0) {
    lines.push('', t('r.whereMoney'))
    for (const c of top) lines.push(`- ${c.name}: ${eur(c.amount)}`)
  }

  const biggest = topExpenses(data.spending, 1)[0]
  if (biggest) {
    lines.push('', t('r.biggest', { what: biggest.note || t('rc.noNote'), value: eur(Number(biggest.amount)) }))
  }
  return lines.join('\n')
}
