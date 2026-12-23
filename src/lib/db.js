import { t } from '../i18n/index.js'
import { supabase } from './supabase'

// Id do utilizador autenticado, para as tabelas que guardam user_id/owner_id.
export async function getCurrentUserId() {
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  return data.user.id
}

// Contas e categorias mudam raramente mas são lidas em quase todas as páginas (Dashboard,
// Balanço, Património, Registo...) — um cache em memória evita repetir o pedido ao navegar entre
// páginas na mesma sessão. Invalidado nas funções que criam/renomeiam/apagam contas ou categorias.
let accountsCache = null
let categoriesCache = null

// Ordem manual primeiro (`sort_order`, definida em Gestão) e o nome só como
// desempate — ver migration 20261110020000_accounts_sort_order.sql.
export async function listAccounts() {
  if (accountsCache) return accountsCache
  const { data, error } = await supabase.from('accounts').select('*').order('sort_order').order('name')
  if (error) throw error
  accountsCache = data
  return data
}

export async function listCategories() {
  if (categoriesCache) return categoriesCache
  const { data, error } = await supabase.from('categories').select('*').order('name')
  if (error) throw error
  categoriesCache = data
  return data
}

// Chamado ao terminar sessão — sem isto, entrar com outra conta no mesmo dispositivo continuaria
// a ver as contas/categorias da conta anterior até à primeira alteração.
export function clearAccountsAndCategoriesCache() {
  accountsCache = null
  categoriesCache = null
}

// Os saldos das contas mudam também por ação do amigo (aceitar um movimento partilhado que
// liquida numa conta), não só pelas mutações desta aba — chamado ao chegar uma mudança ao vivo.
export function invalidateAccountsCache() {
  accountsCache = null
}

export async function listTransactions({ limit = 50 } = {}) {
  const { data, error } = await supabase
    .from('transactions')
    .select('*, accounts(name), categories!transactions_category_id_fkey(name)')
    .order('occurred_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data
}

// Paginação + filtros aplicados no servidor (não em memória), para a
// pesquisa/paginação funcionar sobre todo o histórico, não só sobre um
// bocado já carregado. `smart` vem de lib/smartSearch.js.
export async function listTransactionsPage({
  limit,
  offset,
  type,
  accountId,
  categoryId,
  smart,
}) {
  let q = supabase
    .from('transactions')
    .select('*, accounts(name), categories!transactions_category_id_fkey(name)', { count: 'exact' })

  if (type && type !== 'all') q = q.eq('type', type)
  if (accountId) q = q.eq('account_id', accountId)
  if (categoryId) q = q.eq('category_id', categoryId)

  if (smart?.dateFrom) q = q.gte('occurred_on', smart.dateFrom)
  if (smart?.dateTo) q = q.lt('occurred_on', smart.dateTo)

  if (smart?.amountOp === '>') q = q.gt('amount', smart.amountValue)
  else if (smart?.amountOp === '>=') q = q.gte('amount', smart.amountValue)
  else if (smart?.amountOp === '<') q = q.lt('amount', smart.amountValue)
  else if (smart?.amountOp === '<=') q = q.lte('amount', smart.amountValue)
  else if (smart?.amountOp === '=') q = q.eq('amount', smart.amountValue)

  for (const term of smart?.textTerms ?? []) {
    q = q.ilike('note', `%${term}%`)
  }

  // O `id` é o desempate final e tem de estar aqui: um insert em bloco (o
  // importador de CSV, via createTransactionsBulk) dá o MESMO created_at a
  // todas as linhas, e com (occurred_on, created_at) empatados a ordem entre
  // páginas não é determinada — uma linha podia aparecer duas vezes ou nunca.
  q = q
    .order('occurred_on', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id')
    .range(offset, offset + limit - 1)

  const { data, error, count } = await q
  if (error) throw error
  return { rows: data, totalCount: count }
}

// Como listTransactionsPage, mas sobre a view `movements` (transações +
// transferências entre contas), para a lista de "Transações recentes" do
// Registo mostrar tudo o que mexeu nas contas num só sítio — a transferência
// continua a não contar como Gasto/Ganho (o Balanço/Dashboard lê sempre de
// `transactions` diretamente, nunca desta view).
export async function listMovementsPage({ limit, offset, type, accountId, categoryId, smart }) {
  let q = supabase.from('movements').select('*', { count: 'exact' })

  if (type && type !== 'all') q = q.eq('type', type)
  if (accountId) q = q.or(`account_id.eq.${accountId},counter_account_id.eq.${accountId}`)
  if (categoryId) q = q.eq('category_id', categoryId)

  if (smart?.dateFrom) q = q.gte('occurred_on', smart.dateFrom)
  if (smart?.dateTo) q = q.lt('occurred_on', smart.dateTo)

  if (smart?.amountOp === '>') q = q.gt('amount', smart.amountValue)
  else if (smart?.amountOp === '>=') q = q.gte('amount', smart.amountValue)
  else if (smart?.amountOp === '<') q = q.lt('amount', smart.amountValue)
  else if (smart?.amountOp === '<=') q = q.lte('amount', smart.amountValue)
  else if (smart?.amountOp === '=') q = q.eq('amount', smart.amountValue)

  for (const term of smart?.textTerms ?? []) {
    q = q.ilike('note', `%${term}%`)
  }

  // O `id` é o desempate final e tem de estar aqui: um insert em bloco (o
  // importador de CSV, via createTransactionsBulk) dá o MESMO created_at a
  // todas as linhas, e com (occurred_on, created_at) empatados a ordem entre
  // páginas não é determinada — uma linha podia aparecer duas vezes ou nunca.
  // `sort_at` (migração 20261128000000): hora indicada pelo utilizador ou, sem
  // hora, o momento do registo — põe os movimentos do mesmo dia na ordem certa.
  q = q
    .order('occurred_on', { ascending: false })
    .order('sort_at', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id')
    .range(offset, offset + limit - 1)

  const { data, error, count } = await q
  if (error) throw error
  return { rows: data, totalCount: count }
}

// Ordem manual dentro do dia (migração 20261201000000_manual_sort.sql). Antes
// de a migração estar aplicada a coluna não existe: a app esconde o botão
// "Ordenar" em vez de falhar.
let manualOrderSupport = null
export async function supportsManualOrder() {
  if (manualOrderSupport !== null) return manualOrderSupport
  const { error } = await supabase.from('transactions').select('manual_sort_at').limit(1)
  manualOrderSupport = !error
  return manualOrderSupport
}

// "Dividir em partes" precisa da coluna group_id (migração 20261202000000):
// sem ela o botão não aparece.
let groupSupport = null
export async function supportsTransactionGroups() {
  if (groupSupport !== null) return groupSupport
  const { error } = await supabase.from('transactions').select('group_id').limit(1)
  groupSupport = !error
  return groupSupport
}

// Todas as partes dos grupos pedidos (para a linha "1 de 2 · 15,20 €" e para
// o editor de partes).
export async function listGroupTransactions(groupIds) {
  const ids = [...new Set(groupIds.filter(Boolean))]
  if (ids.length === 0) return []
  const { data, error } = await supabase
    .from('transactions')
    .select('id, group_id, group_title, amount, type, category_id, account_id, note, occurred_on, occurred_time, created_at')
    .in('group_id', ids)
  if (error) throw error
  return data
}

// `updates` = [{ id, source: 'transaction' | 'transfer', manual_sort_at }] (ver lib/dayOrder.js).
export async function saveManualOrder(updates) {
  const results = await Promise.all(
    updates.map((u) =>
      supabase
        .from(u.source === 'transfer' ? 'transfers' : 'transactions')
        .update({ manual_sort_at: u.manual_sort_at })
        .eq('id', u.id),
    ),
  )
  const failed = results.find((r) => r.error)
  if (failed) throw failed.error
}

// Além de `transactions`, inclui transferências marcadas "conta como gasto"
// (ex. investimentos: Conta à Ordem -> XTB) como se fossem um gasto normal —
// só essas, as transferências neutras continuam de fora de propósito (ver
// migração 20261104000000_transfers_count_as_expense.sql).
export async function listTransactionsInRange({ from, to }) {
  // Em páginas: o PostgREST corta nas 1000 linhas e o Balanço de vários meses
  // ficava truncado em silêncio.
  const [data, { data: trData, error: trError }] = await Promise.all([
    fetchAllPages(() =>
      supabase
        .from('transactions')
        .select('*, accounts(name), categories!transactions_category_id_fkey(name)')
        .gte('occurred_on', from)
        .lt('occurred_on', to)
        .order('id'),
    ),
    supabase
      .from('transfers')
      .select('*, accounts:accounts!from_account_id(name), categories(name)')
      .eq('counts_as_expense', true)
      .gte('occurred_on', from)
      .lt('occurred_on', to),
  ])
  if (trError) throw trError

  const transfersAsExpense = trData.map((t) => ({
    id: t.id,
    type: 'expense',
    amount: t.amount,
    account_id: t.from_account_id,
    accounts: t.accounts,
    category_id: t.category_id,
    categories: t.categories,
    note: t.note,
    occurred_on: t.occurred_on,
    created_at: t.created_at,
    source: 'transfer',
  }))

  // Desempate por created_at e id: com só `occurred_on` o comparador devolve 1
  // para datas iguais (nunca 0), o que não é uma ordem estável e fazia a lista
  // trocar de ordem entre renders em dias com vários movimentos.
  return [...data, ...transfersAsExpense].sort((a, b) => {
    if (a.occurred_on !== b.occurred_on) return a.occurred_on < b.occurred_on ? -1 : 1
    if (a.created_at !== b.created_at) return a.created_at < b.created_at ? -1 : 1
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
}

export async function createTransaction({ amount, type, accountId, categoryId, occurredOn, occurredTime, note, groupId, refundCategoryId, refundOfTransactionId }) {
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError) throw userError

  const { data, error } = await supabase
    .from('transactions')
    .insert({
      user_id: userData.user.id,
      amount,
      type,
      account_id: accountId,
      category_id: categoryId,
      occurred_on: occurredOn,
      // Só se envia quando há hora (a coluna é da migração 20261128000000).
      ...(occurredTime ? { occurred_time: occurredTime } : {}),
      // Só em partes de um registo dividido (coluna da migração 20261202000000).
      ...(groupId ? { group_id: groupId } : {}),
      // Reembolso de uma compra: categoria de gasto que desce (migração 20261206040000).
      ...(refundCategoryId ? { refund_category_id: refundCategoryId } : {}),
      // Compra concreta que o reembolso devolve (migração 20261206060000); a categoria vem dela.
      ...(refundOfTransactionId ? { refund_of_transaction_id: refundOfTransactionId } : {}),
      note: note || null,
    })
    .select('*, accounts(name), categories!transactions_category_id_fkey(name)')
    .single()
  if (error) throw error
  return data
}

export async function createTransactionsBulk(rows) {
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError) throw userError

  const { data, error } = await supabase
    .from('transactions')
    .insert(
      rows.map((r) => ({
        user_id: userData.user.id,
        amount: r.amount,
        type: r.type,
        account_id: r.accountId,
        category_id: r.categoryId,
        occurred_on: r.occurredOn,
        note: r.note || null,
      })),
    )
    .select()
  if (error) throw error
  return data
}

export async function deleteTransaction(id) {
  const { error } = await supabase.from('transactions').delete().eq('id', id)
  if (error) throw error
}

export async function updateTransaction(id, fields) {
  const { data, error } = await supabase.from('transactions').update(fields).eq('id', id).select().single()
  if (error) throw error
  return data
}

// Apaga transações e os movimentos de amigos ligados a elas, de uma vez
// (função delete_transactions_with_links, migração 20261202030000).
export async function deleteTransactionsWithLinks(ids) {
  const { error } = await supabase.rpc('delete_transactions_with_links', { p_ids: ids })
  if (error) throw error
}

// Registo ligado a um amigo: muda a transação e a ficha do amigo de uma vez
// (função update_linked_transaction, migração 20261202020000).
export async function updateLinkedTransaction(id, { amount, categoryId, accountId, occurredOn, note, occurredTime, changeTime }) {
  const { error } = await supabase.rpc('update_linked_transaction', {
    p_id: id,
    p_amount: amount,
    p_category_id: categoryId,
    p_account_id: accountId,
    p_occurred_on: occurredOn,
    p_note: note,
    p_occurred_time: occurredTime || null,
    p_change_time: changeTime,
  })
  if (error) throw error
  const { data, error: readError } = await supabase.from('transactions').select().eq('id', id).single()
  if (readError) throw readError
  return data
}

// Quanto já foi reembolsado de cada compra: Map(id da compra -> total em euros), a partir dos
// reembolsos que a apontam (refund_of_transaction_id).
export async function getRefundTotals(transactionIds) {
  const ids = [...new Set(transactionIds.filter(Boolean))]
  const totals = new Map()
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase
      .from('transactions')
      .select('amount, refund_of_transaction_id')
      .in('refund_of_transaction_id', ids.slice(i, i + 100))
    if (error) throw error
    for (const r of data) {
      totals.set(r.refund_of_transaction_id, Math.round(((totals.get(r.refund_of_transaction_id) ?? 0) + Number(r.amount)) * 100) / 100)
    }
  }
  return totals
}

export async function updateTransactionsBulk(ids, fields) {
  const { error } = await supabase.from('transactions').update(fields).in('id', ids)
  if (error) throw error
}

export async function upsertPushSubscription({ endpoint, p256dh, auth }) {
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError) throw userError

  const { error } = await supabase
    .from('push_subscriptions')
    .upsert(
      { user_id: userData.user.id, endpoint, p256dh, auth },
      { onConflict: 'user_id,endpoint' },
    )
  if (error) throw error
}

export async function deletePushSubscription(endpoint) {
  const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint)
  if (error) throw error
}

// Exporta de `movements` (transações + transferências) em vez de só
// `transactions`, para o CSV ser um livro-razão completo de tudo o que
// mexeu nas contas — antes as transferências ficavam de fora em silêncio.
export async function listAllTransactionsForExport() {
  return fetchAllPages(() =>
    supabase
      .from('movements')
      .select('occurred_on, source, type, amount, note, account_name, category_name, counter_account_name, friend_name')
      .order('occurred_on', { ascending: false })
      .order('id'),
  )
}

// Todas as transações de uma conta, para o extrato com saldo por movimento
// (`accountStatement` em accountBalance.js). Em páginas, como os saldos.
export async function listAllAccountTransactions(accountId) {
  return fetchAllPages(() =>
    supabase
      .from('transactions')
      .select('id, amount, type, occurred_on, created_at, account_id, category_id, note, categories!transactions_category_id_fkey(name)')
      .eq('account_id', accountId)
      .order('id'),
  )
}

export async function listAllTransactionsForBalance() {
  return fetchAllPages(() =>
    supabase.from('transactions').select('amount, type, occurred_on, account_id, created_at').order('id'),
  )
}

// O Supabase (PostgREST, `max_rows = 1000`) devolve no máximo 1000 linhas por
// pedido, em silêncio: o saldo e o CSV ficavam errados a partir das 1000
// transações (confirmado com 1100 numa base local: o saldo ignorava 100).
// Lê em páginas até vir uma incompleta. `build` tem de criar uma query nova a
// cada chamada e com ordem estável (ex.: .order('id')), senão as páginas
// podem repetir ou saltar linhas.
const PAGE_SIZE = 1000
async function fetchAllPages(build) {
  const rows = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await build().range(from, from + PAGE_SIZE - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < PAGE_SIZE) return rows
  }
}

// Em páginas (S2-2 da auditoria de 15/11): sem isto, a partir do 1001.º acerto de
// saldo os mais antigos desapareciam em silêncio e o gráfico perdia a base.
export async function listNetWorthSnapshots() {
  return fetchAllPages(() =>
    supabase
      .from('net_worth_snapshots')
      .select('*, accounts(name)')
      .order('snapshot_date', { ascending: false })
      .order('id'),
  )
}

export async function createSnapshot({ accountId, value, snapshotDate }) {
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError) throw userError

  const { data, error } = await supabase
    .from('net_worth_snapshots')
    .insert({
      user_id: userData.user.id,
      account_id: accountId,
      value,
      snapshot_date: snapshotDate,
    })
    .select('*, accounts(name)')
    .single()
  if (error) throw error
  return data
}

export async function deleteSnapshot(id) {
  const { error } = await supabase.from('net_worth_snapshots').delete().eq('id', id)
  if (error) throw error
}

// --- Gestão de contas e categorias ---------------------------------------
// accounts/categories usam `on delete restrict` nas transações e snapshots:
// apagar um item em uso falha com o código 23503 (foreign_key_violation).
const FK_VIOLATION = '23503'

export async function createAccount({ name, type }) {
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError) throw userError

  // Entra no fim da ordem manual, não no início (o default 0 da coluna punha
  // cada conta nova à frente de todas as outras).
  const existing = await listAccounts()
  const nextOrder = existing.reduce((max, a) => Math.max(max, a.sort_order ?? 0), 0) + 1

  const { data, error } = await supabase
    .from('accounts')
    .insert({ user_id: userData.user.id, name, type, sort_order: nextOrder })
    .select()
    .single()
  if (error) throw error
  accountsCache = null
  return data
}

// Grava a nova sequência depois de um arrastar: `orderedIds` é a lista de
// contas do MESMO grupo (cash ou investment), já na ordem final que o
// utilizador soltou no ecrã. Atribui 1..N e só escreve as linhas cujo
// `sort_order` realmente mudou — arrastar uma conta de um extremo ao outro
// não implica reescrever as do meio que não se moveram.
export async function reorderAccounts(orderedAccounts) {
  const updates = orderedAccounts
    .map((account, index) => ({ id: account.id, sort_order: index + 1, current: account.sort_order }))
    .filter((row) => row.sort_order !== row.current)
  if (updates.length === 0) return

  const results = await Promise.all(
    updates.map((row) => supabase.from('accounts').update({ sort_order: row.sort_order }).eq('id', row.id)),
  )
  const failed = results.find((r) => r.error)
  if (failed) throw failed.error
  accountsCache = null
}

export async function renameAccount(id, name) {
  const { data, error } = await supabase.from('accounts').update({ name }).eq('id', id).select().single()
  if (error) throw error
  accountsCache = null
  return data
}

export async function deleteAccount(id) {
  const { error } = await supabase.from('accounts').delete().eq('id', id)
  if (error?.code === FK_VIOLATION) {
    throw new Error(
      t('db.accountInUse'),
    )
  }
  if (error) throw error
  accountsCache = null
}

export async function createCategory({ name, type }) {
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError) throw userError

  const { data, error } = await supabase
    .from('categories')
    .insert({ user_id: userData.user.id, name, type })
    .select()
    .single()
  if (error) throw error
  categoriesCache = null
  return data
}

export async function renameCategory(id, name) {
  const { data, error } = await supabase.from('categories').update({ name }).eq('id', id).select().single()
  if (error) throw error
  categoriesCache = null
  return data
}

export async function updateCategorySavingsFlag(id, isSavings) {
  const { data, error } = await supabase
    .from('categories')
    .update({ is_savings: isSavings })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  categoriesCache = null
  return data
}

export async function updateCategoryLendingFlag(id, isLending) {
  const { data, error } = await supabase
    .from('categories')
    .update({ is_lending: isLending })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  categoriesCache = null
  return data
}

export async function deleteCategory(id) {
  // Movimentos de amigos ("ele pagou por mim") e reembolsos guardam a categoria sem chave
  // estrangeira: sem esta verificação apagavam-se e perdiam a categoria em silêncio.
  const [{ count: inEntries }, { count: inRefunds }] = await Promise.all([
    supabase.from('ledger_entries').select('id', { count: 'exact', head: true }).eq('category_id', id),
    supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('refund_category_id', id),
  ])
  if ((inEntries ?? 0) + (inRefunds ?? 0) > 0) throw new Error(t('db.categoryInUse'))
  const { error } = await supabase.from('categories').delete().eq('id', id)
  if (error?.code === FK_VIOLATION) {
    throw new Error(t('db.categoryInUse'))
  }
  if (error) throw error
  categoriesCache = null
}

export async function listCategoryRules() {
  const { data, error } = await supabase
    .from('category_rules')
    .select('*, categories(name, type)')
    .order('created_at')
  if (error) throw error
  return data
}

export async function createCategoryRule({ keyword, categoryId }) {
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError) throw userError

  const { data, error } = await supabase
    .from('category_rules')
    .insert({ user_id: userData.user.id, keyword, category_id: categoryId })
    .select('*, categories(name, type)')
    .single()
  if (error) throw error
  return data
}

export async function deleteCategoryRule(id) {
  const { error } = await supabase.from('category_rules').delete().eq('id', id)
  if (error) throw error
}

// --- Transferências entre contas próprias ----------------------------------
// Movimentar dinheiro entre contas (ex.: Conta Corrente -> XTB) não é um
// Gasto/Ganho real por omissão, por isso vive na sua própria tabela, fora de
// `transactions` — `accountBalance.js` soma-a diretamente no saldo de cada
// conta envolvida. `counts_as_expense` é a exceção explícita (ex.
// investimentos): continua a ser UMA transferência (as duas contas atualizam
// sozinhas, sem duas entradas a desalinhar), mas `listTransactionsInRange`
// inclui-a nos totais de Gasto como se fosse uma transação normal.
// Em páginas (S2-2): os saldos das contas dependem de TODAS as transferências.
export async function listTransfers() {
  return fetchAllPages(() =>
    supabase
      .from('transfers')
      .select(
        '*, from_account:accounts!from_account_id(name), to_account:accounts!to_account_id(name), categories(name)',
      )
      .order('occurred_on', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id'),
  )
}

export async function createTransfer({
  fromAccountId,
  toAccountId,
  amount,
  occurredOn,
  note,
  categoryId,
  countsAsExpense,
}) {
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError) throw userError

  const { data, error } = await supabase
    .from('transfers')
    .insert({
      user_id: userData.user.id,
      from_account_id: fromAccountId,
      to_account_id: toAccountId,
      amount,
      occurred_on: occurredOn,
      note: note || null,
      category_id: countsAsExpense ? categoryId : null,
      counts_as_expense: Boolean(countsAsExpense),
    })
    .select(
      '*, from_account:accounts!from_account_id(name), to_account:accounts!to_account_id(name), categories(name)',
    )
    .single()
  if (error) throw error
  return data
}

export async function deleteTransfer(id) {
  const { error } = await supabase.from('transfers').delete().eq('id', id)
  if (error) throw error
}

// --- Orçamentos ---------------------------------------------------------------
// Um limite mensal por categoria de despesa (único por utilizador e categoria,
// ver migração 20261120000000). Cálculo do progresso em lib/budgets.js.
export async function listBudgets() {
  const { data, error } = await supabase.from('budgets').select('id, category_id, amount').order('created_at')
  if (error) throw error
  return data
}

export async function setBudget(categoryId, amount) {
  const userId = await getCurrentUserId()
  const { data, error } = await supabase
    .from('budgets')
    .upsert({ user_id: userId, category_id: categoryId, amount }, { onConflict: 'user_id,category_id' })
    .select('id, category_id, amount')
    .single()
  if (error) throw error
  return data
}

export async function deleteBudget(categoryId) {
  const { error } = await supabase.from('budgets').delete().eq('category_id', categoryId)
  if (error) throw error
}

// --- Recorrentes ----------------------------------------------------------------
// Modelos de movimento mensal (migração 20261120000000). Regras em lib/recurring.js.
const RECURRING_SELECT =
  'id, type, amount, account_id, category_id, note, day_of_month, active, last_generated_month, accounts(name), categories(name)'

export async function listRecurring() {
  const { data, error } = await supabase
    .from('recurring_transactions')
    .select(RECURRING_SELECT)
    .order('day_of_month')
    .order('created_at')
  if (error) throw error
  return data
}

export async function createRecurring({ type, amount, accountId, categoryId, note, dayOfMonth, lastGeneratedMonth }) {
  const userId = await getCurrentUserId()
  const { data, error } = await supabase
    .from('recurring_transactions')
    .insert({
      user_id: userId,
      type,
      amount,
      account_id: accountId,
      category_id: categoryId,
      note: note || null,
      day_of_month: dayOfMonth,
      last_generated_month: lastGeneratedMonth ?? null,
    })
    .select(RECURRING_SELECT)
    .single()
  if (error) throw error
  return data
}

export async function updateRecurring(id, { type, amount, accountId, categoryId, note, dayOfMonth, active }) {
  const patch = {}
  if (type !== undefined) patch.type = type
  if (amount !== undefined) patch.amount = amount
  if (accountId !== undefined) patch.account_id = accountId
  if (categoryId !== undefined) patch.category_id = categoryId
  if (note !== undefined) patch.note = note || null
  if (dayOfMonth !== undefined) patch.day_of_month = dayOfMonth
  if (active !== undefined) patch.active = active
  const { data, error } = await supabase
    .from('recurring_transactions')
    .update(patch)
    .eq('id', id)
    .select(RECURRING_SELECT)
    .single()
  if (error) throw error
  return data
}

export async function deleteRecurring(id) {
  const { error } = await supabase.from('recurring_transactions').delete().eq('id', id)
  if (error) throw error
}

// "Reserva" o mês do recorrente: só atualiza se `last_generated_month` ainda for
// o valor que a app conhece, por isso dois toques, ou dois dispositivos, nunca
// lançam duas vezes. Devolve false se outro já o reservou.
async function claimRecurringMonth(rec, monthIso) {
  const previous = rec.last_generated_month ?? null
  let claim = supabase.from('recurring_transactions').update({ last_generated_month: monthIso }).eq('id', rec.id)
  claim = previous === null ? claim.is('last_generated_month', null) : claim.eq('last_generated_month', previous)
  const { data: claimed, error } = await claim.select('id')
  if (error) throw error
  return Boolean(claimed && claimed.length > 0)
}

// Lança o recorrente no mês `monthIso` (dia 1) com a data `occurredOn`.
// Primeiro reserva o mês e só depois cria a transação. Se a transação falhar, a
// reserva é desfeita.
export async function launchRecurring(rec, monthIso, occurredOn) {
  if (!(await claimRecurringMonth(rec, monthIso))) return { alreadyLaunched: true }

  try {
    const tx = await createTransaction({
      amount: Number(rec.amount),
      type: rec.type,
      accountId: rec.account_id,
      categoryId: rec.category_id,
      occurredOn,
      note: rec.note,
    })
    return { alreadyLaunched: false, transaction: tx }
  } catch (err) {
    await supabase
      .from('recurring_transactions')
      .update({ last_generated_month: rec.last_generated_month ?? null })
      .eq('id', rec.id)
    throw err
  }
}

// "Já registei este mês": marca o mês como tratado sem criar movimento (o
// utilizador já o tinha lançado à mão no Registo).
export async function markRecurringDone(rec, monthIso) {
  return { alreadyLaunched: !(await claimRecurringMonth(rec, monthIso)) }
}

// Procura, no mês `monthIso`, um movimento já registado que corresponda a este
// recorrente (mesmo tipo, valor e categoria). Serve para um recorrente novo não
// pedir para lançar o que já está no Registo.
export async function findMonthMatch({ type, amount, categoryId, monthIso }) {
  const [y, m] = monthIso.split('-').map(Number)
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
  const { data, error } = await supabase
    .from('transactions')
    .select('id')
    .eq('type', type)
    .eq('amount', amount)
    .eq('category_id', categoryId)
    .gte('occurred_on', monthIso)
    .lt('occurred_on', next)
    .limit(1)
  if (error) throw error
  return data?.[0] ?? null
}
