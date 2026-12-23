// Textos das notificações nos idiomas da app e regras de quando avisar. Lógica pura (sem Deno nem
// Supabase), testada em src/lib/pushTexts.test.js. Nunca levam valores: aparecem no ecrã bloqueado.

// `profiles.locale` guarda o código do idioma ('pt', 'en', ...). Sem valor, ou com um idioma ainda
// sem tradução, usa português.
export function languageOf(locale) {
  return String(locale ?? '').slice(0, 2).toLowerCase() === 'en' ? 'en' : 'pt'
}

// Dia 1: resumo do mês que acabou. `month` = 'YYYY-MM' desse mês; `hasRecords` = registou alguma coisa.
export function monthlyMessage({ month, hasRecords, locale }) {
  const language = languageOf(locale)
  const name = new Date(`${month}-01T00:00:00Z`).toLocaleDateString(language === 'en' ? 'en-GB' : 'pt-PT', {
    month: 'long',
    timeZone: 'UTC',
  })
  if (!hasRecords) {
    return language === 'en'
      ? { title: 'Stingy', body: `You logged nothing in ${name}. How about starting the month with the first entry?`, url: '/' }
      : { title: 'Stingy', body: `Não registaste nada em ${name}. Que tal começar o mês com o primeiro registo?`, url: '/' }
  }
  // Sem números de propósito: o Balanço tem regras (empréstimos à parte, partes de amigos, dívidas
  // perdoadas) que o servidor não replica, e um total diferente confundia.
  const url = `/balanco?mes=${month}`
  return language === 'en'
    ? { title: `Your ${name} summary`, body: 'It’s ready. Tap to see how the month went.', url }
    : { title: `Resumo de ${name}`, body: 'Já está pronto. Toca para veres como correu o mês.', url }
}

// Prazo de uma dívida: avisa no dia a seguir e depois uma vez por semana, para não insistir todos os
// dias. As datas vêm em 'YYYY-MM-DD'.
export function isOverdueReminderDay(dueOn, today) {
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dueOn}T00:00:00Z`)) / 86400000)
  return days >= 1 && (days - 1) % 7 === 0
}

// `friends` = [{ id, name }] com uma dívida fora do prazo.
export function overdueMessage({ friends, locale }) {
  const english = languageOf(locale) === 'en'
  if (friends.length === 1) {
    return {
      title: friends[0].name,
      body: english ? 'The due date of the debt has passed. Tap to see.' : 'O prazo da dívida já passou. Toca para ver.',
      url: `/dividas/${friends[0].id}`,
    }
  }
  return {
    title: 'Stingy',
    body: english
      ? `${friends.length} friends have a debt past its due date. Tap to see.`
      : `Há ${friends.length} amigos com o prazo da dívida passado. Toca para ver.`,
    url: '/dividas',
  }
}

// Os avisos de amigos são escritos em português pela base de dados (friend_requests_push e
// ledger_entries_push). Para quem usa a app em inglês traduzem-se aqui; um texto novo que ainda não
// esteja na lista segue em português.
const TITLES_EN = {
  'Contas ligadas': 'Accounts linked',
  'Saldo anterior': 'Previous balance',
  'Novo movimento': 'New entry',
  'Movimento aceite': 'Entry accepted',
  'Movimento contestado': 'Entry disputed',
  'Pedido de anulação': 'Request to cancel',
  'Anulação aceite': 'Cancellation accepted',
  'Anulação recusada': 'Cancellation declined',
}
const BODIES_EN = [
  [/^Quer ligar contas contigo\. Toca para responder\.$/, () => 'Wants to link accounts with you. Tap to reply.'],
  [/^Aceitou o teu pedido\. Confirma que é a pessoa certa\.$/, () => 'Accepted your request. Confirm it’s the right person.'],
  [/^(.+) confirmou a ligação\. Já podem partilhar despesas\.$/s, (name) => `${name} confirmed the link. You can now share expenses.`],
  [/^(.+) aceitou o teu pedido\. Já podem partilhar despesas\.$/s, (name) => `${name} accepted your request. You can now share expenses.`],
  [/^(.+) enviou o saldo anterior para confirmares\.$/s, (name) => `${name} sent the previous balance for you to confirm.`],
  [/^(.+) registou um movimento contigo\. Toca para confirmar\.$/s, (name) => `${name} logged an entry with you. Tap to confirm.`],
  [/^(.+) aceitou o teu movimento\.$/s, (name) => `${name} accepted your entry.`],
  [/^(.+) contestou o teu movimento\.$/s, (name) => `${name} disputed your entry.`],
  [/^(.+) pediu para anular um movimento\. Toca para responder\.$/s, (name) => `${name} asked to cancel an entry. Tap to reply.`],
  [/^(.+) aceitou anular o movimento\.$/s, (name) => `${name} accepted cancelling the entry.`],
  [/^(.+) recusou anular o movimento\.$/s, (name) => `${name} declined cancelling the entry.`],
]

export function friendMessage({ title, body, locale }) {
  const name = title || 'Stingy'
  if (languageOf(locale) !== 'en') return { title: name, body }
  for (const [pattern, translate] of BODIES_EN) {
    const match = body.match(pattern)
    if (match) return { title: TITLES_EN[name] ?? name, body: translate(match[1]) }
  }
  return { title: name, body }
}
