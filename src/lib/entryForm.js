import { t } from '../i18n/index.js'
import { parseExpenseAmount } from './expenseInput.js'
import { eur } from './format.js'
import { toCents, validateParts } from './parts.js'

// O formulário do Registo por preencher. Nada vem escolhido, de propósito: um campo vazio vê-se, um que
// já vem com o valor errado passa despercebido e o movimento fica mal registado.
export const EMPTY_ENTRY = {
  type: '', // 'expense' | 'income' | 'transfer'
  amount: '',
  note: '',
  accountId: '',
  categoryId: '',
  occurredOn: '',
  otherDay: false, // "Outro dia": o dia escolhe-se no calendário
  occurredTime: '',
  timeOn: false, // a hora é opcional, mas quem abre o campo tem de o preencher
  // Transferência entre contas tuas: é sempre UM registo, que mexe nas duas contas. Se contar como
  // gasto do mês (ex.: investimentos) leva uma categoria. null = ainda não escolheu se conta.
  transferToId: '',
  countsAsExpense: null,
  // Ganho que é o reembolso de uma compra (a loja devolveu o dinheiro): desce o gasto dessa
  // categoria em vez de contar como ganho (lib/refunds.js).
  refundOn: false,
  refundCategoryId: '',
  refundOfId: '',
  // "Dividir em partes": o valor de cima é o total que saiu da conta e cada parte tem valor,
  // categoria (ou pessoa) e descrição (lib/parts.js).
  partsOn: false,
  parts: [],
}

// Só com um valor ou uma nota é que vale a pena guardar o rascunho.
export const hasContent = (entry) => entry.amount !== '' || entry.note.trim() !== ''

export const isRefundEntry = (entry) => entry.type === 'income' && entry.refundOn && !entry.partsOn

// O que falta para se poder registar: { id do campo: mensagem }, pela ordem em que os campos aparecem.
export function entryProblems(entry) {
  const { type, accountId, categoryId, transferToId, countsAsExpense, partsOn, parts } = entry
  const isTransfer = type === 'transfer'
  const value = parseExpenseAmount(entry.amount)
  const problems = {}
  const need = (ok, field, key, vars) => {
    if (!ok) problems[field] ??= t(key, vars)
  }

  need(type, 'qe-type', 'qe.err.type')
  need(value, 'qe-amount', 'qe.err.amount')
  need(entry.note.trim(), 'qe-note', 'qe.err.note')
  if (isRefundEntry(entry)) need(entry.refundCategoryId, 'qe-refund', 'qe.err.refundCategory')
  else if (!isTransfer && !partsOn) need(categoryId, 'qe-category', 'qe.err.category')
  need(accountId, 'qe-account', 'qe.err.account')
  if (isTransfer) {
    need(transferToId, 'qe-to', 'qe.err.toAccount')
    need(transferToId !== accountId, 'qe-to', 'qe.err.sameAccount')
    need(countsAsExpense !== null, 'qe-counts', 'qe.err.counts')
    if (countsAsExpense) need(categoryId, 'qe-category', 'qe.err.expenseCategory')
  }
  need(entry.occurredOn, entry.otherDay ? 'qe-date' : 'qe-day', 'qe.err.day')
  if (entry.timeOn) need(entry.occurredTime, 'qe-time', 'qe.err.time')
  if (partsOn) {
    const key = validateParts(toCents(value), parts, { type, requireNote: true })
    need(!key, 'qe-parts', key, { total: eur(value) })
  }
  return problems
}
