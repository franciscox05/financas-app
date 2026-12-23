import { t } from '../i18n/index.js'
// Lógica pura dos amigos ligados (pedidos, movimentos partilhados), separada
// da camada de dados para se poder testar sem Supabase.

// Mensagem do servidor quando o amigo já está ligado e o movimento tem de ser partilhado.
export function isSharedGuardError(err) {
  return String(err?.message ?? '').startsWith('Com um amigo ligado')
}

// Texto e tom do estado de um movimento, do ponto de vista de quem vê.
// Movimentos confirmados não precisam de rótulo.
export function entryStatusLabel(entry, viewerId) {
  switch (entry.status) {
    case 'pending':
      return entry.created_by === viewerId
        ? { text: t('lk.waitingConfirm'), tone: 'waiting' }
        : { text: t('lk.pendingConfirm'), tone: 'action' }
    case 'declined': {
      const note = String(entry.decline_note ?? '').trim()
      return { text: note ? t('lk.disputedNote', { note }) : t('lk.disputed'), tone: 'danger' }
    }
    case 'cancel_requested':
      return { text: t('lk.cancelRequested'), tone: 'waiting' }
    case 'cancelled':
      // Anulação mútua de um movimento confirmado: cancel_requested_by fica preenchido.
      if (entry.cancel_requested_by) return { text: t('lk.annulled'), tone: 'muted' }
      return { text: entry.created_by === viewerId ? t('lk.cancelledByYou') : t('lk.cancelled'), tone: 'muted' }
    case 'archived':
      return { text: t('lk.archived'), tone: 'muted' }
    default:
      return { text: '', tone: 'none' }
  }
}

// Só o destinatário (quem não criou) pode confirmar/contestar um pendente.
export function canRespond(entry, viewerId) {
  return entry.status === 'pending' && Boolean(entry.mirror_id) && entry.created_by !== viewerId
}

export function canRequestCancel(entry) {
  return entry.status === 'confirmed' && Boolean(entry.mirror_id)
}

// `request` é o último pedido que enviei a este amigo (ou null).
export function friendStateLabel(friend, request) {
  if (friend.status === 'connected') return t('lk.linked')
  if (request?.status === 'pending') return t('lk.requestSent')
  if (request?.status === 'awaiting_confirmation') return t('lk.waitingConfirm')
  if (request?.status === 'declined') return t('lk.declined')
  if (friend.status === 'invited') return t('lk.requestSent')
  return 'Local'
}

// E-mail em minúsculas e sem espaços; null se o formato não for válido.
export function normalizeEmail(raw) {
  const email = String(raw ?? '').trim().toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null
}

// Como entryStatusLabel, mas com o nome do amigo (sem nome, fica o texto genérico).
export function entryStatusText(entry, viewerId, friendName) {
  const label = entryStatusLabel(entry, viewerId)
  const name = friendName || 'o amigo'
  if (entry.status === 'pending' && entry.created_by === viewerId && friendName) {
    return { ...label, text: t('lk.waitingFor', { name }) }
  }
  if (entry.status === 'cancel_requested') {
    return entry.cancel_requested_by === viewerId
      ? { ...label, text: t('lk.cancelWaiting', { name }) }
      : { text: t('lk.wantsCancel', { name }), tone: 'action' }
  }
  return label
}

// Movimentos privados (sem espelho) ainda confirmados: base do "saldo anterior".
export function privateConfirmedEntries(entries) {
  return entries.filter((e) => !e.mirror_id && (e.status ?? 'confirmed') === 'confirmed' && !e.is_opening)
}

// Já há um saldo anterior à espera de resposta?
export function hasPendingOpening(entries) {
  return entries.some((e) => e.is_opening && e.status === 'pending')
}

// Empréstimo de dinheiro partilhado: ao aceitar, quem aceita escolhe a conta e fica com uma
// transação na categoria de empréstimos/devoluções. Devolve o tipo dessa transação: 'income'
// se o dinheiro me entrou (a minha linha é "paid_for_me" com is_loan), 'expense' se saiu de mim
// (a minha linha é "paid_for_them" e a do outro é o empréstimo: `mirrorIsLoan`); senão null.
export function loanAcceptType(entry, mirrorIsLoan = false) {
  if (entry?.kind === 'paid_for_me' && entry.is_loan) return 'income'
  if (entry?.kind === 'paid_for_them' && mirrorIsLoan) return 'expense'
  return null
}

// Nota que a folha "Devolveu" escreve por omissão (sheet.repaymentDefaultIn/Out, nas duas línguas).
const DEFAULT_REPAYMENT_NOTE = /^(Devolução (de|a)|Repayment (from|to)) /

// Nome de um movimento visto do meu lado. A nota por omissão de uma devolução diz o nome da outra
// pessoa; quando foi o amigo a registá-la esse nome é o meu, e lê-se ao contrário: "Devolução a Ana"
// aparece à Ana como "Devolução de Bruno".
export function noteForMe(entry, viewerId, friendName) {
  const theirs = Boolean(entry.mirror_id) && Boolean(entry.created_by) && entry.created_by !== viewerId
  if (!theirs || !DEFAULT_REPAYMENT_NOTE.test(entry.note ?? '')) return entry.note
  return t(entry.kind === 'repaid_to_me' ? 'sheet.repaymentDefaultIn' : 'sheet.repaymentDefaultOut', { name: friendName })
}

// Opção da folha "Nova dívida" ao corrigir e reenviar um movimento contestado.
export function resendKind(entry, mirrorIsLoan = false) {
  if (entry?.kind === 'paid_for_me' && entry.is_loan) return 'borrowed'
  if (entry?.kind === 'paid_for_them' && mirrorIsLoan) return 'lent'
  return entry?.kind
}

const cents = (value) => Math.round(Number(value) * 100)
const daysApart = (a, b) => Math.abs(new Date(`${a}T00:00:00Z`) - new Date(`${b}T00:00:00Z`)) / 86400000
const isRepayment = (entry) =>
  (entry?.kind === 'repaid_to_me' || entry?.kind === 'repaid_to_them') && !entry.is_forgiveness

// Devoluções que o amigo já registou no sentido `kind` e esperam a minha resposta: antes de registar
// outra, convém ver se é a mesma (os dois a registar contava o pagamento a dobrar).
export function theirPendingRepayments(entries, kind) {
  return entries.filter(
    (e) => isRepayment(e) && e.kind === kind && e.status === 'pending' && e.mirror_id && e.created_by && e.created_by !== e.user_id,
  )
}

// Ao aceitar uma devolução do amigo: já registei eu a mesma (sentido e valor iguais)?
//  - 'merge':   a minha ainda não foi respondida: junta-se numa só;
//  - 'contest': a minha já está confirmada (até uma semana de diferença): a dele é que está a mais.
// Com várias, a de data mais próxima. null se não houver nenhuma.
export function findDuplicateRepayment(entry, entries, viewerId) {
  if (!isRepayment(entry)) return null
  const same = entries
    .filter((e) => e.id !== entry.id && isRepayment(e) && e.kind === entry.kind && e.mirror_id && e.created_by === viewerId && cents(e.amount) === cents(entry.amount))
    .sort((a, b) => daysApart(a.occurred_on, entry.occurred_on) - daysApart(b.occurred_on, entry.occurred_on))
  const open = same.find((e) => e.status === 'pending' || e.status === 'declined')
  if (open) return { entry: open, mode: 'merge' }
  const done = same.find((e) => e.status === 'confirmed' && daysApart(e.occurred_on, entry.occurred_on) <= 7)
  return done ? { entry: done, mode: 'contest' } : null
}

// Quem pediu a anulação foi o outro? (a resposta é minha)
export function isCancelRequestForMe(entry, viewerId) {
  return entry.status === 'cancel_requested' && Boolean(entry.mirror_id) && entry.cancel_requested_by !== viewerId
}

// Pedidos recebidos que exigem ação minha: os que já aceitei e aguardam a
// confirmação do remetente (awaiting) não contam.
export function countActionableRequests(requests) {
  return requests.filter((r) => !r.awaiting).length
}

// Apagar/editar a transação de um movimento cancelled/archived não faz mal (já não
// conta para nada); pending/confirmed/cancel_requested/declined ainda são "reais"
// (declined continua a contar — é só um aviso, não reverte sozinho) e têm de ser
// geridos a partir da página do amigo, nunca apagando a transação por baixo.
export function blocksTransactionEdit(entry) {
  return ['pending', 'confirmed', 'cancel_requested', 'declined'].includes(entry?.status)
}

// Mensagem a mostrar quando blocksTransactionEdit(entry) é true.
export function transactionLinkedMessage(entry) {
  if (entry.status === 'pending') {
    return t('lk.txPending', { name: entry.friendName })
  }
  if (entry.status === 'declined') {
    return t('lk.txDeclined', { name: entry.friendName })
  }
  return t('lk.txLinked', { name: entry.friendName })
}
