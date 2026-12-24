import { t } from '../i18n/index.js'
import { supabase } from './supabase'

// Id do utilizador autenticado, para as tabelas que guardam user_id/owner_id. Vem da sessão guardada
// neste aparelho (`getUser()` ia ao servidor antes de cada gravação); quem decide o que cada pessoa
// pode ler e gravar é a base de dados (RLS), com o token do pedido.
export async function getCurrentUserId() {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  if (!data.session) throw new Error(t('err.noSession'))
  return data.session.user.id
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

// Registos mais recentes, só com o que as sugestões do formulário e a escolha da compra de um
// reembolso precisam.
const HISTORY_ROWS = 300
export async function listEntryHistory() {
  const { data, error } = await supabase
    .from('transactions')
    .select('id, type, amount, note, category_id, occurred_on')
    .order('occurred_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(HISTORY_ROWS)
  if (error) throw error
  return data
}

const MOVEMENT_COLUMNS =
  'id, source, type, amount, account_id, account_name, counter_account_id, counter_account_name, category_id, category_name, counts_as_expense, note, occurred_on, occurred_time, created_at, friend_id, friend_name, ledger_status, ledger_kind, group_id, refund_category_id, refund_of_transaction_id'

// Uma página da lista do Registo, da vista `movements` (transações, transferências e movimentos de
// amigos sem conta). Filtros e pesquisa são aplicados no servidor, sobre todo o histórico. `month` =
// { from, to } (datas ISO); `search` vem de lib/smartSearch.js e, se existir, manda no período.
export async function listMovementsPage({ limit, offset = 0, type, accountId, categoryId, month, search }) {
  let q = supabase.from('movements').select(MOVEMENT_COLUMNS, { count: 'exact' })

  if (type && type !== 'all') q = q.eq('type', type)
  if (accountId) q = q.or(`account_id.eq.${accountId},counter_account_id.eq.${accountId}`)
  if (categoryId) q = q.eq('category_id', categoryId)

  const period = search ? search.dates : month
  if (period) q = q.gte('occurred_on', period.from).lt('occurred_on', period.to)
  for (const { op, value } of search?.compare ?? []) q = q.filter('amount', op, value)
  for (const options of search?.anyOf ?? []) q = q.or(options)
  // `search_text` já vem em minúsculas e sem acentos (migração 20261222030000).
  for (const term of search?.terms ?? []) q = q.like('search_text', `%${term.replace(/[\\%_]/g, '\\$&')}%`)

  // O `id` é o desempate final e tem de estar aqui: um insert em bloco (o
  // importador de CSV, via createTransactionsBulk) dá o MESMO created_at a
  // todas as linhas, e com (occurred_on, created_at) empatados a ordem entre
  // páginas não é determinada — uma linha podia aparecer duas vezes ou nunca.
  // `sort_at` (migração 20261128000000): hora indicada pelo utilizador ou, sem
  // hora, o momento do registo — põe os movimentos do mesmo dia na ordem certa.
  const { data, error, count } = await q
    .order('occurred_on', { ascending: false })
    .order('sort_at', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id')
    .range(offset, offset + limit - 1)
  if (error) throw error
  return { rows: data, totalCount: count }
}

// Um movimento, com as mesmas colunas da lista. null se já não existe.
export async function getMovement(source, id) {
  const { data, error } = await supabase.from('movements').select(MOVEMENT_COLUMNS).eq('source', source).eq('id', id).maybeSingle()
  if (error) throw error
  return data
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
  const [data, trData] = await Promise.all([
    fetchAllPages(() =>
      supabase
        .from('transactions')
        .select(
          'id, type, amount, account_id, category_id, note, occurred_on, occurred_time, created_at, group_id, refund_category_id, refund_of_transaction_id, accounts(name), categories!transactions_category_id_fkey(name)',
        )
        .gte('occurred_on', from)
        .lt('occurred_on', to)
        .order('id'),
    ),
    fetchAllPages(() =>
      supabase
        .from('transfers')
        .select('id, amount, from_account_id, category_id, note, occurred_on, occurred_time, created_at, accounts:accounts!from_account_id(name), categories(name)')
        .eq('counts_as_expense', true)
        .gte('occurred_on', from)
        .lt('occurred_on', to)
        .order('id'),
    ),
  ])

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
    occurred_time: t.occurred_time,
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

// `id` (opcional): ver lib/saveOnce.js.
export async function createTransaction({ id, amount, type, accountId, categoryId, occurredOn, occurredTime, note, refundCategoryId, refundOfTransactionId }) {
  const userId = await getCurrentUserId()

  const { data, error } = await supabase
    .from('transactions')
    .insert({
      id,
      user_id: userId,
      amount,
      type,
      account_id: accountId,
      category_id: categoryId,
      occurred_on: occurredOn,
      // Só se envia quando há hora (a coluna é da migração 20261128000000).
      ...(occurredTime ? { occurred_time: occurredTime } : {}),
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

// Todas ou nenhuma (é um só INSERT). `id`: o da primeira linha, para o mesmo pedido repetido ser recusado
// por inteiro (lib/saveOnce.js).
export async function createTransactionsBulk(rows, id) {
  const userId = await getCurrentUserId()

  const { data, error } = await supabase
    .from('transactions')
    .insert(
      rows.map((r, i) => ({
        id: i === 0 ? id : crypto.randomUUID(),
        user_id: userId,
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

// Apaga e devolve a linha inteira, para o "Desfazer" a repor tal e qual (`restoreTransaction`).
// null = já não existia (apagada noutro aparelho).
export async function deleteTransaction(id) {
  const { data, error } = await supabase.from('transactions').delete().eq('id', id).select().maybeSingle()
  if (error) throw error
  return data
}

// Repõe o registo com o mesmo id, hora de criação e ligações. Criar outro igual mudava o saldo
// quando havia um acerto no mesmo dia (conta a hora de criação) e soltava o reembolso da compra.
export async function restoreTransaction(row) {
  const { error } = await supabase.from('transactions').insert(row)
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
  const userId = await getCurrentUserId()

  const { error } = await supabase
    .from('push_subscriptions')
    .upsert(
      { user_id: userId, endpoint, p256dh, auth },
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
      .select('id, amount, type, occurred_on, occurred_time, created_at, account_id, category_id, note, categories!transactions_category_id_fkey(name)')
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
  const userId = await getCurrentUserId()

  const { data, error } = await supabase
    .from('net_worth_snapshots')
    .insert({
      user_id: userId,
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
  const userId = await getCurrentUserId()

  // Entra no fim da ordem manual, não no início (o default 0 da coluna punha
  // cada conta nova à frente de todas as outras).
  const existing = await listAccounts()
  const nextOrder = existing.reduce((max, a) => Math.max(max, a.sort_order ?? 0), 0) + 1

  const { data, error } = await supabase
    .from('accounts')
    .insert({ user_id: userId, name, type, sort_order: nextOrder })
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

export async function updateAccount(id, { name, type }) {
  const { error } = await supabase.from('accounts').update({ name, type }).eq('id', id)
  if (error) throw error
  accountsCache = null
}

// Recorrentes que usam a conta ou a categoria: apagavam-se com ela, sem aviso.
async function hasRecurring(column, id) {
  const { count, error } = await supabase
    .from('recurring_transactions')
    .select('id', { count: 'exact', head: true })
    .eq(column, id)
  if (error) throw error
  return (count ?? 0) > 0
}

export async function listAccountSnapshots(accountId) {
  const { data, error } = await supabase.from('net_worth_snapshots').select('*').eq('account_id', accountId)
  if (error) throw error
  return data
}

// Só apaga contas sem movimentos nem recorrentes. Os saldos registados nela vão atrás (ON DELETE CASCADE):
// são lidos antes e devolvidos com a linha, para `restoreAccount` repor tudo.
export async function deleteAccount(id) {
  if (await hasRecurring('account_id', id)) throw new Error(t('db.accountInUse'))
  const snapshots = await listAccountSnapshots(id)
  const { data, error } = await supabase.from('accounts').delete().eq('id', id).select().maybeSingle()
  if (error?.code === FK_VIOLATION) throw new Error(t('db.accountInUse'))
  if (error) throw error
  accountsCache = null
  return data && { row: data, snapshots }
}

export async function restoreAccount({ row, snapshots }) {
  const { error } = await supabase.from('accounts').insert(row)
  if (error) throw error
  accountsCache = null
  if (snapshots.length === 0) return
  const { error: snapshotsError } = await supabase.from('net_worth_snapshots').insert(snapshots)
  if (snapshotsError) throw snapshotsError
}

export async function createCategory({ name, type, isLending = false, isSavings = false }) {
  const userId = await getCurrentUserId()

  const { data, error } = await supabase
    .from('categories')
    .insert({ user_id: userId, name, type, is_lending: isLending, is_savings: isSavings })
    .select()
    .single()
  if (error) throw error
  categoriesCache = null
  return data
}

// Só muda os campos indicados.
export async function updateCategory(id, { name, isLending, isSavings }) {
  const { data, error } = await supabase
    .from('categories')
    .update({ name, is_lending: isLending, is_savings: isSavings })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  categoriesCache = null
  return data
}

// Categoria de empréstimos ('expense') ou de devoluções ('income'). Se faltar, cria-a: antes a app
// parava o registo e mandava criá-la em Gestão e marcar um ícone (quem não escolheu "amigos" no
// arranque não a tem). Se já houver uma com o mesmo nome por marcar, só a marca quando está vazia:
// marcar uma usada tirava-a dos ganhos e gastos de todos os meses passados.
export async function ensureLendingCategory(type) {
  categoriesCache = null
  const categories = await listCategories()
  const existing = categories.find((c) => c.type === type && c.is_lending)
  if (existing) return existing
  for (const key of type === 'expense' ? ['cat.loans', 'cat.loansFriends'] : ['cat.repayments', 'cat.repaymentsFriends']) {
    const name = t(key)
    const same = categories.find((c) => c.type === type && c.name.trim().toLowerCase() === name.toLowerCase())
    if (!same) return createCategory({ name, type, isLending: true })
    if (!(await isCategoryUsed(same.id))) return updateCategory(same.id, { isLending: true })
  }
  throw new Error(t('sheet.noLendingCategory'))
}

async function isCategoryUsed(id) {
  const results = await Promise.all(
    ['transactions', 'transfers'].map((table) =>
      supabase.from(table).select('id', { count: 'exact', head: true }).eq('category_id', id),
    ),
  )
  const failed = results.find((r) => r.error)
  if (failed) throw failed.error
  return results.some((r) => (r.count ?? 0) > 0)
}

// Devolve o que foi apagado (a categoria, o orçamento e as regras dela), para `restoreCategory`.
export async function deleteCategory(id) {
  // Movimentos de amigos ("ele pagou por mim"), reembolsos e transferências guardam a categoria
  // sem impedir que se apague: sem esta verificação perdiam-na em silêncio.
  const [entries, refunds, used, recurring, budgets, rules] = await Promise.all([
    supabase.from('ledger_entries').select('id', { count: 'exact', head: true }).eq('category_id', id),
    supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('refund_category_id', id),
    isCategoryUsed(id),
    hasRecurring('category_id', id),
    supabase.from('budgets').select().eq('category_id', id),
    supabase.from('category_rules').select().eq('category_id', id),
  ])
  // Sem se saber se está em uso não se apaga.
  const failed = [entries, refunds, budgets, rules].find((r) => r.error)
  if (failed) throw failed.error
  if (used || recurring || (entries.count ?? 0) + (refunds.count ?? 0) > 0) throw new Error(t('db.categoryInUse'))
  const { data, error } = await supabase.from('categories').delete().eq('id', id).select().maybeSingle()
  if (error?.code === FK_VIOLATION) throw new Error(t('db.categoryInUse'))
  if (error) throw error
  categoriesCache = null
  return data && { row: data, budgets: budgets.data, rules: rules.data }
}

export async function restoreCategory({ row, budgets, rules }) {
  const { error } = await supabase.from('categories').insert(row)
  if (error) throw error
  categoriesCache = null
  for (const [table, rows] of [['budgets', budgets], ['category_rules', rules]]) {
    if (rows.length === 0) continue
    const { error: extraError } = await supabase.from(table).insert(rows)
    if (extraError) throw extraError
  }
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
  const userId = await getCurrentUserId()

  const { data, error } = await supabase
    .from('category_rules')
    .insert({ user_id: userId, keyword, category_id: categoryId })
    .select('*, categories(name, type)')
    .single()
  if (error) throw error
  return data
}

// Devolve a linha apagada, para `restoreCategoryRule` a repor.
export async function deleteCategoryRule(id) {
  const { data, error } = await supabase.from('category_rules').delete().eq('id', id).select().maybeSingle()
  if (error) throw error
  return data
}

export async function restoreCategoryRule(row) {
  const { error } = await supabase.from('category_rules').insert(row)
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
  id,
  fromAccountId,
  toAccountId,
  amount,
  occurredOn,
  occurredTime,
  note,
  categoryId,
  countsAsExpense,
}) {
  const userId = await getCurrentUserId()

  const { data, error } = await supabase
    .from('transfers')
    .insert({
      id,
      user_id: userId,
      ...transferFields({ fromAccountId, toAccountId, amount, occurredOn, occurredTime, note, categoryId, countsAsExpense }),
    })
    .select(
      '*, from_account:accounts!from_account_id(name), to_account:accounts!to_account_id(name), categories(name)',
    )
    .single()
  if (error) throw error
  return data
}

function transferFields({ fromAccountId, toAccountId, amount, occurredOn, occurredTime, note, categoryId, countsAsExpense }) {
  return {
    from_account_id: fromAccountId,
    to_account_id: toAccountId,
    amount,
    occurred_on: occurredOn,
    occurred_time: occurredTime || null,
    note: note || null,
    category_id: countsAsExpense ? categoryId : null,
    counts_as_expense: Boolean(countsAsExpense),
  }
}

export async function updateTransfer(id, values) {
  const { error } = await supabase.from('transfers').update(transferFields(values)).eq('id', id)
  if (error) throw error
}

// Como em deleteTransaction: devolve a linha para o "Desfazer" a repor igual.
export async function deleteTransfer(id) {
  const { data, error } = await supabase.from('transfers').delete().eq('id', id).select().maybeSingle()
  if (error) throw error
  return data
}

export async function restoreTransfer(row) {
  const { error } = await supabase.from('transfers').insert(row)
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
  'id, type, amount, account_id, category_id, note, day_of_month, active, last_generated_month, created_at, accounts(name), categories(name)'

export async function listRecurring() {
  const { data, error } = await supabase
    .from('recurring_transactions')
    .select(RECURRING_SELECT)
    .order('day_of_month')
    .order('created_at')
  if (error) throw error
  return data
}

export async function createRecurring({ id, type, amount, accountId, categoryId, note, dayOfMonth, lastGeneratedMonth }) {
  const userId = await getCurrentUserId()
  const { data, error } = await supabase
    .from('recurring_transactions')
    .insert({
      id,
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

// Devolve a linha apagada, para `restoreRecurring` a repor.
export async function deleteRecurring(id) {
  const { data, error } = await supabase.from('recurring_transactions').delete().eq('id', id).select().maybeSingle()
  if (error) throw error
  return data
}

export async function restoreRecurring(row) {
  const { error } = await supabase.from('recurring_transactions').insert(row)
  if (error) throw error
}

// Lança o recorrente no mês `monthIso` (dia 1) com a data `occurredOn`: marca o mês e cria o movimento de
// uma vez (função launch_recurring, migração 20261222110000). `alreadyLaunched`: esse mês já estava tratado,
// aqui ou noutro aparelho.
export async function launchRecurring(rec, monthIso, occurredOn) {
  const { data, error } = await supabase.rpc('launch_recurring', {
    p_id: rec.id,
    p_month: monthIso,
    p_occurred_on: occurredOn,
    p_amount: Number(rec.amount),
  })
  if (error) throw error
  return { alreadyLaunched: data === null }
}

// "Já registei este mês": marca o mês como tratado sem criar movimento (o utilizador já o tinha lançado à
// mão no Registo). Só atualiza se `last_generated_month` ainda for o valor que a app conhece.
export async function markRecurringDone(rec, monthIso) {
  const previous = rec.last_generated_month ?? null
  let claim = supabase.from('recurring_transactions').update({ last_generated_month: monthIso }).eq('id', rec.id)
  claim = previous === null ? claim.is('last_generated_month', null) : claim.eq('last_generated_month', previous)
  const { data: claimed, error } = await claim.select('id')
  if (error) throw error
  return { alreadyLaunched: claimed.length === 0 }
}

// Desfaz `markRecurringDone`: o mês volta a estar por lançar.
export async function releaseRecurringMonth(rec) {
  const { error } = await supabase
    .from('recurring_transactions')
    .update({ last_generated_month: rec.last_generated_month ?? null })
    .eq('id', rec.id)
  if (error) throw error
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
