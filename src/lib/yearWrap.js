import { entryCounts, entryStates } from './ledgerMath.js'
import { breakdownByCategory } from './monthView.js'
import { monthTotals } from './monthTotals.js'
import { toIsoDate } from './dates.js'
import { MIN_RECORDS } from './yearInvite.js'

// As contas de "O teu ano" (/ano/2026), a partir dos mesmos movimentos que o Balanço soma: o que aqui se
// diz de um mês é o que lá está. Cada parte vem a null quando não há dados que cheguem para a dizer, e a
// história correspondente não aparece (ver `yearStories`).

const cents = (value) => Math.round(Number(value) * 100)
const euros = (value) => Math.round(value) / 100
const sum = (list, value) => list.reduce((total, item) => total + value(item), 0)
const best = (list, value) => list.reduce((top, item) => (top === null || value(item) > value(top) ? item : top), null)

const pad = (n) => String(n).padStart(2, '0')
const monthDays = (year, month) => new Date(year, month, 0).getDate()
const weekdayOf = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return ((new Date(y, m - 1, d).getDay() + 6) % 7) + 1 // 1 = segunda
}

// Um registo solto não faz de um mês um mês em que se usou a app: sem isto, os dias sem registos passavam
// por dias sem gastos.
const USED_DAYS = 4
// Quem começou nos primeiros dias tem o mês inteiro.
const WHOLE_FROM = 5

const isReal = (tx) => !tx.synthetic || tx.is_refund

// Os meses de um ano: o que se gastou e que dias contam. `from`/`to` são o primeiro e o último dia em que
// se usou a app (null se não se usou); `whole`, se o mês está completo e se pode comparar com os outros.
function monthsOf(year, transactions, categories, { today, usedBefore }) {
  const months = Array.from({ length: 12 }, (_, i) => {
    const key = `${year}-${pad(i + 1)}`
    const txs = transactions.filter((tx) => tx.occurred_on.startsWith(key))
    const days = new Set(txs.filter(isReal).map((tx) => tx.occurred_on))
    return { month: i + 1, key, txs, days, used: days.size >= USED_DAYS, expense: monthTotals(txs, categories).expense }
  })
  return months.map((m, i) => {
    const { month, key, txs, days, used, expense } = m
    if (!used) return { month, key, txs, expense, from: null, to: null, whole: false }
    const sorted = [...days].map((d) => Number(d.slice(8))).sort((a, b) => a - b)
    const before = i === 0 ? usedBefore : months[i - 1].used
    const last = monthDays(year, month)
    // O mês seguinte pode ser o de agora, ainda com poucos registos: este não deixou de estar completo.
    const after = i === 11 || months[i + 1].used || today.slice(0, 7) <= months[i + 1].key
    const from = before ? 1 : sorted[0]
    const to = today.startsWith(key) ? Number(today.slice(8)) : after ? last : sorted.at(-1)
    return { month, key, txs, expense, from, to, whole: from <= WHOLE_FROM && to === last }
  })
}

// Dia a dia: quanto se gastou em cada dia que conta (os dias fora do uso da app não entram), o dia mais
// caro e a maior pausa, os dias seguidos sem gastos.
function daysOf(months, isBought) {
  const calendar = []
  for (const { key, month, txs, from, to } of months) {
    if (from === null) continue
    const spent = new Map()
    for (const tx of txs) {
      if (isBought(tx) && Number(tx.amount) > 0) spent.set(tx.occurred_on, (spent.get(tx.occurred_on) ?? 0) + cents(tx.amount))
    }
    for (let day = from; day <= to; day += 1) {
      const date = `${key}-${pad(day)}`
      calendar.push({ date, month, day, spent: euros(spent.get(date) ?? 0) })
    }
  }
  const pauses = []
  calendar.forEach(({ date, spent }, i) => {
    if (spent > 0) return
    const last = pauses.at(-1)
    if (last?.next === i) Object.assign(last, { to: date, days: last.days + 1, next: i + 1 })
    else pauses.push({ from: date, to: date, days: 1, next: i + 1 })
  })
  const pause = best(pauses, (p) => p.days)
  const top = best(calendar, (d) => d.spent)
  return {
    calendar,
    count: calendar.length,
    quiet: calendar.filter((d) => d.spent === 0).length,
    pause: pause?.days > 1 ? { from: pause.from, to: pause.to, days: pause.days } : null,
    top: top?.spent > 0 ? { date: top.date, spent: top.spent } : null,
  }
}

// Mesma nota, sem ligar a maiúsculas nem acentos.
const sameNote = (note) =>
  String(note ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

// As compras com a mesma nota, da mais repetida para a menos. O nome é a forma como mais se escreveu.
function repeatsOf(purchases) {
  const groups = new Map()
  for (const p of purchases) {
    const key = sameNote(p.note)
    if (!key) continue
    if (!groups.has(key)) groups.set(key, { spellings: new Map(), count: 0, cents: 0 })
    const g = groups.get(key)
    g.count += 1
    g.cents += p.cents
    const written = p.note.trim().replace(/\s+/g, ' ')
    g.spellings.set(written, (g.spellings.get(written) ?? 0) + 1)
  }
  return [...groups.values()]
    .map((g) => ({ name: best([...g.spellings], ([, n]) => n)[0], count: g.count, total: euros(g.cents), price: g.cents / g.count / 100 }))
    .sort((a, b) => b.count - a.count || b.total - a.total)
}

// O ano medido na coisa pequena que mais se comprou: "1200 × Café".
const UNIT_TIMES = 4
const UNIT_MIN = 500
function unitOf(repeats, total, days) {
  const fits = repeats.filter((r) => r.count >= UNIT_TIMES && r.price > 0 && total / r.price >= UNIT_MIN)
  const item = best(fits, (r) => r.count)
  if (!item) return null
  const units = Math.floor(total / item.price)
  return { name: item.name, price: Math.round(item.price * 100) / 100, units, perDay: days > 0 ? Math.round(units / days) : null }
}

// O mês mais caro, com a categoria que mais o fez subir (a que mais passou da média dos outros meses), e o
// mais leve entre os meses completos.
function monthPeaks(months, lendingIds) {
  const used = months.filter((m) => m.from !== null)
  if (used.length < 3) return null
  const top = best(used, (m) => m.expense)
  const light = best(used.filter((m) => m.whole && m !== top), (m) => -m.expense)
  if (!(top.expense > 0)) return null
  const byName = (m) => new Map(breakdownByCategory(m.txs, 'expense', lendingIds).map((c) => [c.name, c.amount]))
  const others = used.filter((m) => m !== top).map(byName)
  const reason = best(
    [...byName(top)].map(([name, amount]) => ({ name, amount, over: amount - sum(others, (o) => o.get(name) ?? 0) / others.length })),
    (c) => c.over,
  )
  return {
    top: { month: top.month, amount: top.expense, reason: reason && reason.over > 0 ? { name: reason.name, amount: reason.amount } : null },
    light: light ? { month: light.month, amount: light.expense } : null,
  }
}

// Que parte do gasto do mês já saiu em cada dia (1 a 31), juntando os meses completos, e o dia em que
// passa de metade.
const RHYTHM_MONTHS = 3
function rhythmOf(months, isBought) {
  const whole = months.filter((m) => m.whole && m.expense > 0)
  const byDay = Array(31).fill(0)
  for (const { txs } of whole) for (const tx of txs) if (isBought(tx)) byDay[Number(tx.occurred_on.slice(8)) - 1] += cents(tx.amount)
  const total = sum(byDay, (c) => c)
  if (whole.length < RHYTHM_MONTHS || total <= 0) return null
  let gone = 0
  const curve = byDay.map((c) => (gone += c) / total)
  return { half: curve.findIndex((share) => share >= 0.5) + 1, curve, months: whole.length }
}

const WEEK_DAYS = 56 // oito semanas: com menos, um dia caro decide tudo
function weekOf(days, bought) {
  if (days.count < WEEK_DAYS) return null
  const counted = new Set(days.calendar.map((d) => d.date))
  const totals = Array(7).fill(0)
  for (const tx of bought) if (counted.has(tx.occurred_on)) totals[weekdayOf(tx.occurred_on) - 1] += cents(tx.amount)
  const times = Array(7).fill(0)
  for (const d of days.calendar) times[weekdayOf(d.date) - 1] += 1
  const averages = totals.map((c, i) => ({ weekday: i + 1, average: times[i] ? euros(c / times[i]) : 0 }))
  const top = best(averages, (d) => d.average)
  if (!(top.average > 0)) return null
  return { averages, top, low: best(averages, (d) => -d.average) }
}

function friendsOf(entries, names, year) {
  const byFriend = new Map()
  for (const e of entries.filter(entryCounts)) {
    if (!byFriend.has(e.friend_id)) byFriend.set(e.friend_id, [])
    byFriend.get(e.friend_id).push(e)
  }
  let advanced = 0
  let back = 0
  let paidForMe = 0
  const people = []
  const advancedTo = []
  for (const [id, list] of byFriend) {
    const states = entryStates(list)
    // O saldo anterior resume dívidas de antes de se usar a app: não é nada que se tenha pago este ano.
    const own = list.filter((e) => e.occurred_on.startsWith(`${year}-`) && !e.is_opening && states.has(e.id))
    if (own.length === 0) continue
    const name = names.get(id) ?? null
    people.push({ name, count: own.length })
    if (own.some((e) => e.kind !== 'paid_for_me')) advancedTo.push(name)
    for (const e of own) {
      if (e.kind === 'paid_for_me') paidForMe += cents(e.amount)
      else {
        advanced += cents(e.amount)
        back += cents(states.get(e.id).paid)
      }
    }
  }
  if (people.length === 0) return null
  people.sort((a, b) => b.count - a.count)
  return { people, advanced: euros(advanced), advancedTo, back: euros(back), paidForMe: euros(paidForMe) }
}

// Este ano contra o anterior, só nos meses completos dos dois. O mês a decorrer entra com os mesmos dias.
const VERSUS_MONTHS = 3
function versusOf(months, previous, categories, lendingIds, today) {
  const pairs = months
    .map((m, i) => ({ now: m, then: previous[i] }))
    .filter(({ now, then }) => then.whole && (now.whole || (today.startsWith(now.key) && now.from === 1)))
  if (pairs.length < VERSUS_MONTHS) return null
  const upTo = (m, cut) => (cut === null ? m.txs : m.txs.filter((tx) => Number(tx.occurred_on.slice(8)) <= cut))
  const cutOf = ({ now }) => (now.whole ? null : now.to)
  const after = pairs.flatMap((p) => upTo(p.now, cutOf(p)))
  const before = pairs.flatMap((p) => upTo(p.then, cutOf(p)))
  const spent = monthTotals(before, categories).expense
  if (spent < 1) return null
  const total = monthTotals(after, categories).expense
  const old = new Map(breakdownByCategory(before, 'expense', lendingIds).map((c) => [c.name, c.amount]))
  const recent = new Map(breakdownByCategory(after, 'expense', lendingIds).map((c) => [c.name, c.amount]))
  const moves = [...new Set([...old.keys(), ...recent.keys()])].map((name) => ({ name, diff: Math.round(((recent.get(name) ?? 0) - (old.get(name) ?? 0)) * 100) / 100 }))
  const big = (move) => (move && Math.abs(move.diff) >= spent * 0.03 ? move : null)
  const numbers = pairs.map((p) => p.now.month)
  return {
    before: spent,
    after: total,
    pct: Math.round(((total - spent) / spent) * 100),
    from: numbers[0],
    to: numbers.at(-1),
    // O último dia que conta, se o último mês ainda vai a meio.
    until: cutOf(pairs.at(-1)) === null ? null : today,
    months: numbers.length,
    together: numbers.at(-1) - numbers[0] + 1 === numbers.length,
    up: big(best(moves.filter((m) => m.diff > 0), (m) => m.diff)),
    down: big(best(moves.filter((m) => m.diff < 0), (m) => -m.diff)),
  }
}

// Que guaxinim sai deste ano. Cada um tem um mínimo e um valor já fora do comum: ganha o que mais longe
// vai entre os dois, e diz porquê com os números de quem o vê.
const SMALL_BUY = 5
const HABIT_TIMES = 12
function raccoonOf({ totals, days, week, purchases, repeats, months, friends, records }) {
  const total = sum(purchases, (p) => p.cents)
  const share = (list) => (total > 0 ? sum(list, (p) => p.cents) / total : 0)
  const timed = purchases.filter((p) => p.time)
  const late = timed.filter((p) => p.time >= '20:00' || p.time < '05:00')
  const small = purchases.filter((p) => p.cents <= SMALL_BUY * 100)
  const largest = [...purchases].sort((a, b) => b.cents - a.cents).slice(0, 5)
  const weekend = purchases.filter((p) => weekdayOf(p.date) >= 6)
  const whole = months.filter((m) => m.whole).map((m) => m.expense)
  const spread = whole.length >= 6 && Math.min(...whole) > 0 ? Math.max(...whole) / Math.min(...whole) : Infinity
  const shared = sum(friends?.people ?? [], (p) => p.count)
  const names = new Set(purchases.map((p) => sameNote(p.note)).filter(Boolean)).size
  const pct = (value) => Math.round(value * 100)
  const rate = totals.income > 0 ? totals.kept / totals.income : 0
  const many = purchases.length >= 40
  const of = (part, all) => part / (all || 1)
  const [habit] = repeats

  const kinds = [
    { kind: 'saver', ready: true, value: rate, from: 0.2, to: 0.6, vars: { pct: pct(rate) } },
    { kind: 'quiet', ready: days.count >= WEEK_DAYS, value: of(days.quiet, days.count), from: 0.5, to: 0.85, vars: { n: days.quiet, days: days.count } },
    { kind: 'weekend', ready: week && many, value: share(weekend), from: 0.38, to: 0.65, vars: { pct: pct(share(weekend)) } },
    { kind: 'night', ready: timed.length >= 30, value: of(late.length, timed.length), from: 0.3, to: 0.7, vars: { pct: pct(of(late.length, timed.length)) } },
    { kind: 'small', ready: many, value: of(small.length, purchases.length), from: 0.45, to: 0.85, vars: { pct: pct(of(small.length, purchases.length)) } },
    { kind: 'big', ready: many, value: share(largest), from: 0.35, to: 0.75, vars: { pct: pct(share(largest)) } },
    { kind: 'habit', ready: habit?.count >= HABIT_TIMES, value: of(habit?.count, purchases.length), from: 0.12, to: 0.4, vars: { n: habit?.count, name: habit?.name } },
    { kind: 'steady', ready: spread < Infinity, value: -spread, from: -1.35, to: -1.05, vars: { pct: pct(spread - 1) } },
    { kind: 'sharing', ready: shared >= 8, value: of(shared, records), from: 0.1, to: 0.4, vars: { n: shared, people: friends?.people.length } },
    { kind: 'curious', ready: many, value: of(names, purchases.length), from: 0.6, to: 0.95, vars: { n: names } },
  ]
  const top = best(kinds.filter((k) => k.ready && k.value >= k.from), (k) => (k.value - k.from) / (k.to - k.from))
  return top ? { kind: top.kind, vars: top.vars } : { kind: 'keeper', vars: { n: records } }
}

// `transactions`: os movimentos do ano e do anterior, prontos a somar (adjustTransactions). `entries`: todos
// os movimentos de amigos; `friendNames`: Map(id do amigo -> nome).
export function yearWrap({ transactions, categories, entries = [], friendNames = new Map() }, year, now = new Date()) {
  const today = toIsoDate(now)
  const lendingIds = new Set(categories.filter((c) => c.is_lending).map((c) => c.id))
  const savingsIds = new Set(categories.filter((c) => c.is_savings).map((c) => c.id))
  const isSpending = (tx) => tx.type === 'expense' && !lendingIds.has(tx.category_id)
  const isBought = (tx) => isSpending(tx) && !savingsIds.has(tx.category_id)

  const own = transactions.filter((tx) => tx.occurred_on.startsWith(`${year}-`))
  const older = transactions.filter((tx) => tx.occurred_on.startsWith(`${year - 1}-`))
  const previous = monthsOf(year - 1, older, categories, { today, usedBefore: false })
  const months = monthsOf(year, own, categories, { today, usedBefore: previous[11].from !== null })

  const { income, expense, savings } = monthTotals(own, categories)
  const net = cents(income) - cents(expense)
  // `kept`: o que não se gastou, incluindo o que se pôs de lado (que no Balanço conta como gasto).
  const totals = { income, expense, savings, net: euros(net), kept: euros(net + cents(savings)) }
  const real = own.filter(isReal)
  const records = new Set(real.map((tx) => tx.group_id ?? tx.id)).size

  // Compras a sério: sem poupança, sem perdões, e já sem o que a loja devolveu.
  const refunded = new Map()
  for (const tx of own) {
    const id = tx.is_refund && tx.original?.refund_of_transaction_id
    if (id) refunded.set(id, (refunded.get(id) ?? 0) + cents(tx.original.amount))
  }
  const bought = own.filter(isBought)
  const purchases = bought
    .filter((tx) => !tx.is_refund && !tx.is_forgiveness)
    .map((tx) => ({
      note: tx.note ?? '',
      name: tx.note || tx.categories?.name || '',
      date: tx.occurred_on,
      time: tx.occurred_time?.slice(0, 5) ?? null,
      cents: cents(tx.amount) - (refunded.get(tx.id) ?? 0),
    }))
    .filter((p) => p.cents > 0)

  const days = daysOf(months, isBought)
  const repeats = repeatsOf(purchases)
  const spentOnThings = sum(bought, (tx) => cents(tx.amount)) / 100
  const ranking = breakdownByCategory(bought, 'expense', new Set())
    .filter((c) => c.amount > 0)
    .map(({ name, amount, share }) => ({ name, amount, share }))
  const biggest = best(purchases, (p) => p.cents)
  const smallest = best(purchases, (p) => -p.cents)
  const purchase = (p) => ({ name: p.name, amount: p.cents / 100, date: p.date })
  const week = weekOf(days, bought)
  const friends = friendsOf(entries, friendNames, year)

  return {
    year,
    // Dia em que as contas vão, enquanto o ano não acaba; null com o ano fechado.
    until: today.startsWith(`${year}-`) ? today : null,
    records,
    purchases: purchases.length,
    totals,
    days,
    ranking,
    repeats: repeats.filter((r) => r.count >= 3).slice(0, 5).map(({ name, count, total }) => ({ name, count, total })),
    unit: unitOf(repeats, spentOnThings, days.count),
    months: months.map(({ month, expense: amount, from, whole }) => ({ month, amount, used: from !== null, whole })),
    peaks: monthPeaks(months, lendingIds),
    rhythm: rhythmOf(months, isBought),
    week,
    extremes:
      purchases.length >= 10 && biggest.cents >= smallest.cents * 2
        ? { biggest: purchase(biggest), smallest: purchase(smallest), times: Math.floor(biggest.cents / smallest.cents) }
        : null,
    friends,
    versus: versusOf(months, previous, categories, lendingIds, today),
    raccoon: raccoonOf({ totals, days, week, purchases, repeats, months, friends, records }),
  }
}

const MIN_PURCHASES = 8

// As histórias a mostrar, por ordem; vazio se ainda não há registos que cheguem.
export function yearStories(wrap) {
  if (wrap.records < MIN_RECORDS || wrap.purchases < MIN_PURCHASES) return []
  const { days, totals, ranking, repeats, unit, peaks, rhythm, week, extremes, friends, versus } = wrap
  return [
    'intro',
    days.count >= 28 && days.quiet > 0 && 'days',
    totals.income > 0 && totals.expense > 0 && 'money',
    ranking.length >= 3 && 'guess',
    repeats.length >= 3 && 'repeats',
    unit && 'unit',
    peaks && 'months',
    rhythm && 'rhythm',
    week && 'week',
    extremes && 'extremes',
    friends && 'friends',
    versus && 'versus',
    'raccoon',
    'note',
  ].filter(Boolean)
}
