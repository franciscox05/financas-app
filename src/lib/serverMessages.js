// As funções da base de dados recusam com uma mensagem em português, já escrita para a pessoa ler. Aqui
// está a mesma mensagem em inglês; {1} e {2} são os valores que a função lá pôs. O teste
// serverMessages.test.js falha se uma função nova trouxer uma mensagem que falte aqui.
const EN = {
  'A categoria tem de ser a de empréstimos/devoluções.': 'The category has to be the loans and repayments one.',
  'A tua devolução já foi respondida: recarrega a página.': 'Your repayment has already been answered: reload the page.',
  'Amigo não encontrado.': 'Friend not found.',
  'As partes têm de somar {1}.': 'The parts have to add up to {1}.',
  'Cada parte precisa de um valor maior que zero.': 'Each part needs an amount greater than zero.',
  'Categoria do reembolso inválida.': 'Invalid refund category.',
  'Categoria inválida numa das partes.': 'Invalid category in one of the parts.',
  'Categoria inválida.': 'Invalid category.',
  'Com um amigo ligado, os movimentos são partilhados e têm de ser confirmados.':
    'With a connected friend, entries are shared and have to be confirmed.',
  'Compra do reembolso inválida.': 'Invalid purchase for this refund.',
  'Conta não encontrada.': 'Account not found.',
  'Dívida inválida para este pagamento.': 'That debt cannot be paid by this payment.',
  'Enviaste muitos pedidos hoje. Tenta amanhã.': 'You sent a lot of requests today. Try again tomorrow.',
  'Escolhe a conta e a categoria.': 'Pick the account and the category.',
  'Escolhe como foi pago.': 'Pick how it was paid.',
  'Escreve primeiro o valor total.': 'Enter the total amount first.',
  'Escreve um email válido.': 'Enter a valid email.',
  'Escreve um valor maior que zero.': 'Enter an amount greater than zero.',
  'Escreve uma nota: é o nome com que o movimento fica.': 'Write a note: it is the name this entry goes by.',
  'Essa categoria é de {1}: escolhe uma de {2}.': 'That category is for {1}: pick one for {2}.',
  'Esta conta também é usada noutra app e não pode ser apagada a partir daqui.':
    'This account is also used in another app and cannot be deleted from here.',
  'Esta transação é um pagamento ou empréstimo de um amigo: a categoria tem de ser a de empréstimos/devoluções.':
    'This is a payment or loan with a friend: the category has to be the loans and repayments one.',
  'Este amigo ainda não está ligado.': 'This friend is not connected yet.',
  'Este amigo não está ligado.': 'This friend is not connected.',
  'Este amigo tem uma ligação ativa e não pode ser apagado nesta versão.':
    'This friend has an active connection and cannot be deleted: disconnect first.',
  'Este movimento está ligado a {1} na Stingy: muda o valor ou a data na ficha dele.':
    "This entry is connected to {1} on Stingy: change the amount or the date on that friend's page.",
  'Este movimento já foi respondido.': 'This entry has already been answered.',
  'Este movimento é partilhado: usa os botões do movimento.': "This entry is shared: use the entry's own buttons.",
  'Este pedido já foi respondido.': 'This request has already been answered.',
  'Este registo está ligado a {1} na Stingy: apaga-o na ficha dele.':
    "This record is connected to {1} on Stingy: delete it on that friend's page.",
  'Este registo mudou entretanto. Fecha e abre outra vez.': 'This record changed in the meantime. Close it and open it again.',
  'Estes dois movimentos não são a mesma devolução.': 'These two entries are not the same repayment.',
  'Falta a categoria de empréstimos/devoluções. Cria-a em Gestão (Categorias).':
    'The loans and repayments category is missing. Create it in Manage (Categories).',
  'Faltam as partes.': 'The parts are missing.',
  'Guarda o número de telemóvel deste amigo.': "Save this friend's phone number first.",
  'Inicia sessão para continuar.': 'Sign in to continue.',
  'Isto já tinha ficado registado.': 'This had already been saved.',
  'Já enviaste o saldo anterior. Falta a outra pessoa confirmar.':
    'You already sent the previous balance. The other person still has to confirm it.',
  'Já enviaste um pedido a este amigo.': 'You already sent this friend a request.',
  'Já estão ligados.': 'You are already connected.',
  'Movimento não encontrado.': 'Entry not found.',
  'Num ganho as partes só podem ter categorias.': 'Parts of income can only have categories.',
  'Não foi possível apagar a fotografia. Tenta outra vez.': 'Could not delete the photo. Try again.',
  'Não há nenhum pedido de anulação para este movimento.': 'There is no cancellation request for this entry.',
  'Não há saldo anterior para partilhar.': 'There is no previous balance to share.',
  'Não podes aceitar o teu próprio pedido.': 'You cannot accept your own request.',
  'Não podes enviar um pedido a ti próprio.': 'You cannot send a request to yourself.',
  'Número de telefone inválido.': 'Invalid phone number.',
  'O pedido mudou. Volta a ver quem aceitou.': 'The request changed. Check again who accepted it.',
  'O saldo anterior não se anula: lança um movimento novo.': 'The previous balance cannot be cancelled: add a new entry.',
  'O valor não pode ser menor do que a parte dos amigos ({1} €).': "The amount cannot be less than your friends' share ({1}).",
  'Operação não permitida.': 'That is not allowed.',
  'Pedido não encontrado.': 'Request not found.',
  'Registo não encontrado.': 'Record not found.',
  'Só a outra pessoa pode responder.': 'Only the other person can answer.',
  'Só podes cancelar um movimento teu que ainda esteja por confirmar.':
    'You can only cancel an entry of yours that is still waiting for confirmation.',
  'Só podes pedir a anulação de um movimento já confirmado.': 'You can only ask to cancel an entry that is already confirmed.',
  'Só podes substituir um movimento teu contestado.': 'You can only replace an entry of yours that was declined.',
  'Só um acerto sem dinheiro pode ser um perdão.': 'Only a settlement without money can be a forgiven debt.',
  'Só um ganho pode ser o reembolso de uma compra.': 'Only income can be the refund of a purchase.',
  'Só um gasto pago por um amigo tem categoria.': 'Only an expense paid by a friend has a category.',
  'Só um pagamento escolhe a dívida que paga.': 'Only a payment can choose which debt it pays.',
  'Tipo inválido.': 'Invalid type.',
  'Transação não encontrada.': 'Record not found.',
  'Uma das partes está ligada a {1} na Stingy: muda a data na ficha dele.':
    "One of the parts is connected to {1} on Stingy: change the date on that friend's page.",
  'Uma das partes está ligada a um amigo: muda-a na ficha dele.':
    "One of the parts is connected to a friend: change it on that friend's page.",
}

// Palavras que as funções põem no meio da frase.
const WORDS = { gastos: 'expenses', ganhos: 'income' }

const PATTERNS = Object.entries(EN)
  .filter(([pt]) => pt.includes('{1}'))
  .map(([pt, en]) => ({
    regex: new RegExp(`^${pt.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.+)')}$`),
    en,
  }))

export function serverMessageInEnglish(message) {
  if (EN[message]) return EN[message]
  for (const { regex, en } of PATTERNS) {
    const found = message.match(regex)
    if (found) return en.replace(/\{(\d)\}/g, (_, n) => WORDS[found[n]] ?? found[n])
  }
  return message
}
