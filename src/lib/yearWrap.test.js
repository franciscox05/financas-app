import assert from 'node:assert/strict'
import { test } from 'node:test'
import { adjustTransactions } from './monthAdjust.js'
import { monthTotals } from './monthTotals.js'
import { yearStories, yearWrap } from './yearWrap.js'

const categories = [
  { id: 'food', name: 'Alimentação' },
  { id: 'fun', name: 'Lazer' },
  { id: 'home', name: 'Casa' },
  { id: 'pay', name: 'Ordenado' },
  { id: 'save', name: 'Poupança', is_savings: true },
  { id: 'lend', name: 'Empréstimos', is_lending: true },
]
const names = new Map(categories.map((c) => [c.id, c.name]))
let next = 1
const tx = (date, amount, category = 'food', note = 'Coisa', extra = {}) => ({
  id: `t${next++}`,
  type: 'expense',
  amount,
  category_id: category,
  categories: { name: names.get(category) },
  note,
  occurred_on: date,
  occurred_time: null,
  created_at: `${date}T12:00:00Z`,
  group_id: null,
  ...extra,
})
const income = (date, amount) => tx(date, amount, 'pay', 'Ordenado', { type: 'income' })
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
// Um registo de `amount` nos dias pedidos de cada mês.
const spread = (year, monthsList, days, amount, category, note) =>
  monthsList.flatMap((m) => days.map((d) => tx(iso(year, m, d), typeof amount === 'function' ? amount(m, d) : amount, category, note)))
const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
const wrap = (transactions, { year = 2026, now = new Date(2026, 11, 24), entries, friendNames } = {}) =>
  yearWrap({ transactions, categories, entries, friendNames }, year, now)

test('os totais do ano são a soma dos meses do Balanço', () => {
  const txs = [...spread(2026, ALL, [2, 9, 16, 23], (m) => 10.1 * m, 'food', 'Compras'), ...ALL.map((m) => income(iso(2026, m, 1), 700.35)), tx('2026-05-05', 50, 'save', 'Pôr de lado'), tx('2026-05-06', 99, 'lend', 'Ao João')]
  const w = wrap(txs)
  const byMonth = ALL.map((m) => monthTotals(txs.filter((t) => t.occurred_on.startsWith(iso(2026, m, 1).slice(0, 7))), categories))
  const total = (key) => Math.round(byMonth.reduce((s, m) => s + m[key], 0) * 100) / 100
  assert.equal(w.totals.income, total('income'))
  assert.equal(w.totals.expense, total('expense'))
  assert.equal(w.totals.savings, 50)
  assert.equal(w.totals.net, Math.round((total('income') - total('expense')) * 100) / 100)
  assert.deepEqual(w.months.map((m) => m.amount), byMonth.map((m) => m.expense))
})

test('os dias sem gastos só contam enquanto se usou a app', () => {
  // Começou a 10 de outubro; um empréstimo solto em março não faz de março um mês sem gastos.
  const txs = [tx('2026-03-03', 20, 'fun', 'Solto'), ...spread(2026, [10, 11, 12], [10, 12, 14, 16, 18, 20], 5, 'food', 'Café')]
  const { days } = wrap(txs)
  assert.equal(days.calendar[0].date, '2026-10-10')
  assert.equal(days.calendar.at(-1).date, '2026-12-24')
  assert.equal(days.count, 22 + 30 + 24)
  assert.equal(days.quiet, days.count - 18)
  assert.deepEqual(days.pause, { from: '2026-10-21', to: '2026-11-09', days: 20 })
  assert.equal(days.top.spent, 5)
})

test('com a app usada no dezembro anterior, janeiro conta desde o dia 1', () => {
  const txs = [...spread(2025, [12], [5, 6, 7, 8], 5), ...spread(2026, [1, 2], [10, 11, 12, 13], 5)]
  assert.equal(wrap(txs).days.calendar[0].date, '2026-01-01')
  assert.equal(wrap(txs.slice(4)).days.calendar[0].date, '2026-01-10')
})

test('quem deixou de registar a meio não ganha dias sem gastos depois disso', () => {
  const { days } = wrap(spread(2026, [1, 2], [1, 2, 3, 12], 5))
  assert.equal(days.calendar.at(-1).date, '2026-02-12')
})

test('nos primeiros dias de um mês, o anterior continua completo', () => {
  const txs = [...spread(2026, ALL.slice(0, 11), [1, 8, 15, 22], (m) => 100 - m), tx('2026-12-01', 1)]
  const { peaks } = wrap(txs, { now: new Date(2026, 11, 2) })
  assert.deepEqual(peaks.light, { month: 11, amount: 356 })
})

test('mês mais caro com a categoria que o fez subir; o mês a decorrer nunca é o mais leve', () => {
  const txs = [...spread(2026, ALL, [3, 10, 17, 24], 25, 'food', 'Compras'), ...ALL.map((m) => tx(iso(2026, m, 5), 300, 'home', 'Renda')), tx('2026-08-12', 280, 'fun', 'Férias')]
  const partial = txs.filter((t) => t.occurred_on < '2026-12-04')
  const { peaks } = wrap(partial, { now: new Date(2026, 11, 20) })
  assert.deepEqual(peaks.top, { month: 8, amount: 680, reason: { name: 'Lazer', amount: 280 } })
  assert.equal(peaks.light.month, 1)
})

test('dia da semana: média por dia que passou, não o total', () => {
  // 10 € em cada sábado e 1 € nos outros dias, de janeiro a março.
  const txs = [1, 2, 3].flatMap((m) => Array.from({ length: new Date(2026, m, 0).getDate() }, (_, i) => tx(iso(2026, m, i + 1), new Date(2026, m - 1, i + 1).getDay() === 6 ? 10 : 1)))
  const { week } = wrap(txs, { now: new Date(2027, 0, 5) })
  assert.deepEqual(week.top, { weekday: 6, average: 10 })
  assert.equal(week.averages.length, 7)
  assert.equal(week.low.average, 1)
})

test('o dia do mês em que metade do dinheiro já saiu', () => {
  // 60 € a dia 4 e 20 € a dias 12, 20 e 28: metade fica para trás logo no dia 4.
  const txs = [...spread(2026, ALL, [4], 61, 'home', 'Renda'), ...spread(2026, ALL, [12, 20, 28], 20, 'food', 'Compras')]
  const { rhythm } = wrap(txs)
  assert.equal(rhythm.half, 4)
  assert.equal(rhythm.months, 11)
  assert.equal(rhythm.curve.length, 31)
  assert.equal(rhythm.curve.at(-1), 1)
  assert.equal(wrap(txs.filter((t) => t.occurred_on >= '2026-10-01')).rhythm, null)
})

test('repetidos: a mesma nota com acentos e maiúsculas diferentes é a mesma', () => {
  const txs = [tx('2026-01-01', 1, 'food', 'Café'), tx('2026-01-02', 1, 'food', 'cafe'), tx('2026-01-03', 1, 'food', ' Café '), tx('2026-01-04', 2, 'food', null)]
  const { repeats } = wrap(txs)
  assert.deepEqual(repeats, [{ name: 'Café', count: 3, total: 3 }])
})

test('o ano medido numa coisa pequena usa o preço médio de quem o vê', () => {
  const txs = [...spread(2026, ALL, [1, 11, 21], 1.5, 'food', 'Bolo'), ...spread(2026, ALL, [2, 12, 22], 300, 'home', 'Renda')]
  const { unit, days } = wrap(txs, { now: new Date(2027, 0, 5) })
  assert.equal(unit.name, 'Bolo')
  assert.equal(unit.price, 1.5)
  assert.equal(unit.units, (36 * 1.5 + 36 * 300) / 1.5)
  assert.equal(unit.perDay, Math.round(unit.units / days.count))
})

test('uma compra devolvida não é a maior do ano, e a poupança não é uma compra', () => {
  const laptop = tx('2026-06-01', 900, 'fun', 'Portátil')
  const back = { ...income('2026-06-10', 900), refund_category_id: 'fun', refund_of_transaction_id: laptop.id }
  const raw = [laptop, back, tx('2026-07-01', 2000, 'save', 'Pôr de lado'), ...spread(2026, ALL, [1, 2, 3, 4], (m, d) => m + d, 'food', 'Compras')]
  const { extremes, ranking, totals } = wrap(adjustTransactions(raw, [], { categories, from: '2025-01-01', to: '2027-01-01' }))
  assert.deepEqual(extremes.biggest, { name: 'Compras', amount: 16, date: '2026-12-04' })
  assert.deepEqual(extremes.smallest, { name: 'Compras', amount: 2, date: '2026-01-01' })
  assert.equal(extremes.times, 8)
  assert.deepEqual(ranking.map((c) => c.name), ['Alimentação'])
  assert.equal(totals.savings, 2000)
})

test('um registo dividido em partes conta como um', () => {
  const txs = [tx('2026-01-01', 5, 'food', 'Pão', { group_id: 'g' }), tx('2026-01-01', 9, 'home', 'Pilhas', { group_id: 'g' }), tx('2026-01-02', 1)]
  assert.equal(wrap(txs).records, 2)
})

test('amigos: o que adiantaste este ano, o que voltou e com quem foi mais', () => {
  const entry = (id, friend, kind, amount, date, extra) => ({ id, friend_id: friend, kind, amount, occurred_on: date, created_at: `${date}T10:00:00Z`, status: 'confirmed', ...extra })
  const entries = [
    entry('a', 'ana', 'paid_for_them', 10, '2026-02-01'),
    entry('b', 'ana', 'paid_for_them', 20, '2026-03-01'),
    entry('c', 'ana', 'repaid_to_me', 25, '2026-04-01'),
    entry('d', 'rui', 'paid_for_me', 7, '2026-05-01'),
    entry('e', 'rui', 'paid_for_them', 99, '2025-05-01'),
    entry('f', 'eva', 'paid_for_them', 50, '2026-01-01', { is_opening: true }),
  ]
  const { friends } = wrap([], { entries, friendNames: new Map([['ana', 'Ana'], ['rui', 'Rui']]) })
  assert.deepEqual(friends, { people: [{ name: 'Ana', count: 2 }, { name: 'Rui', count: 1 }], advanced: 30, advancedTo: ['Ana'], back: 25, paidForMe: 7 })
})

test('contra o ano anterior: só meses completos nos dois, e o de agora com os mesmos dias', () => {
  const days = [1, 8, 15, 22, 28]
  const txs = [
    ...spread(2025, [9, 10, 11, 12], days, 10, 'food'),
    ...spread(2026, ALL.slice(0, 11), days, 10, 'food'),
    ...spread(2026, [10, 11], [5], 60, 'fun'),
    ...spread(2026, [12], [1, 8, 15, 22], 10, 'food'),
  ]
  const { versus } = wrap(txs)
  assert.deepEqual(versus, { before: 190, after: 310, pct: 63, from: 9, to: 12, until: '2026-12-24', months: 4, together: true, up: { name: 'Lazer', diff: 120 }, down: null })
  assert.equal(wrap(txs.filter((t) => t.occurred_on >= '2026')).versus, null)
})

test('o guaxinim do ano diz sempre porquê, com números', () => {
  const things = ['Pão', 'Cinema', 'Luz', 'Água', 'Livro', 'Jantar']
  const quiet = wrap(ALL.flatMap((m) => [3, 10, 17, 24].map((d, i) => tx(iso(2026, m, d), 20 + 5 * m, 'food', things[(m + i) % 6]))))
  assert.equal(quiet.raccoon.kind, 'quiet')
  assert.deepEqual(quiet.raccoon.vars, { n: quiet.days.quiet, days: quiet.days.count })
  const habit = wrap(spread(2026, ALL, [3, 10, 17, 24], 25, 'food', 'Compras'))
  assert.deepEqual(habit.raccoon, { kind: 'habit', vars: { n: 48, name: 'Compras' } })
  // Pôr de lado conta como gasto no Balanço, mas não é dinheiro gasto.
  const saver = wrap([...ALL.map((m) => income(iso(2026, m, 1), 1000)), ...ALL.map((m) => tx(iso(2026, m, 2), 700, 'save', 'Pôr de lado')), ...ALL.map((m) => tx(iso(2026, m, 3), 300, 'food', things[m % 6]))])
  assert.deepEqual(saver.raccoon, { kind: 'saver', vars: { pct: 70 } })
  assert.equal(wrap([tx('2026-12-01', 5)]).raccoon.kind, 'keeper')
})

test('sem registos que cheguem não há histórias; com um ano normal há todas', () => {
  assert.deepEqual(yearStories(wrap([])), [])
  assert.deepEqual(yearStories(wrap(spread(2026, [12], [1, 2, 3], 5))), [])
  const txs = [2025, 2026].flatMap((y) => [
    ...spread(y, ALL, [1, 6, 11, 16, 21], 1.2, 'food', 'Café'),
    ...spread(y, ALL, [2, 12, 22], 40, 'food', 'Supermercado'),
    ...spread(y, ALL, [5], 400, 'home', 'Renda'),
    ...spread(y, ALL, [14], (m) => m * 9, 'fun', 'Saída'),
    ...ALL.map((m) => income(iso(y, m, 1), 1000)),
  ])
  const entries = [{ id: 'a', friend_id: 'ana', kind: 'paid_for_them', amount: 10, occurred_on: '2026-02-01', created_at: '2026-02-01T10:00:00Z', status: 'confirmed' }]
  const stories = yearStories(wrap(txs, { entries, friendNames: new Map([['ana', 'Ana']]) }))
  assert.deepEqual(stories, ['intro', 'days', 'money', 'guess', 'repeats', 'unit', 'months', 'rhythm', 'week', 'extremes', 'friends', 'versus', 'raccoon', 'note'])
})

test('com quaisquer dados, nenhum número sai estragado', () => {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = (list) => list[Math.floor(random() * list.length)]
  for (let round = 0; round < 60; round += 1) {
    const txs = Array.from({ length: Math.floor(random() * 140) }, () => {
      const date = iso(pick([2025, 2026]), 1 + Math.floor(random() * 12), 1 + Math.floor(random() * 28))
      const amount = Math.round(random() * 9000) / 100 + 0.01
      return random() < 0.2 ? income(date, amount) : tx(date, amount, pick(['food', 'fun', 'home', 'save', 'lend']), pick(['Café', 'Pão', 'Cinema', null, 'Luz']))
    }).filter((t) => t.occurred_on <= '2026-12-24')
    const w = wrap(txs)
    const bad = JSON.stringify(w, (_, v) => (typeof v === 'number' && !Number.isFinite(v) ? 'ESTRAGADO' : v))
    assert.ok(!bad.includes('ESTRAGADO'), bad.slice(0, 400))
    assert.equal(w.days.quiet + w.days.calendar.filter((d) => d.spent > 0).length, w.days.count)
    assert.ok(w.days.calendar.every((d) => d.date <= '2026-12-24'))
    assert.ok(Array.isArray(yearStories(w)))
  }
})
