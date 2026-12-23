import { t } from '../i18n/index.js'
import { supabase } from './supabase'
import { createTransaction, getCurrentUserId } from './db'
import { entryCounts, entryStates, paymentCoverage } from './ledgerMath'
import { forgivenessByDebtDate } from './forgiveness'
import { owedPaymentSlices } from './owedExpenses'
import { validateName } from './names'
import { listFriendAvatars, sendFriendRequestByPhone } from './linkedDb'
import {
  phoneForStorage,
  mbwayForStorage,
  repaymentTransactionType,
  checkRepaymentInput,
  hasOpenBalance,
  repaymentNote,
  friendNameError,
  phoneForProfile,
  requestLinkFailure,
} from './friendsLogic'

// Amigos + saldo. A view `friend_balances` não tem linha para amigos sem
// movimentos, por isso o saldo assume 0 quando falta (em vez de um join que
// os esconderia). A foto só existe para quem está "connected" — falha
// silenciosamente (sem foto) se o pedido da foto falhar, para não bloquear a
// lista por causa de um extra.
//
// Ordem sempre alfabética pelo nome (pedido explícito do Francisco): o
// `.order('name')` do Postgres é só um primeiro corte (colação do servidor,
// pode não coincidir com acentos em português); o `.sort` final com
// `localeCompare('pt')` é que garante a ordem certa e vale para todo quem
// chama esta função, sem cada ecrã ter de repetir o sort.
export async function listFriendsWithBalance() {
  const [friendsRes, balancesRes, avatars] = await Promise.all([
    supabase.from('friends').select('*').order('name'),
    supabase.from('friend_balances').select('friend_id, balance'),
    listFriendAvatars().catch(() => new Map()),
  ])
  if (friendsRes.error) throw friendsRes.error
  if (balancesRes.error) throw balancesRes.error

  // friends.* inclui status e linked_user_id.
  const balances = new Map(balancesRes.data.map((b) => [b.friend_id, Number(b.balance)]))
  return friendsRes.data
    .map((f) => ({
      ...f,
      balance: balances.get(f.id) ?? 0,
      avatarPath: avatars.get(f.id) ?? null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt'))
}

// Os nomes são únicos por utilizador (sem acentos nem maiúsculas); a
// validação é feita aqui contra a lista atual, como nas contas/categorias.
async function validateFriendName(rawName, selfId = null) {
  const { data, error } = await supabase.from('friends').select('id, name')
  if (error) throw error
  const { name, error: nameError } = validateName(rawName, data, selfId)
  if (nameError) throw new Error(friendNameError(nameError))
  return name
}

// Com `requestLink` e telefone guardado, envia logo o pedido de ligação. Se o
// pedido falhar o amigo mantém-se e o erro começa por 'Amigo criado, mas '.
export async function createFriend({ name, phone, requestLink = false }) {
  const ownerId = await getCurrentUserId()
  const validName = await validateFriendName(name)

  const { data, error } = await supabase
    .from('friends')
    .insert({ owner_id: ownerId, name: validName, phone: phoneForStorage(phone) })
    .select()
    .single()
  if (error) throw error
  if (requestLink && data.phone) {
    try {
      await sendFriendRequestByPhone(data.id)
    } catch (err) {
      throw requestLinkFailure(err)
    }
  }
  return data
}

export async function updateFriend({ id, name, phone }) {
  const validName = await validateFriendName(name, id)

  const { data, error } = await supabase
    .from('friends')
    .update({ name: validName, phone: phoneForStorage(phone) })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return data
}

// Só se apaga quem não deve nada nem tem nada a receber: apagar com saldo
// faria desaparecer (em cascata) o histórico de uma dívida ainda em aberto.
export async function deleteFriend(id) {
  const { data, error: balanceError } = await supabase
    .from('friend_balances')
    .select('balance')
    .eq('friend_id', id)
    .maybeSingle()
  if (balanceError) throw balanceError
  if (hasOpenBalance(data?.balance)) {
    throw new Error(t('fdb.onlyEven'))
  }

  const { error } = await supabase.from('friends').delete().eq('id', id)
  if (error) throw error
}

// select('*') inclui status, mirror_id, created_by, decline_note,
// cancel_requested_by e is_opening dos movimentos ligados.
export async function listEntries(friendId) {
  const { data, error } = await supabase
    .from('ledger_entries')
    .select('*')
    .eq('friend_id', friendId)
    .order('occurred_on', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

// Um movimento + o amigo a que pertence, para o modal de detalhe em Registo
// mostrar as mesmas ações (aceitar/contestar/cancelar/apagar) que já existem
// na página do amigo, sem duplicar essa lógica.
export async function getLedgerEntry(id) {
  const { data: entry, error } = await supabase.from('ledger_entries').select('*').eq('id', id).single()
  if (error) throw error
  const { data: friend, error: friendError } = await supabase
    .from('friends')
    .select('*')
    .eq('id', entry.friend_id)
    .single()
  if (friendError) throw friendError
  return { entry, friend }
}

async function insertEntry(fields) {
  const userId = await getCurrentUserId()
  const { data, error } = await supabase
    .from('ledger_entries')
    .insert({ user_id: userId, ...fields })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function createExpense({ friendId, kind, amount, note, occurredOn, dueOn, transactionId, categoryId, isLoan = false }) {
  return insertEntry({
    // Dinheiro que um amigo te emprestou (não é consumo teu): ver migração 20261206050000.
    ...(isLoan && kind === 'paid_for_me' ? { is_loan: true } : {}),
    // Categoria só nos "ele pagou por mim" (é o teu gasto); nos outros não existe.
    ...(categoryId && kind === 'paid_for_me' ? { category_id: categoryId } : {}),
    friend_id: friendId,
    kind,
    amount,
    note: note || null,
    occurred_on: occurredOn,
    due_on: dueOn || null,
    transaction_id: transactionId || null,
  })
}

// Devolução via banco: cria primeiro a transação na conta e só depois o
// movimento que a referencia; se o movimento falhar apaga a transação, para
// não ficar dinheiro "movido" na conta sem registo no conta-corrente
// (mesmo padrão de addDebtPayment). Com dinheiro vivo ou compensação não há
// movimento bancário, por isso conta e categoria são ignoradas.
export async function createRepayment({
  friendId,
  kind,
  amount,
  note,
  occurredOn,
  settlement,
  accountId,
  categoryId,
  isForgiveness = false,
  targetEntryId = null,
}) {
  checkRepaymentInput({ settlement, accountId, categoryId })

  let transaction = null
  if (settlement === 'bank') {
    transaction = await createTransaction({
      amount,
      type: repaymentTransactionType(kind),
      accountId,
      categoryId,
      occurredOn,
      note: repaymentNote(note),
    })
  }

  try {
    return await insertEntry({
      friend_id: friendId,
      kind,
      amount,
      note: note || null,
      occurred_on: occurredOn,
      settlement,
      transaction_id: transaction?.id ?? null,
      // Só se envia quando é verdade: assim, sem a coluna, o resto continua a gravar.
      ...(isForgiveness ? { is_forgiveness: true } : {}),
      // Dívida que este pagamento paga primeiro (sem escolha, paga as mais antigas).
      ...(targetEntryId ? { target_entry_id: targetEntryId } : {}),
    })
  } catch (err) {
    if (transaction) {
      const { error: cleanupError } = await supabase.from('transactions').delete().eq('id', transaction.id)
      if (cleanupError) {
        throw new Error(
          `${err.message} (e a transação ${transaction.id} ficou órfã: ${cleanupError.message})`,
        )
      }
    }
    throw err
  }
}

// Todos os movimentos dos amigos dados, página a página: o servidor devolve no
// máximo 1000 linhas por pedido e um corte calado estragava a ordem das dívidas.
async function listAllEntriesOf(friendIds, columns) {
  const out = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from('ledger_entries')
      .select(columns)
      .in('friend_id', friendIds)
      .order('id')
      .range(from, from + 999)
    if (error) throw error
    out.push(...data)
    if (data.length < 1000) return out
  }
}

// Todas as linhas de uma consulta, página a página (o servidor devolve no máximo 1000 por
// pedido): `build(from, to)` devolve a consulta já com ordem estável, p. ex.
// (a, b) => supabase.from('t').select('x').order('id').range(a, b).
async function fetchAllRows(build) {
  const out = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999)
    if (error) throw error
    out.push(...data)
    if (data.length < 1000) return out
  }
}

// Diz que dívida um pagamento paga primeiro (null = as mais antigas). Função do servidor
// porque, com um amigo ligado, o movimento é partilhado e não se edita direto.
export async function setEntryTarget(entryId, targetId) {
  const { error } = await supabase.rpc('set_ledger_entry_target', { p_entry_id: entryId, p_target_id: targetId || null })
  if (error) throw error
}

// Marca um acerto sem dinheiro como PERDÃO nas duas pontas do movimento (com um amigo ligado o
// movimento é partilhado e não se edita direto): perdoar o que te devem conta como gasto teu.
export async function setEntryForgiveness(entryId) {
  const { error } = await supabase.rpc('set_ledger_entry_forgiveness', { p_entry_id: entryId })
  if (error) throw error
}

// Escolhe (ou limpa, com null) a categoria de um "ele pagou por mim". É uma função do
// servidor porque, com um amigo ligado, o movimento é partilhado e não se edita direto.
export async function setEntryCategory(entryId, categoryId) {
  const { error } = await supabase.rpc('set_ledger_entry_category', { p_entry_id: entryId, p_category_id: categoryId || null })
  if (error) throw error
}

// O que pagaste a amigos por dívidas "ele pagou por mim", com o pagamento em [from, to)
// (datas ISO): é o consumo teu que conta nos Gastos desse mês (lib/owedExpenses.js).
// Se falhar, lança o erro: o Balanço avisa que os valores podem estar incompletos.
export async function listOwedExpensesInRange({ from, to }) {
  const owed = await fetchAllRows((a, b) =>
    supabase.from('ledger_entries').select('id, friend_id').eq('kind', 'paid_for_me').order('id').range(a, b),
  )
  if (!owed.length) return []
  const friendIds = [...new Set(owed.map((e) => e.friend_id))]
  const data = await listAllEntriesOf(friendIds, 'id, friend_id, kind, amount, note, occurred_on, created_at, category_id, is_loan, is_forgiveness, target_entry_id, status, user_id, created_by, cancel_requested_by')
  const out = []
  for (const id of friendIds) {
    out.push(...owedPaymentSlices(data.filter((e) => e.friend_id === id && entryCounts(e))))
  }
  return out.filter((s) => s.paidOn >= from && s.paidOn < to)
}

// Dívidas perdoadas cujo registo da dívida cai em [from, to) (datas ISO): contam
// nos totais desse mês como gasto (perdoaste) ou ganho (perdoaram-te), no dia
// da dívida (lib/forgiveness.js). Se falhar, lança o erro: o Balanço avisa que os valores
// podem estar incompletos.
export async function listForgivenessInRange({ from, to }) {
  const forgiven = await fetchAllRows((a, b) =>
    supabase
      .from('ledger_entries')
      .select('id, friend_id, status, user_id, created_by, cancel_requested_by')
      .eq('is_forgiveness', true)
      .order('id')
      .range(a, b),
  )
  if (!forgiven.length) return []
  const friendIds = [...new Set(forgiven.filter(entryCounts).map((e) => e.friend_id))]
  if (friendIds.length === 0) return []
  const data = await listAllEntriesOf(friendIds, 'id, friend_id, kind, amount, note, occurred_on, created_at, is_forgiveness, target_entry_id, status, user_id, created_by, cancel_requested_by')
  const out = []
  for (const id of friendIds) {
    out.push(...forgivenessByDebtDate(data.filter((e) => e.friend_id === id && entryCounts(e))))
  }
  return out.filter((e) => e.occurred_on >= from && e.occurred_on < to)
}

// Quantas partes tem o registo dividido a que a transação pertence (0 se não
// for parte de nenhum), para avisar antes de apagar uma dívida na ficha do amigo.
export async function countGroupParts(transactionId, entryAmount) {
  if (!transactionId) return 0
  const { data: tx, error } = await supabase.from('transactions').select('group_id, amount').eq('id', transactionId).maybeSingle()
  if (error || !tx?.group_id) return 0
  // A ficha só apaga a transação se o valor for igual ao do movimento (deleteEntry).
  if (Math.round(Number(tx.amount) * 100) !== Math.round(Number(entryAmount) * 100)) return 0
  const { count, error: countError } = await supabase
    .from('transactions')
    .select('id', { count: 'exact', head: true })
    .eq('group_id', tx.group_id)
  return countError ? 0 : (count ?? 0)
}

// Apaga primeiro a transação (se existir) e só depois o movimento, para que uma falha a meio
// nunca deixe o movimento desaparecido com a transação ainda na conta (o inverso do que fazia
// antes: apagar o movimento primeiro arriscava perder a única referência à transação a apagar
// se o segundo delete falhasse). A FK é on delete set null, não em cascata, por isso é explícito.
//
// O teste já não é `settlement === 'bank'`: se há `transaction_id`, houve dinheiro a mover-se numa
// conta, qualquer que seja o settlement. O `settlement` só é preenchido por `createRepayment`/
// `createLinkedEntry` — o "Paguei eu" do NewExpenseSheet cria a transação e chama `createExpense`,
// que o deixa a NULL. Com o teste antigo, apagar essa dívida deixava a transação órfã na conta (FK
// a NULL, invisível no conta-corrente) e recriá-la somava um segundo gasto igual: foi assim que um
// empréstimo de 4.490€ passou a pesar 8.980€ no património.
//
// Mas não basta "tem transação, apaga": num gasto dividido por várias pessoas, TODAS as entradas
// apontam para a MESMA transação (QuickEntryForm passa o mesmo `transactionId` a cada parte). Aí a
// transação é do gasto todo e não pode ir embora com a parte de um amigo só — por isso só se apaga
// quando esta entrada é a última a referenciá-la. Com mais partes, sai só a entrada.
// `keepAsCategoryId`: se a dívida era uma parte de um registo dividido, em vez de apagar a
// parte da conta (o total do registo deixava de bater com o banco) passa-a a gasto teu nessa
// categoria.
export async function deleteEntry(entry, { keepAsCategoryId } = {}) {
  let deleteTransactionToo = false
  if (entry.transaction_id) {
    const { count, error: countError } = await supabase
      .from('ledger_entries')
      .select('id', { count: 'exact', head: true })
      .eq('transaction_id', entry.transaction_id)
      .neq('id', entry.id)
    if (countError) throw countError
    deleteTransactionToo = (count ?? 0) === 0
    if (deleteTransactionToo) {
      // Divisão com um só amigo: a transação é o gasto TODO (a tua parte
      // incluída). Só vai embora se for do mesmo valor que esta entrada
      // (empréstimo/devolução inteiro); senão só sai a entrada.
      const { data: tx, error: txReadError } = await supabase
        .from('transactions')
        .select('amount')
        .eq('id', entry.transaction_id)
        .maybeSingle()
      if (txReadError) throw txReadError
      deleteTransactionToo = Boolean(tx) && Math.round(Number(tx.amount) * 100) === Math.round(Number(entry.amount) * 100)
    }
  }

  if (deleteTransactionToo && keepAsCategoryId) {
    const { error: keepError } = await supabase
      .from('transactions')
      .update({ category_id: keepAsCategoryId })
      .eq('id', entry.transaction_id)
    if (keepError) throw keepError
  } else if (deleteTransactionToo) {
    const { error: txError } = await supabase.from('transactions').delete().eq('id', entry.transaction_id)
    if (txError) throw txError
  }

  const { error } = await supabase.from('ledger_entries').delete().eq('id', entry.id)
  if (error) throw error
}

// Movimento (de um amigo) ligado a uma transação, se existir — para avisar antes de
// editar/apagar a transação em Registo que isso também mexe no conta-corrente.
export async function getLedgerEntryForTransaction(transactionId) {
  const map = await getLedgerEntriesForTransactions([transactionId])
  return map.get(transactionId) ?? null
}

// Versão em lote, para uma página inteira de Registo de uma vez (1 pedido, não 1 por linha).
export async function getLedgerEntriesForTransactions(transactionIds) {
  const ids = transactionIds.filter(Boolean)
  if (ids.length === 0) return new Map()

  const { data, error } = await supabase
    .from('ledger_entries')
    .select('transaction_id, friend_id, status, mirror_id, kind, is_loan')
    .in('transaction_id', ids)
  if (error) throw error
  if (data.length === 0) return new Map()

  const friendIds = [...new Set(data.map((d) => d.friend_id))]
  const { data: friends, error: friendsError } = await supabase.from('friends').select('id, name').in('id', friendIds)
  if (friendsError) throw friendsError
  const names = new Map(friends.map((f) => [f.id, f.name]))

  return new Map(data.map((d) => [d.transaction_id, { ...d, friendName: names.get(d.friend_id) ?? 'um amigo' }]))
}

// Estado de cada dívida ligada às transações da página do Registo: para cada
// transação, a lista de pessoas com quanto falta pagar ("Ana deve 6,20 €") ou
// se já está tudo pago. Usa o histórico inteiro de cada pessoa, porque um
// pagamento cobre as dívidas mais antigas primeiro (`entryStates`).
// Map(id da transação -> [{ friendId, friendName, kind, amount, left, settled }]).
export async function getDebtStatesForTransactions(transactionIds) {
  const ids = [...new Set(transactionIds.filter(Boolean))]
  if (ids.length === 0) return new Map()
  const links = []
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase
      .from('ledger_entries')
      .select('id, transaction_id, friend_id, kind, amount, status, user_id, created_by, cancel_requested_by')
      .in('transaction_id', ids.slice(i, i + 100))
    if (error) throw error
    links.push(...data.filter(entryCounts))
  }
  if (links.length === 0) return new Map()

  const friendIds = [...new Set(links.map((l) => l.friend_id))]
  const [all, { data: friends, error: friendsError }] = await Promise.all([
    listAllEntriesOf(friendIds, 'id, friend_id, kind, amount, note, transaction_id, status, occurred_on, created_at, is_forgiveness, is_loan, target_entry_id, user_id, created_by, cancel_requested_by'),
    supabase.from('friends').select('id, name').in('id', friendIds),
  ])
  if (friendsError) throw friendsError
  const names = new Map(friends.map((f) => [f.id, f.name]))
  const statesByFriend = new Map(
    friendIds.map((id) => [id, entryStates(all.filter((e) => e.friend_id === id))]),
  )
  const coverageByFriend = new Map(
    friendIds.map((id) => [id, paymentCoverage(all.filter((e) => e.friend_id === id))]),
  )

  const out = new Map()
  for (const l of links) {
    const list = out.get(l.transaction_id) ?? []
    const friendName = names.get(l.friend_id) ?? t('fl.aFriend')
    if (l.kind === 'repaid_to_me' || l.kind === 'repaid_to_them') {
      // Pagamento: diz que dívidas cobriu (nada, se só perdoou ou ficou a mais).
      const covers = coverageByFriend.get(l.friend_id)?.get(l.id) ?? []
      if (covers.length === 0) continue
      list.push({ friendId: l.friend_id, friendName, kind: l.kind, amount: Number(l.amount), covers })
    } else {
      const state = statesByFriend.get(l.friend_id)?.get(l.id)
      if (!state) continue
      list.push({ friendId: l.friend_id, friendName, kind: l.kind, amount: state.total, left: state.left, settled: state.settled, forgiven: state.forgiven })
    }
    out.set(l.transaction_id, list)
  }
  return out
}

// Todos os movimentos de amigos ligados a estas transações que contam para o
// saldo (para o detalhe "Emprestado / Recebido de volta" do Balanço): uma
// transação dividida com dois amigos dá duas linhas.
export async function listLedgerLinksForTransactions(transactionIds) {
  const ids = [...new Set(transactionIds.filter(Boolean))]
  const out = []
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase
      .from('ledger_entries')
      .select('id, transaction_id, friend_id, kind, amount, status, user_id, created_by, cancel_requested_by')
      .in('transaction_id', ids.slice(i, i + 100))
    if (error) throw error
    out.push(...data.filter(entryCounts))
  }
  return out
}

// Tipo do movimento a que cada transação de empréstimo está ligada ("paid_for_them",
// "repaid_to_me", "repaid_to_them"): Map(id da transação -> kind).
export async function listLendingKinds(transactionIds) {
  const links = await listLedgerLinksForTransactions(transactionIds)
  return new Map(links.map((l) => [l.transaction_id, l.kind]))
}

// Parte dos amigos nas despesas divididas: soma, por transação, dos movimentos "paguei por
// ele" ligados a ela que contam para o saldo. Map(id da transação -> euros).
export async function listFriendSharesByTransaction(transactionIds) {
  const ids = [...new Set(transactionIds.filter(Boolean))]
  const shares = new Map()
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase
      .from('ledger_entries')
      .select('transaction_id, amount, kind, status, user_id, created_by, cancel_requested_by')
      .eq('kind', 'paid_for_them')
      .in('transaction_id', ids.slice(i, i + 100))
    if (error) throw error
    for (const e of data) {
      if (!entryCounts(e)) continue
      shares.set(e.transaction_id, Math.round(((shares.get(e.transaction_id) ?? 0) + Number(e.amount)) * 100) / 100)
    }
  }
  return shares
}

export async function getMyMbwayPhone() {
  const userId = await getCurrentUserId()
  const { data, error } = await supabase
    .from('profiles')
    .select('mbway_phone')
    .eq('id', userId)
    .maybeSingle()
  if (error) throw error
  return data?.mbway_phone ?? null
}

// Upsert: garante que funciona mesmo que a linha de perfil ainda não exista.
export async function saveMbwayPhone(phone) {
  const userId = await getCurrentUserId()
  const { error } = await supabase
    .from('profiles')
    .upsert({ id: userId, mbway_phone: mbwayForStorage(phone) })
  if (error) throw error
}

export async function getMyPhone() {
  const userId = await getCurrentUserId()
  const { data, error } = await supabase
    .from('profiles')
    .select('phone')
    .eq('id', userId)
    .maybeSingle()
  if (error) throw error
  return data?.phone ?? null
}

export async function saveMyPhone(raw) {
  const userId = await getCurrentUserId()
  const { error } = await supabase
    .from('profiles')
    .upsert({ id: userId, phone: phoneForProfile(raw) })
  if (error) throw error
}

