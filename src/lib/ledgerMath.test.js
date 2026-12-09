import test from 'node:test'
import assert from 'node:assert/strict'
import {
  balanceOfAt,
  positionsFromBalances,
  receivablesAndPayables,
  signedCents,
  balanceOf,
  describeBalance,
  suggestedRepayment,
  entryLabel,
  lifetimeTotals,
  entryCounts,
  forgivenessEntry,
  entryStates,
} from './ledgerMath.js'

test('balanceOf soma com sinal', () => {
  assert.equal(balanceOf([{ kind: 'paid_for_me', amount: 10 }, { kind: 'paid_for_them', amount: 11.5 }]), 1.5)
})
test('balanceOf evita erros de vírgula flutuante', () => {
  assert.equal(balanceOf([{ kind: 'paid_for_them', amount: 0.1 }, { kind: 'paid_for_them', amount: 0.2 }]), 0.3)
})
test('balanceOf de lista vazia é 0', () => {
  assert.equal(balanceOf([]), 0)
})
test('describeBalance', () => {
  assert.deepEqual(describeBalance(1.5), { state: 'owes_me', amount: 1.5 })
  assert.deepEqual(describeBalance(-5), { state: 'i_owe', amount: 5 })
  assert.deepEqual(describeBalance(0), { state: 'even', amount: 0 })
})
test('suggestedRepayment', () => {
  assert.deepEqual(suggestedRepayment(1.5), { kind: 'repaid_to_me', amount: 1.5 })
  assert.deepEqual(suggestedRepayment(-8.8), { kind: 'repaid_to_them', amount: 8.8 })
  assert.equal(suggestedRepayment(0), null)
})
test('entryLabel', () => {
  assert.equal(entryLabel('paid_for_them'), 'emprestei-lhe')
  assert.equal(entryLabel('paid_for_me'), 'pagou por mim')
  assert.equal(entryLabel('repaid_to_me'), 'devolveu-me')
  assert.equal(entryLabel('repaid_to_them'), 'devolvi-lhe')
})
test('lifetimeTotals soma por direção, ignorando devoluções já feitas e movimentos que não contam', () => {
  const entries = [
    { kind: 'paid_for_them', amount: 25, status: 'confirmed' },
    { kind: 'repaid_to_me', amount: 25, status: 'confirmed' },
    { kind: 'paid_for_them', amount: 10, status: 'confirmed' },
    { kind: 'paid_for_me', amount: 5, status: 'confirmed' },
    // Cancelado: nunca conta, independentemente de quem criou.
    { kind: 'paid_for_them', amount: 999, status: 'cancelled' },
    // Pendente criado pelo amigo (não por mim): ainda não conta do meu lado.
    { kind: 'paid_for_them', amount: 888, status: 'pending', created_by: 'him', user_id: 'me' },
  ]
  assert.deepEqual(lifetimeTotals(entries), { lent: 35, borrowed: 5, repaidToMe: 25, repaidToThem: 0 })
})
test('lifetimeTotals de lista vazia é tudo 0', () => {
  assert.deepEqual(lifetimeTotals([]), { lent: 0, borrowed: 0, repaidToMe: 0, repaidToThem: 0 })
})
test('entryCounts: pendente conta se eu criei, não conta se o outro criou', () => {
  const ME = 'me'
  const HIM = 'him'
  assert.equal(entryCounts({ status: 'pending', created_by: ME, user_id: ME }), true)
  assert.equal(entryCounts({ status: 'pending', created_by: HIM, user_id: ME }), false)
  assert.equal(entryCounts({ status: 'confirmed', created_by: HIM, user_id: ME }), true)
  assert.equal(entryCounts({ status: 'cancel_requested', created_by: HIM, user_id: ME }), true)
  assert.equal(entryCounts({ status: 'declined', created_by: ME, user_id: ME }), true)
  assert.equal(entryCounts({ status: 'cancelled', created_by: ME, user_id: ME }), false)
})
test('entryCounts: anulação pedida conta para quem espera resposta, não para quem pediu', () => {
  const ME = 'me'
  const HIM = 'him'
  // O outro pediu a anulação: continua a contar do meu lado até eu responder.
  assert.equal(entryCounts({ status: 'cancel_requested', cancel_requested_by: HIM, user_id: ME }), true)
  // Eu pedi a anulação: deixa de contar do meu lado já, mesmo sem resposta.
  assert.equal(entryCounts({ status: 'cancel_requested', cancel_requested_by: ME, user_id: ME }), false)
})
test('balanceOf: um gasto partilhado pendente já conta do lado de quem o criou', () => {
  const ME = 'me'
  const HIM = 'him'
  // Eu paguei por ele (100), ainda pendente de ele confirmar: já conta a meu favor.
  assert.equal(
    balanceOf([{ kind: 'paid_for_them', amount: 100, status: 'pending', created_by: ME, user_id: ME }]),
    100,
  )
  // Pedido dele (ele diz que pagou por mim), ainda pendente da minha resposta: não conta.
  assert.equal(
    balanceOf([{ kind: 'paid_for_me', amount: 100, status: 'pending', created_by: HIM, user_id: ME }]),
    0,
  )
})
test('forgivenessEntry: devolveu a mais (bilhete 12€ > dívida 9,99€), perdoa os 2,01€', () => {
  // Eu devo 9,99€; devolvo-lhe 12€ (bilhete) → passo a ter 2,01€ a meu favor.
  assert.deepEqual(forgivenessEntry('repaid_to_them', -9.99, 12), { kind: 'repaid_to_me', amount: 2.01 })
})
test('forgivenessEntry: devolveu a menos, perdoa o resto que faltava', () => {
  // Ele deve-me 9,99€; devolve-me só 5€ → continua a faltar 4,99€ (ainda a dever-me).
  assert.deepEqual(forgivenessEntry('repaid_to_me', 9.99, 5), { kind: 'repaid_to_me', amount: 4.99 })
})
test('forgivenessEntry: valor exato não sobra nada para perdoar', () => {
  assert.equal(forgivenessEntry('repaid_to_them', -9.99, 9.99), null)
})
test('signedCents tabela de sinais e kind desconhecido', () => {
  assert.equal(signedCents('paid_for_them', 1.1), 110)
  assert.equal(signedCents('paid_for_me', '2.5'), -250)
  assert.equal(signedCents('repaid_to_me', 3), -300)
  assert.equal(signedCents('repaid_to_them', 4), 400)
  assert.throws(() => signedCents('xpto', 1))
})

// Saldo de amigos no tempo e por direção — para o Património (modo Global e
// cartão "A receber / A pagar").
const atEntry = (kind, amount, occurred_on) => ({ kind, amount, occurred_on, status: 'confirmed' })

test('balanceOfAt ignora movimentos posteriores à data', () => {
  const entries = [atEntry('paid_for_them', 4490, '2025-01-01'), atEntry('repaid_to_me', 490, '2026-11-01')]
  assert.equal(balanceOfAt(entries, '2026-06-30'), 4490)
  assert.equal(balanceOfAt(entries, '2026-11-30'), 4000)
})

test('receivablesAndPayables separa as duas direções em vez de as cruzar', () => {
  const nelson = [atEntry('paid_for_them', 50, '2026-11-01')]
  const tiago = [atEntry('paid_for_me', 30, '2026-11-01')]
  const quites = [atEntry('paid_for_them', 10, '2026-11-01'), atEntry('repaid_to_me', 10, '2026-11-02')]
  const r = receivablesAndPayables([nelson, tiago, quites])
  assert.deepEqual(r, { receivable: 50, payable: 30, net: 20 })
})

test('positionsFromBalances separa a receber e a pagar a partir dos saldos por amigo', () => {
  assert.deepEqual(positionsFromBalances([50, -30, 0]), { receivable: 50, payable: 30, net: 20 })
})

test('positionsFromBalances soma em cêntimos e aceita saldos em falta', () => {
  assert.deepEqual(positionsFromBalances([0.1, 0.2, null, undefined]), { receivable: 0.3, payable: 0, net: 0.3 })
  assert.deepEqual(positionsFromBalances([]), { receivable: 0, payable: 0, net: 0 })
})

import { coveredBy, openItems } from './ledgerMath.js'

test('openItems: devoluções pagam primeiro as coisas mais antigas', () => {
  const e = (id, kind, amount, occurred_on) => ({ id, kind, amount, occurred_on, created_at: occurred_on, status: 'confirmed' })
  const entries = [
    e('cao', 'paid_for_them', '22.97', '2026-11-28'),
    e('dev', 'repaid_to_me', '22.97', '2026-11-29'),
    e('pia1', 'paid_for_them', '6.20', '2026-11-29'),
    e('pia2', 'paid_for_them', '0.70', '2026-12-01'),
  ]
  const { owesMe, iOwe } = openItems(entries)
  assert.deepEqual(owesMe.map((i) => [i.entry.id, i.left]), [['pia1', 6.2], ['pia2', 0.7]])
  assert.deepEqual(iOwe, [])
  const c = coveredBy(owesMe, 20)
  assert.deepEqual(c.lines.map((l) => [l.entry.id, l.paid]), [['pia1', 6.2], ['pia2', 0.7]])
  assert.equal(c.extra, 13.1)
})

test('openItems: pagamento parcial deixa o resto da coisa em aberto', () => {
  const e = (id, kind, amount, occurred_on) => ({ id, kind, amount, occurred_on, status: 'confirmed' })
  const { owesMe } = openItems([e('a', 'paid_for_them', '10', '2026-01-01'), e('b', 'paid_for_them', '5', '2026-01-02'), e('p', 'repaid_to_me', '12', '2026-01-03')])
  assert.deepEqual(owesMe.map((i) => [i.entry.id, i.left]), [['b', 3]])
  const c = coveredBy(owesMe, 1)
  assert.deepEqual(c.lines.map((l) => [l.entry.id, l.paid, l.left]), [['b', 1, 3]])
  assert.equal(c.extra, 0)
})

test('entryStates: devolução paga primeiro as dívidas mais antigas', () => {
  const entries = [
    { id: 'a', kind: 'paid_for_them', amount: 15.2, occurred_on: '2026-11-29', created_at: '1' },
    { id: 'b', kind: 'paid_for_them', amount: 1.65, occurred_on: '2026-12-01', created_at: '2' },
    { id: 'c', kind: 'repaid_to_me', amount: 10, occurred_on: '2026-12-02', created_at: '3' },
  ]
  const s = entryStates(entries)
  assert.deepEqual(s.get('a'), { total: 15.2, left: 5.2, paid: 10, forgiven: 0, paidOn: '2026-12-02', settled: false })
  assert.deepEqual(s.get('b'), { total: 1.65, left: 1.65, paid: 0, forgiven: 0, paidOn: null, settled: false })
  assert.equal(s.has('c'), false)
})

test('entryStates: pagamento total deixa tudo liquidado', () => {
  const entries = [
    { id: 'a', kind: 'paid_for_them', amount: 6.2, occurred_on: '2026-11-29', created_at: '1' },
    { id: 'b', kind: 'paid_for_them', amount: 0.7, occurred_on: '2026-12-01', created_at: '2' },
    { id: 'c', kind: 'repaid_to_me', amount: 6.9, occurred_on: '2026-12-01', created_at: '3' },
  ]
  const s = entryStates(entries)
  assert.equal(s.get('a').settled, true)
  assert.equal(s.get('b').settled, true)
  assert.equal(s.get('b').left, 0)
})

test('entryStates: ignora movimentos que não contam', () => {
  const s = entryStates([{ id: 'a', kind: 'paid_for_them', amount: 5, status: 'declined', created_by: 'x', user_id: 'y' }])
  assert.equal(s.size, 0)
})

import { paymentCoverage } from './ledgerMath.js'

test('paymentCoverage: o pagamento diz que dívidas cobriu, as mais antigas primeiro', () => {
  const entries = [
    { id: 'a', kind: 'paid_for_them', amount: 6.2, note: 'Capa', occurred_on: '2026-11-29', created_at: '1' },
    { id: 'b', kind: 'paid_for_them', amount: 0.7, note: 'Pia', occurred_on: '2026-12-01', created_at: '2' },
    { id: 'c', kind: 'repaid_to_me', amount: 6.9, occurred_on: '2026-12-02', created_at: '3' },
  ]
  const c = paymentCoverage(entries).get('c')
  assert.deepEqual(c.map((x) => [x.note, x.amount]), [['Capa', 6.2], ['Pia', 0.7]])
})

test('paymentCoverage: pagamento sem dívida não cobre nada', () => {
  assert.equal(paymentCoverage([{ id: 'c', kind: 'repaid_to_me', amount: 3, occurred_on: '2026-12-02', created_at: '1' }]).has('c'), false)
})

test('entryStates: dívida perdoada fica liquidada mas marcada como perdoada, não paga', () => {
  const s = entryStates([
    { id: 'd1', kind: 'paid_for_them', amount: 5, occurred_on: '2026-11-10', created_at: '1' },
    { id: 'f1', kind: 'repaid_to_me', amount: 5, occurred_on: '2026-12-06', created_at: '2', is_forgiveness: true },
  ])
  assert.deepEqual(s.get('d1'), { total: 5, left: 0, paid: 0, forgiven: 5, paidOn: null, settled: true })
})

test('pagamento com dívida escolhida paga essa primeiro e deixa a mais antiga em aberto', () => {
  const entries = [
    { id: 'old', kind: 'paid_for_them', amount: 10, note: 'Antiga', occurred_on: '2026-10-01', created_at: '1' },
    { id: 'new', kind: 'paid_for_them', amount: 4, note: 'Recente', occurred_on: '2026-11-20', created_at: '2' },
    { id: 'pay', kind: 'repaid_to_me', amount: 4, occurred_on: '2026-12-01', created_at: '3', target_entry_id: 'new' },
  ]
  const s = entryStates(entries)
  assert.equal(s.get('new').settled, true)
  assert.deepEqual([s.get('old').left, s.get('old').settled], [10, false])
  assert.deepEqual(paymentCoverage(entries).get('pay').map((c) => c.note), ['Recente'])
  assert.equal(balanceOf(entries), 10)
})

test('pagamento maior que a dívida escolhida: o resto vai para as mais antigas', () => {
  const entries = [
    { id: 'old', kind: 'paid_for_them', amount: 10, note: 'Antiga', occurred_on: '2026-10-01', created_at: '1' },
    { id: 'new', kind: 'paid_for_them', amount: 4, note: 'Recente', occurred_on: '2026-11-20', created_at: '2' },
    { id: 'pay', kind: 'repaid_to_me', amount: 7, occurred_on: '2026-12-01', created_at: '3', target_entry_id: 'new' },
  ]
  const s = entryStates(entries)
  assert.equal(s.get('new').left, 0)
  assert.equal(s.get('old').left, 7)
  assert.deepEqual(paymentCoverage(entries).get('pay').map((c) => [c.note, c.amount]), [['Recente', 4], ['Antiga', 3]])
})

test('dívida escolhida que já está paga ou não existe: cai no automático', () => {
  const entries = [
    { id: 'old', kind: 'paid_for_them', amount: 10, occurred_on: '2026-10-01', created_at: '1' },
    { id: 'pay', kind: 'repaid_to_me', amount: 3, occurred_on: '2026-12-01', created_at: '2', target_entry_id: 'inexistente' },
  ]
  assert.equal(entryStates(entries).get('old').left, 7)
})
