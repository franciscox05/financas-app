import { t } from '../i18n/index.js'
import { dayMonth, endOfMonth, monthKey, monthLabel, toIsoDate, weekdayName, weekdayOf } from './dates.js'
import { eur, eurSigned, shortDate } from './format.js'
import { balanceOf, describeBalance, entryCounts, entryLabel, openItems } from './ledgerMath.js'
import { replayLedger } from './ledgerReplay.js'
import { noteForMe } from './linkedLogic.js'
import { daysInMonth } from './monthlyReport.js'
import { byCreated } from './parts.js'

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

// Um dia do calendário do Balanço: os movimentos todos e o saldo, com os sinais que o ecrã mostra. `entry` é
// { income, expense, txs } desse dia; null se não houve nada.
export function dayReceipt({ iso, entry, money = eurSigned }) {
  if (!entry) return null
  const { income, expense, txs } = entry
  const mixed = income > 0 && expense > 0
  const weekday = weekdayName(weekdayOf(iso))
  const items = txs.map((tx) => ({
    label: tx.note || tx.categories?.name || t('common.noNote'),
    detail: [tx.occurred_time?.slice(0, 5), tx.note && (tx.categories?.name ?? t('common.noCategory')), tx.accounts?.name].filter(Boolean).join(' · '),
    amount: tx.type === 'income' ? Number(tx.amount) : -tx.amount,
  }))
  return {
    // A data por extenso, nunca "Hoje": a imagem fica guardada.
    title: weekday.charAt(0).toUpperCase() + weekday.slice(1),
    subtitle: shortDate(iso, { withYear: true }),
    lines: fit(items, money),
    sums: mixed ? [{ label: t('list.incomes'), value: money(income) }, { label: t('list.expenses'), value: money(-expense) }] : [],
    total: { label: t(mixed ? 'cal.dayBalance' : 'cal.dayTotal'), value: money((cents(income) - cents(expense)) / 100) },
    days: null,
    stamp: null,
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

// Um registo da conta (gasto, ganho ou transferência), como está guardado. Num registo dividido saem as
// partes todas, uma por linha. Sem carimbo: uma compra pode ter dinheiro de um amigo por acertar.
export function recordReceipt({ tx, group, categories, accounts, money = eur }) {
  const nameOf = (list, id) => list.find((item) => item.id === id)?.name
  const category = (row) => row.category_name ?? nameOf(categories, row.category_id) ?? t('common.noCategory')
  const account = tx.account_name ?? nameOf(accounts, tx.account_id) ?? t('common.noAccount')
  const kind = t(`kind.${tx.type}`)
  const parts = tx.group_id && group?.length > 1 ? [...group].sort(byCreated) : [tx]

  let title = tx.note || kind
  let items = [{ label: category(tx), detail: account, amount: tx.amount }]
  if (parts.length > 1) {
    title = parts.find((p) => p.group_title)?.group_title ?? kind
    items = parts.map((p) => ({ label: p.note || category(p), detail: p.note ? category(p) : undefined, amount: p.amount }))
  } else if (tx.source === 'transfer') {
    const to = `→ ${tx.counter_account_name ?? nameOf(accounts, tx.counter_account_id) ?? t('common.account')}`
    items = [{ label: account, detail: tx.counts_as_expense ? `${to} · ${category(tx)}` : to, amount: tx.amount }]
  }
  return {
    title,
    subtitle: [shortDate(tx.occurred_on, { withYear: true }), tx.occurred_time?.slice(0, 5)].filter(Boolean).join(' · '),
    lines: fit(items, money),
    sums: [],
    total: { label: kind, value: money(items.reduce((sum, i) => sum + cents(i.amount), 0) / 100) },
    days: null,
    stamp: null,
  }
}

// Um só movimento da ficha de um amigo. null se não conta para o saldo (por aceitar, anulado).
export function entryReceipt({ entry, friend, viewerId, money = eur }) {
  if (!entryCounts(entry)) return null
  const value = money(entry.amount)
  return {
    title: noteForMe(entry, viewerId, friend.name) || entryLabel(entry),
    subtitle: shortDate(entry.occurred_on, { withYear: true }),
    lines: [{ label: friend.name, detail: entryLabel(entry), value }],
    sums: [],
    total: { label: t('bal.total'), value },
    days: null,
    stamp: null,
  }
}

// Um nome comprido em duas linhas, partido num espaço (ou a meio, se for uma só palavra). `fits` diz se um
// texto cabe na primeira; o que não couber na segunda corta-se ao desenhar.
export function twoLines(text, fits) {
  if (fits(text)) return [text]
  const letters = [...text]
  let end = letters.length - 1
  while (end > 1 && !fits(letters.slice(0, end).join('').trimEnd())) end -= 1
  const space = letters.lastIndexOf(' ', end)
  const cut = space > 0 ? space : end
  return [letters.slice(0, cut).join('').trimEnd(), letters.slice(cut).join('').trimStart()]
}

// O talão por extenso, para quem não vê a imagem.
export function receiptText({ title, subtitle, lines, sums, total, stamp }) {
  const rows = [...lines, ...sums, total].map((r) => `${r.label}: ${r.value}`)
  return [title, subtitle, ...rows, stamp].filter(Boolean).join('. ')
}
