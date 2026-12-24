import { t } from '../i18n/index.js'
import { dayMonth, endOfMonth, monthKey, monthLabel, toIsoDate } from './dates.js'
import { eur, shortDate } from './format.js'
import { balanceOf, describeBalance, entryCounts, entryLabel, openItems } from './ledgerMath.js'
import { replayLedger } from './ledgerReplay.js'
import { noteForMe } from './linkedLogic.js'
import { daysInMonth } from './monthlyReport.js'

// O que se imprime num talão, já em texto: { title, subtitle, lines: [{ label, detail, value }], sums,
// total: { label, value }, days, stamp }. As linhas somam sempre o que vem por baixo delas. `money` escreve
// os valores (tapados em modo privado). O desenho está em components/receipt/.
const MAX_LINES = 12
const cents = (v) => Math.round(Number(v) * 100)

// O que não cabe junta-se numa última linha, para o talão continuar a somar certo.
function fit(items, money) {
  const shown = items.length > MAX_LINES ? items.slice(0, MAX_LINES - 1) : items
  const lines = shown.map(({ amount, ...line }) => ({ ...line, value: money(amount) }))
  const rest = items.slice(shown.length)
  if (rest.length > 0) lines.push({ label: t('tal.more', { n: rest.length }), value: money(rest.reduce((sum, i) => sum + cents(i.amount), 0) / 100) })
  return lines
}

// O mês do Balanço. `report` é o mesmo do relatório em PDF; null se não houver nada para imprimir.
export function monthReceipt(report, { money = eur, showDays = true, now = new Date() } = {}) {
  const { month, income, expense, expenseByCategory, spending } = report
  if (income === 0 && expenseByCategory.length === 0) return null
  const running = monthKey(month) === monthKey(now)
  const left = (cents(income) - cents(expense)) / 100
  const spent = { label: t('list.expenses'), value: money(expense) }

  // Um movimento com data futura já conta no Balanço: o talão vai até ele.
  const end = running ? spending.reduce((last, tx) => (tx.occurred_on > last ? tx.occurred_on : last), toIsoDate(now)) : toIsoDate(endOfMonth(month))
  const days = Array(daysInMonth(monthKey(month))).fill(0)
  for (const tx of spending) if (tx.type === 'expense') days[Number(tx.occurred_on.slice(8)) - 1] += cents(tx.amount)

  return {
    title: monthLabel(month),
    subtitle: end.endsWith('-01') ? dayMonth(end) : t('yr.days.range', { from: 1, to: dayMonth(end) }),
    lines: fit(expenseByCategory.map((c) => ({ label: c.name, amount: c.amount })), money),
    // Sem ganhos não há "Sobrou": o número grande é o que se gastou.
    sums: income === 0 ? [] : [spent, { label: t('list.incomes'), value: money(income) }],
    total: income === 0 ? spent : { label: t(left < 0 ? 'r.overspent' : 'r.saved'), value: money(Math.abs(left)) },
    days: showDays && days.some((d) => d > 0) ? days : null,
    stamp: running ? null : t('tal.closed'),
  }
}

// A conta com um amigo, escrita para os dois a lerem. Com dívida: o que falta pagar. Quites: o que o último
// acerto pagou. null se nunca houve contas.
export function friendReceipt({ friend, viewerId, entries, money = eur, now = new Date() }) {
  const label = (entry) => noteForMe(entry, viewerId, friend.name) || entryLabel(entry)
  const { state, amount } = describeBalance(balanceOf(entries))
  const base = { sums: [], days: null }
  // Uma linha: a dívida e quanto dela está em causa ("de 50,00 €" quando não é toda).
  const line = (debt, amount) => {
    const date = shortDate(debt.occurred_on)
    const part = cents(amount) < cents(debt.amount)
    return { label: label(debt), detail: part ? `${date} · ${t('tal.partOf', { value: money(debt.amount) })}` : date, amount }
  }

  if (state !== 'even') {
    const { owesMe, iOwe } = openItems(entries)
    const items = (state === 'owes_me' ? owesMe : iOwe).map(({ entry, left }) => line(entry, left))
    return {
      ...base,
      title: t(state === 'owes_me' ? 'tal.owesMe' : 'tal.iOwe', { name: friend.name }),
      subtitle: shortDate(toIsoDate(now), { withYear: true }),
      lines: fit(items, money),
      total: { label: t('tal.toPay'), value: money(amount) },
      stamp: null,
    }
  }

  const covered = []
  replayLedger(entries.filter(entryCounts), { onConsume: (by, item, used) => covered.push({ by, debt: item.entry, amount: used / 100 }) })
  const last = covered.at(-1)?.by
  if (!last) return null
  const items = covered.filter(({ by }) => by.occurred_on === last.occurred_on && by.kind === last.kind)
  const date = shortDate(last.occurred_on, { withYear: true })
  // Uma dívida perdoada ou descontada noutra ficou a zeros, mas ninguém a pagou.
  const paid = items.every(({ by }) => by.kind.startsWith('repaid') && !by.is_forgiveness && by.settlement !== 'offset')
  return {
    ...base,
    title: t('tal.with', { name: friend.name }),
    subtitle: date,
    lines: fit(items.map((i) => line(i.debt, i.amount)), money),
    total: { label: t('bal.total'), value: money(items.reduce((sum, i) => sum + cents(i.amount), 0) / 100) },
    stamp: t(paid ? 'tal.paid' : 'tal.even'),
  }
}

// O talão por extenso, para quem não vê a imagem.
export function receiptText({ title, subtitle, lines, sums, total, stamp }) {
  const rows = [...lines, ...sums, total].map((r) => `${r.label}: ${r.value}`)
  return [title, subtitle, ...rows, stamp].filter(Boolean).join('. ')
}
