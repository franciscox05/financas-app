// Empréstimos com amigos ligados (auditoria 09/12/2026, A1) e categoria das devoluções (M1).
import test from 'node:test'
import assert from 'node:assert/strict'
import { loanAcceptType, resendKind } from './linkedLogic.js'
import { defaultLendingCategoryId, lendingCategories } from './repaymentInput.js'
import { owedPaymentSlices } from './owedExpenses.js'

const ME = 'b'
const OTHER = 'a'

test('loanAcceptType: o dinheiro entrou (espelho de "Emprestei-lhe") é um ganho', () => {
  assert.equal(loanAcceptType({ kind: 'paid_for_me', is_loan: true }), 'income')
})

test('loanAcceptType: emprestei (o outro registou "Emprestou-me") é um gasto, só se o par for empréstimo', () => {
  assert.equal(loanAcceptType({ kind: 'paid_for_them' }, true), 'expense')
  assert.equal(loanAcceptType({ kind: 'paid_for_them' }, false), null)
  assert.equal(loanAcceptType({ kind: 'paid_for_them' }), null)
})

test('loanAcceptType: compras pagas e devoluções não são empréstimos', () => {
  assert.equal(loanAcceptType({ kind: 'paid_for_me', is_loan: false }), null)
  assert.equal(loanAcceptType({ kind: 'paid_for_me' }, true), null)
  assert.equal(loanAcceptType({ kind: 'repaid_to_me' }, true), null)
  assert.equal(loanAcceptType({ kind: 'repaid_to_them' }), null)
  assert.equal(loanAcceptType(null), null)
})

test('resendKind: reabre a opção certa ao corrigir e reenviar', () => {
  assert.equal(resendKind({ kind: 'paid_for_them' }, true), 'lent')
  assert.equal(resendKind({ kind: 'paid_for_them' }, false), 'paid_for_them')
  assert.equal(resendKind({ kind: 'paid_for_me', is_loan: true }), 'borrowed')
  assert.equal(resendKind({ kind: 'paid_for_me' }), 'paid_for_me')
  assert.equal(resendKind({ kind: 'repaid_to_me' }, true), 'repaid_to_me')
})

const cats = [
  { id: 'outros', name: 'Outros Ganhos', type: 'income', is_lending: false },
  { id: 'dev', name: 'Devoluções', type: 'income', is_lending: true },
  { id: 'emp', name: 'Empréstimos', type: 'expense', is_lending: true },
  { id: 'og', name: 'Outros Gastos', type: 'expense', is_lending: false },
]

test('lendingCategories: só empréstimos/devoluções do tipo pedido', () => {
  assert.deepEqual(lendingCategories(cats, 'income').map((c) => c.id), ['dev'])
  assert.deepEqual(lendingCategories(cats, 'expense').map((c) => c.id), ['emp'])
  assert.deepEqual(lendingCategories(null, 'income'), [])
})

test('defaultLendingCategoryId: mantém a escolhida se for válida, senão a primeira; nunca uma normal', () => {
  assert.equal(defaultLendingCategoryId(cats, 'income'), 'dev')
  assert.equal(defaultLendingCategoryId(cats, 'income', 'dev'), 'dev')
  assert.equal(defaultLendingCategoryId(cats, 'income', 'outros'), 'dev')
  assert.equal(defaultLendingCategoryId(cats, 'expense', 'dev'), 'emp')
  assert.equal(defaultLendingCategoryId(cats.filter((c) => !c.is_lending), 'income'), '')
})

// Linhas do Tiago (ligado) depois de aceitar o empréstimo e de o devolver.
function linkedHistory(isLoan) {
  return [
    { id: 'l', kind: 'paid_for_me', is_loan: isLoan, amount: 10, occurred_on: '2026-12-09', created_at: '1', status: 'confirmed', user_id: ME, created_by: OTHER, mirror_id: 'x1' },
    { id: 'p', kind: 'repaid_to_them', amount: 10, occurred_on: '2026-12-10', created_at: '2', status: 'pending', user_id: ME, created_by: ME, mirror_id: 'x2', settlement: 'bank' },
  ]
}

test('A1: com is_loan no espelho, devolver o empréstimo não conta como consumo do amigo ligado', () => {
  assert.deepEqual(owedPaymentSlices(linkedHistory(true)), [])
})

test('A1 (antes da correção): o mesmo espelho sem is_loan contava 10 € de consumo', () => {
  const slices = owedPaymentSlices(linkedHistory(false))
  assert.equal(slices.reduce((s, x) => s + Math.round(x.amount * 100), 0), 1000)
})

test('isArchivedEntry: só cancelados e arquivados saem da lista', async () => {
  const { isArchivedEntry } = await import('./ledgerMath.js')
  assert.equal(isArchivedEntry({ status: 'cancelled' }), true)
  assert.equal(isArchivedEntry({ status: 'archived' }), true)
  for (const status of ['confirmed', 'pending', 'declined', 'cancel_requested', undefined]) {
    assert.equal(isArchivedEntry({ status }), false)
  }
})
