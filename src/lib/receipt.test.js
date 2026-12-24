import assert from 'node:assert/strict'
import test from 'node:test'
import { balanceOf } from './ledgerMath.js'
import { friendReceipt, monthReceipt, receiptText } from './receipt.js'

const plain = (v) => Number(v).toFixed(2)
const sum = (rows) => rows.reduce((s, r) => s + Math.round(Number(r.value) * 100), 0) / 100
const now = new Date(2026, 11, 24)

const report = (over = {}) => ({
  month: new Date(2026, 11, 1),
  income: 1150,
  expense: 435.95,
  expenseByCategory: [{ name: 'Casa', amount: 350 }, { name: 'Alimentação', amount: 85.95 }],
  spending: [
    { type: 'expense', amount: 350, occurred_on: '2026-12-01' },
    { type: 'expense', amount: 85.95, occurred_on: '2026-12-05' },
    { type: 'income', amount: 1150, occurred_on: '2026-12-01' },
  ],
  ...over,
})

test('mês: as linhas somam os gastos e o total é o que sobrou', () => {
  const r = monthReceipt(report(), { money: plain, now })
  assert.equal(r.title, 'Dezembro de 2026')
  assert.equal(r.subtitle, '1 a 24 de dezembro')
  assert.equal(sum(r.lines), 435.95)
  assert.deepEqual(r.total, { label: 'Sobrou', value: '714.05' })
  assert.equal(r.days.length, 31)
  assert.deepEqual([r.days[0], r.days[4], r.days[5]], [35000, 8595, 0])
  assert.equal(r.stamp, null) // ainda a decorrer
})

test('mês: só o que já acabou leva carimbo; gastar a mais e mês sem ganhos', () => {
  const closed = monthReceipt(report(), { money: plain, now: new Date(2027, 0, 3) })
  assert.equal(closed.stamp, 'Fechado')
  assert.equal(closed.subtitle, '1 a 31 de dezembro')
  assert.deepEqual(monthReceipt(report({ income: 400 }), { money: plain, now }).total, { label: 'Gastei a mais', value: '35.95' })
  const noIncome = monthReceipt(report({ income: 0 }), { money: plain, now })
  assert.deepEqual(noIncome.total, { label: 'Gastos', value: '435.95' })
  assert.deepEqual(noIncome.sums, [])
  assert.equal(monthReceipt(report({ income: 0, expense: 0, expenseByCategory: [], spending: [] }), { now }), null)
})

test('mês: no dia 1 não diz "1 a 1", e uma data futura estica o período', () => {
  const subtitle = (day, spending = []) => monthReceipt(report({ spending }), { now: new Date(2026, 11, day) }).subtitle
  assert.equal(subtitle(1), '1 de dezembro')
  assert.equal(subtitle(24, [{ type: 'expense', amount: 5, occurred_on: '2026-12-28' }]), '1 a 28 de dezembro')
})

test('mês: categorias a mais juntam-se numa linha sem estragar a soma, mesmo com reembolsos', () => {
  const expenseByCategory = [...Array.from({ length: 19 }, (_, i) => ({ name: `C${i}`, amount: 0.1 * (i + 1) })), { name: 'Reembolsada', amount: -5 }]
  const expense = Math.round(expenseByCategory.reduce((s, c) => s + c.amount, 0) * 100) / 100
  const r = monthReceipt(report({ expense, expenseByCategory }), { money: plain, now })
  assert.equal(r.lines.length, 12)
  assert.equal(r.lines.at(-1).label, 'Mais 9')
  assert.equal(sum(r.lines), expense)
})

test('mês: em modo privado não sai nenhum valor', () => {
  const r = monthReceipt(report(), { money: () => '••••', showDays: false, now })
  assert.equal(r.days, null)
  assert.doesNotMatch(receiptText(r), /435|350|1150|714/)
})

let n = 0
const entry = (kind, amount, day, over = {}) => ({ id: `e${++n}`, kind, amount, occurred_on: day, created_at: `${day}T10:00:0${n % 10}`, note: null, ...over })
const friend = { name: 'João' }
const print = (entries) => friendReceipt({ friend, viewerId: 'eu', entries, money: plain, now })

test('amigo: com dívida mostra só o que falta, e soma o saldo da ficha', () => {
  const entries = [
    entry('paid_for_them', 50, '2026-12-01', { note: 'Bilhetes' }),
    entry('repaid_to_me', 20, '2026-12-03'),
    entry('paid_for_them', 15, '2026-12-09', { note: 'Sushi' }),
    entry('paid_for_them', 99, '2026-12-10', { note: 'Anulado', status: 'cancelled' }),
  ]
  const r = print(entries)
  assert.equal(r.title, 'João deve')
  assert.deepEqual(r.lines, [
    { label: 'Bilhetes', detail: '1 dez · de 50.00', value: '30.00' },
    { label: 'Sushi', detail: '9 dez', value: '15.00' },
  ])
  assert.deepEqual(r.total, { label: 'Falta pagar', value: plain(balanceOf(entries)) })
  assert.equal(r.stamp, null)
})

test('amigo: quando sou eu a dever, diz a quem', () => {
  const r = print([entry('paid_for_me', 12.5, '2026-12-01', { note: 'Gasolina' })])
  assert.equal(r.title, 'Devo a João')
  assert.equal(r.total.value, '12.50')
})

test('amigo: quites leva PAGO e só o que o último acerto pagou', () => {
  const r = print([
    entry('paid_for_them', 10, '2026-11-01', { note: 'Antigo' }),
    entry('repaid_to_me', 10, '2026-11-02'),
    entry('paid_for_them', 50, '2026-12-01', { note: 'Bilhetes' }),
    entry('paid_for_them', 5, '2026-12-02', { note: 'Café' }),
    entry('repaid_to_me', 55, '2026-12-20'),
  ])
  assert.deepEqual(r.lines.map((l) => l.label), ['Bilhetes', 'Café'])
  assert.equal(r.total.value, '55.00')
  assert.equal(r.subtitle, '20 dez 2026')
  assert.equal(r.stamp, 'Pago')
})

test('amigo: a dívida paga em duas vezes diz de quanto era', () => {
  const r = print([
    entry('paid_for_them', 50, '2026-12-01', { note: 'Bilhetes' }),
    entry('repaid_to_me', 30, '2026-12-05'),
    entry('repaid_to_me', 20, '2026-12-20'),
  ])
  assert.deepEqual(r.lines, [{ label: 'Bilhetes', detail: '1 dez · de 50.00', value: '20.00' }])
  assert.equal(r.total.value, '20.00')
})

test('amigo: perdoado ou descontado não é "Pago"; sem contas não há talão', () => {
  const debt = () => entry('paid_for_them', 10, '2026-12-01')
  assert.equal(print([debt(), entry('repaid_to_me', 10, '2026-12-02', { is_forgiveness: true, settlement: 'offset' })]).stamp, 'Quites')
  assert.equal(print([debt(), entry('paid_for_me', 10, '2026-12-02')]).stamp, 'Quites')
  assert.equal(print([]), null)
})
