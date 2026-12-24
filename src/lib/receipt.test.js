import assert from 'node:assert/strict'
import test from 'node:test'
import { balanceOf } from './ledgerMath.js'
import { dayReceipt, entryReceipt, friendReceipt, monthReceipt, receiptText, recordReceipt, twoLines } from './receipt.js'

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

const signed = (v) => `${v > 0 ? '+' : ''}${plain(v)}`
const day = (txs, over = {}) => {
  const total = (type) => txs.filter((x) => x.type === type).reduce((s, x) => s + Number(x.amount), 0)
  return dayReceipt({ iso: '2026-12-10', entry: { income: total('income'), expense: total('expense'), txs }, money: signed, ...over })
}
const lunch = { type: 'expense', amount: 9.4, note: 'Almoço', occurred_time: '13:00:00', categories: { name: 'Alimentação' }, accounts: { name: 'Montepio' } }
const dinner = { type: 'income', amount: 2.3, note: null, categories: { name: 'Outros Ganhos' } }

test('dia: todos os movimentos com sinal, e as linhas somam o saldo', () => {
  const r = day([lunch, dinner])
  assert.equal(r.title, 'Quinta-feira')
  assert.equal(r.subtitle, '10 dez 2026')
  assert.deepEqual(r.lines, [
    { label: 'Almoço', detail: '13:00 · Alimentação · Montepio', value: '-9.40' },
    { label: 'Outros Ganhos', detail: '', value: '+2.30' },
  ])
  assert.deepEqual(r.sums.map((s) => s.value), ['+2.30', '-9.40'])
  assert.deepEqual(r.total, { label: 'Saldo do dia', value: '-7.10' })
})

test('dia: um só movimento, reembolso, dia cheio, valores tapados e dia vazio', () => {
  assert.deepEqual([day([lunch]).sums, day([lunch]).total], [[], { label: 'Total do dia', value: '-9.40' }])
  assert.equal(day([{ ...lunch, amount: -5 }]).total.value, '+5.00')
  const full = day(Array.from({ length: 15 }, (_, i) => ({ ...lunch, amount: 0.1 * (i + 1) })))
  assert.equal(full.lines.length, 12)
  assert.equal(sum(full.lines), Number(full.total.value))
  assert.doesNotMatch(receiptText(day([lunch, dinner], { money: () => '••••' })), /9[.,]4|2[.,]3|7[.,]1/)
  assert.equal(dayReceipt({ iso: '2026-12-10', entry: undefined }), null)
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

const categories = [{ id: 'c1', name: 'Alimentação' }, { id: 'c2', name: 'Casa' }]
const accounts = [{ id: 'a1', name: 'Montepio' }, { id: 'a2', name: 'Poupança' }]
const tx = (over = {}) => ({ id: 't1', source: 'transaction', type: 'expense', amount: 12.5, note: 'Padaria', category_id: 'c1', account_id: 'a1', occurred_on: '2026-12-20', occurred_time: '15:30:00', ...over })
const record = (over, group) => recordReceipt({ tx: tx(over), group, categories, accounts, money: plain })

test('registo: gasto e ganho dizem o quê, quando, de que conta e quanto', () => {
  const r = record()
  assert.equal(receiptText(r), 'Padaria. 20 dez 2026 · 15:30. Alimentação: 12.50. Gasto: 12.50')
  assert.equal(r.lines[0].detail, 'Montepio')
  assert.equal(record({ type: 'income', occurred_time: null, category_id: 'apagada' }).subtitle, '20 dez 2026')
  assert.equal(record({ category_id: 'apagada' }).lines[0].label, 'Sem categoria')
})

test('registo: transferência diz as duas contas', () => {
  const over = { source: 'transfer', type: 'transfer', counter_account_id: 'a2', category_id: null, note: 'Mealheiro' }
  assert.deepEqual(record(over).lines, [{ label: 'Montepio', detail: '→ Poupança', value: '12.50' }])
  assert.equal(record(over).total.label, 'Transferência')
  assert.equal(record({ ...over, type: 'expense', counts_as_expense: true, category_id: 'c2' }).lines[0].detail, '→ Poupança · Casa')
})

test('registo dividido: as partes todas, pela ordem em que foram criadas, e o total delas', () => {
  const parts = [
    tx({ id: 't2', group_id: 'g', amount: 0.2, note: null, category_id: 'c2', created_at: '2026-12-20T10:00:02' }),
    tx({ id: 't1', group_id: 'g', amount: 0.1, created_at: '2026-12-20T10:00:01', group_title: 'Continente' }),
  ]
  const r = record({ group_id: 'g', amount: 0.1 }, parts)
  assert.equal(r.title, 'Continente')
  assert.deepEqual(r.lines.map((l) => [l.label, l.detail, l.value]), [['Padaria', 'Alimentação', '0.10'], ['Casa', undefined, '0.20']])
  assert.equal(r.total.value, '0.30')
})

test('movimento de um amigo: só se contar para o saldo', () => {
  const one = (over) => entryReceipt({ entry: entry('paid_for_them', 50, '2026-12-01', { note: 'Bilhetes', ...over }), friend, viewerId: 'eu', money: plain })
  assert.equal(receiptText(one()), 'Bilhetes. 1 dez 2026. João: 50.00. Total: 50.00')
  assert.equal(one({ note: null }).title, 'emprestei-lhe')
  assert.equal(one({ status: 'cancelled' }), null)
  assert.equal(one({ status: 'pending', created_by: 'outro', user_id: 'eu' }), null)
})

test('nome comprido: passa para a segunda linha num espaço, sem perder letras', () => {
  const lines = (text, max) => twoLines(text, (s) => [...s].length <= max)
  assert.deepEqual(lines('Café', 10), ['Café'])
  assert.deepEqual(lines('Prenda para a avó (loja)', 18), ['Prenda para a avó', '(loja)'])
  assert.deepEqual(lines('Prenda para a avó (loja)', 17), ['Prenda para a avó', '(loja)'])
  assert.deepEqual(lines('Supermercado', 5), ['Super', 'mercado'])
  assert.deepEqual(lines('🎄🎁🎄🎁', 2), ['🎄🎁', '🎄🎁'])
  assert.deepEqual(lines('ab', 0), ['a', 'b'])
})
