import { t } from '../i18n/index.js'
import { supabase } from './supabase'
import { getCurrentUserId } from './db'
import { entryCounts } from './ledgerMath'
import { validateName } from './names'
import { othersShare } from './entryRelease'
import { listFriendAvatars, sendFriendRequestByPhone } from './linkedDb'
import {
  phoneForStorage,
  mbwayForStorage,
  hasOpenBalance,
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

// Grava um movimento com um amigo e tudo o que vem com ele, numa só chamada: ou fica tudo, ou não fica
// nada (função save_friend_entry, migração 20261222110000). `id`: ver lib/saveOnce.js.
//  - `accountId`/`categoryId`: a conta de onde saiu ou onde entrou o dinheiro; sem eles nenhuma mexe;
//  - `transactionId`: a compra já está na conta e isto é só a parte do amigo;
//  - `spendingCategoryId`: só em "ele pagou por mim", a categoria do teu gasto;
//  - `targetId`: a dívida que uma devolução paga primeiro (sem ela, as mais antigas);
//  - `gift` { amount, category_id, note }: o que veio a mais e ficou para quem recebeu, na mesma conta;
//  - `forgive` { amount, note, target_id }: o que faltou e ficou perdoado;
//  - `replacesId`: o movimento contestado que este substitui.
// Com um amigo ligado o movimento é partilhado e fica à espera da resposta dele.
export async function saveFriendEntry(entry) {
  const { error } = await supabase.rpc('save_friend_entry', {
    p_id: entry.id,
    p_friend_id: entry.friendId,
    p_kind: entry.kind,
    p_amount: entry.amount,
    p_note: entry.note,
    p_occurred_on: entry.occurredOn,
    p_due_on: entry.dueOn || null,
    p_settlement: entry.settlement,
    p_account_id: entry.accountId,
    p_category_id: entry.categoryId,
    p_transaction_id: entry.transactionId,
    p_is_loan: entry.isLoan,
    p_spending_category_id: entry.spendingCategoryId,
    p_target_id: entry.targetId,
    p_is_forgiveness: entry.isForgiveness,
    p_gift: entry.gift,
    p_forgive: entry.forgive,
    p_replaces: entry.replacesId,
  })
  if (error) throw error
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

// Escolhe (ou limpa, com null) a categoria de um "ele pagou por mim". É uma função do
// servidor porque, com um amigo ligado, o movimento é partilhado e não se edita direto.
export async function setEntryCategory(entryId, categoryId) {
  const { error } = await supabase.rpc('set_ledger_entry_category', { p_entry_id: entryId, p_category_id: categoryId || null })
  if (error) throw error
}

// Todos os teus movimentos de amigos, numa só leitura: partes nas despesas divididas, dívidas de cada
// registo, perdões e pagamentos calculam-se a partir daqui (lib/ledgerViews.js).
export async function listAllEntries() {
  return fetchAllRows((a, b) =>
    supabase
      .from('ledger_entries')
      .select(
        'id, friend_id, kind, amount, note, transaction_id, category_id, occurred_on, created_at, status, mirror_id, target_entry_id, is_loan, is_forgiveness, is_opening, settlement, due_on, decline_note, user_id, created_by, cancel_requested_by',
      )
      .order('id')
      .range(a, b),
  )
}

// Map(id do amigo -> nome).
export async function listFriendNames() {
  const { data, error } = await supabase.from('friends').select('id, name')
  if (error) throw error
  return new Map(data.map((f) => [f.id, f.name]))
}

// A transação ligada a um movimento, para se dizer antes de cancelar ou apagar o que lhe acontece
// (lib/entryRelease.js): { id, amount, group_id, account_id, category_id, others, parts }. `others` é
// o que outras pessoas devem na mesma compra; `parts` as partes do registo dividido, esta incluída.
// null se o movimento não mexeu em conta nenhuma.
export async function getEntryPurchase(entry) {
  if (!entry?.transaction_id) return null
  const [txRes, linkedRes] = await Promise.all([
    supabase
      .from('transactions')
      .select('id, amount, group_id, account_id, category_id')
      .eq('id', entry.transaction_id)
      .maybeSingle(),
    supabase
      .from('ledger_entries')
      .select('kind, status, amount')
      .eq('transaction_id', entry.transaction_id)
      .neq('id', entry.id),
  ])
  if (txRes.error) throw txRes.error
  if (linkedRes.error) throw linkedRes.error
  const tx = txRes.data
  if (!tx) return null
  let parts = []
  if (tx.group_id) {
    const { data, error } = await supabase
      .from('transactions')
      .select('id, amount, category_id')
      .eq('group_id', tx.group_id)
    if (error) throw error
    parts = data
  }
  return { ...tx, amount: Number(tx.amount), others: othersShare(linkedRes.data), parts }
}

// Apaga um movimento que não é partilhado, com o que ele tinha na conta. A transação só sai se era toda
// deste movimento; numa compra com mais pessoas ou dividida em partes fica (função delete_friend_entry).
// `keepAsCategoryId`: também fica, e passa a gasto teu nessa categoria.
export async function deleteEntry(entry, { keepAsCategoryId } = {}) {
  const { error } = await supabase.rpc('delete_friend_entry', { p_id: entry.id, p_keep_category_id: keepAsCategoryId })
  if (error) throw error
}

// Os movimentos de amigos ligados a estas transações que contam para o saldo: uma transação dividida
// com dois amigos dá duas linhas.
export async function listLedgerLinksForTransactions(transactionIds) {
  const { data, error } = await supabase
    .from('ledger_entries')
    .select('id, transaction_id, friend_id, kind, amount, status, user_id, created_by, cancel_requested_by')
    .in('transaction_id', transactionIds)
  if (error) throw error
  return data.filter(entryCounts)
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

