import { balanceAt, groupHasReliableBaseline } from './accountBalance.js'
import { addMonths, endOfMonth, monthStart, toIsoDate } from './dates.js'

const MIN_MONTHS = 6
const MAX_MONTHS = 120

const cents = (value) => Math.round(value * 100) / 100

// O que o Património mostra, a partir das contas, movimentos e acertos de saldo:
// - `total`: soma dos saldos de hoje (as dívidas de amigos vivem em Amigos, não entram aqui);
// - `change`: diferença para o fim do mês anterior; null se nesse dia ainda não havia saldo conhecido. O
//   saldo com que uma conta nova começa não é dinheiro ganho: conta-se só o que mexeu desde aí;
// - `accounts`: as contas, com `balance` e, nas de investimento, `updatedOn` (último acerto de saldo);
// - `points`: [{ date, value }], um por mês (fim do mês; no atual, hoje). `value` é null nos meses em que
//   ainda não havia contas e nos que não têm base fiável em todas (ver `hasReliableBaseline`): aí a soma
//   seria o fluxo de caixa desde zero, não o património, e uma transação antiga registada hoje afundava
//   os meses todos.
export function netWorthView({ accounts, transactions, snapshots, transfers }, now = new Date()) {
  const todayIso = toIsoDate(now)
  const balance = (id, date) => balanceAt(id, transactions, snapshots, date, transfers)
  const totalAt = (date) => cents(accounts.reduce((sum, a) => sum + balance(a.id, date), 0))
  const known = (date) =>
    accounts.some((a) => existedAt(a, date, transactions, snapshots, transfers)) &&
    groupHasReliableBaseline(accounts, snapshots, date, transactions, transfers)

  let first = todayIso
  for (const { occurred_on: date } of transactions) if (date < first) first = date
  for (const { snapshot_date: date } of snapshots) if (date < first) first = date

  const points = []
  for (let i = 0; i < MAX_MONTHS; i += 1) {
    const date = i === 0 ? todayIso : toIsoDate(endOfMonth(addMonths(monthStart(now), -i)))
    if (i >= MIN_MONTHS && date < first) break
    points.unshift({ date, value: known(date) ? totalAt(date) : null })
  }
  while (points.length > MIN_MONTHS && points[0].value === null) points.shift()

  const total = totalAt(todayIso)
  const previous = points.at(-2)
  const opened = accounts.reduce((sum, a) => sum + openingAfter(a.id, previous.date, snapshots), 0)
  return {
    total,
    change: previous.value === null ? null : cents(total - previous.value - opened),
    accounts: accounts.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      balance: cents(balance(a.id, todayIso)),
      updatedOn: a.type === 'investment' ? lastSnapshotDate(a.id, snapshots) : null,
    })),
    points,
  }
}

// Já se usava esta conta nesse dia? Com saldos registados, desde o primeiro; sem eles, desde que foi
// criada ou desde o primeiro movimento.
function existedAt(account, date, transactions, snapshots, transfers) {
  const own = snapshots.filter((s) => s.account_id === account.id)
  if (own.length > 0) return own.some((s) => s.snapshot_date <= date)
  if ((account.created_at ?? '').slice(0, 10) <= date) return true
  return (
    transactions.some((tx) => tx.account_id === account.id && tx.occurred_on <= date) ||
    transfers.some((tr) => (tr.from_account_id === account.id || tr.to_account_id === account.id) && tr.occurred_on <= date)
  )
}

// Saldo com que a conta começou, se começou depois de `date`; senão 0.
function openingAfter(accountId, date, snapshots) {
  const [first] = snapshots
    .filter((s) => s.account_id === accountId)
    .sort((a, b) => (a.snapshot_date + a.created_at < b.snapshot_date + b.created_at ? -1 : 1))
  return first && first.snapshot_date > date ? Number(first.value) : 0
}

function lastSnapshotDate(accountId, snapshots) {
  let last = null
  for (const s of snapshots) if (s.account_id === accountId && (!last || s.snapshot_date > last)) last = s.snapshot_date
  return last
}
