import { ArrowRightLeft, ArrowUpDown, ChevronDown, Link2, Pencil, Search, SlidersHorizontal, Split, Undo2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useMoneyText } from '../context/privacyContext'
import { t } from '../i18n'
import { addMonths, monthKey, monthStart, monthText, toIsoDate } from '../lib/dates'
import { getRefundTotals, listGroupTransactions, listMovementsPage } from '../lib/db'
import { errorText } from '../lib/errorText'
import { eur, listDate } from '../lib/format'
import { listAllEntries, listFriendNames } from '../lib/friendsDb'
import { entryLabel } from '../lib/ledgerMath'
import { debtsByTransaction, linkedByTransaction } from '../lib/ledgerViews'
import { collapseGroups, fromCents, groupSummary, toCents } from '../lib/parts'
import { readSaved, useSavedState, writeSaved } from '../lib/savedState'
import { parseSmartQuery } from '../lib/smartSearch'
import DayOrderList from './DayOrderList'
import DebtChips from './DebtChips'
import { EmptyState, ErrorNotice, ListSkeleton, Pager } from './Feedback'
import MonthPicker from './MonthPicker'
import MovementButton from './MovementButton'
import TransactionDetailModal from './TransactionDetailModal'
import Segmented from './ui/Segmented'
import { focusRing } from './ui/styles'

const PAGE_SIZE = 25
const NO_FILTERS = { query: '', type: 'all', accountId: '', categoryId: '' }

const signed = (amount, type) => `${type === 'income' ? '+' : '-'}${eur(amount)}`
const toneOf = (type) => (type === 'income' ? 'text-positive' : 'text-negative')
const isFiltered = (view) => view.query.trim() !== '' || view.type !== 'all' || view.accountId !== '' || view.categoryId !== ''
const monthRange = (month) => ({ from: toIsoDate(month), to: toIsoDate(addMonths(month, 1)) })

const dayText = (tx) => listDate(tx.occurred_on, tx.occurred_time)

// Estado da ligação a um amigo que vale a pena dizer; confirmado e cancelado não precisam de aviso.
const LINK_STATUS = {
  pending: 'linked.pending',
  declined: 'linked.declined',
  cancel_requested: 'linked.cancelRequested',
}

// Na lista só se avisa o que ainda falta receber ("Avó deve-te 6,20 €"). O que já
// foi pago, e a que dívidas cada pagamento corresponde, vê-se ao abrir o registo
// (senão cada linha repetia "já pagou" e a lista ficava carregada).
const openDebts = (debts) => (debts ?? []).filter((d) => !d.covers && !d.settled)

// Dívidas de todas as partes de um registo dividido, somadas por pessoa, para a
// linha fechada mostrar "Avó deve-te 6,90 €" sem ser preciso abrir as partes.
function groupDebts(parts, debts) {
  const byKey = new Map()
  for (const p of parts) {
    for (const d of debts.get(p.id) ?? []) {
      const key = `${d.friendId}:${d.kind}`
      const sum = byKey.get(key)
      if (sum) {
        sum.amount = Math.round((sum.amount + d.amount) * 100) / 100
        sum.left = Math.round((sum.left + d.left) * 100) / 100
        sum.settled = sum.settled && d.settled
      } else byKey.set(key, { ...d })
    }
  }
  return openDebts([...byKey.values()])
}

function RowNote({ Icon, tone = 'text-label-2', children }) {
  return (
    <span className={`flex items-center gap-1 text-xs ${tone}`}>
      <Icon size={12} aria-hidden="true" className="shrink-0" />
      <span className="truncate">{children}</span>
    </span>
  )
}

function TransferRow({ tx, onOpen }) {
  const route = `${tx.account_name ?? t('common.account')} → ${tx.counter_account_name ?? t('common.account')}`
  // "Conta como gasto" (ex. investimentos): lê-se como um gasto normal, com a categoria.
  if (tx.counts_as_expense) {
    return (
      <MovementButton
        title={tx.note || tx.category_name || t('common.investment')}
        meta={[dayText(tx), tx.note && (tx.category_name ?? t('common.noCategory')), route]}
        amount={signed(tx.amount, 'expense')}
        tone="text-negative"
        onClick={() => onOpen(tx)}
      />
    )
  }
  return (
    <MovementButton title={tx.note || t('kind.transfer')} meta={[dayText(tx)]} amount={eur(tx.amount)} tone="text-accent" onClick={() => onOpen(tx)}>
      <RowNote Icon={ArrowRightLeft}>{route}</RowNote>
    </MovementButton>
  )
}

function LedgerRow({ tx, onOpen }) {
  const status = LINK_STATUS[tx.ledger_status]
  return (
    <MovementButton
      title={tx.note || entryLabel({ kind: tx.ledger_kind })}
      meta={[dayText(tx)]}
      amount={signed(tx.amount, tx.type)}
      tone={toneOf(tx.type)}
      onClick={() => onOpen(tx)}
    >
      <RowNote Icon={Link2}>{[tx.friend_name, status && t(status)].filter(Boolean).join(' · ')}</RowNote>
    </MovementButton>
  )
}

function TransactionRow({ tx, linked, debts, group, refundOf, refunded, onOpen }) {
  const money = useMoneyText()
  const summary = group?.length > 1 ? groupSummary(group, tx.id) : null
  const open = openDebts(debts)
  const status = LINK_STATUS[linked?.status]
  return (
    <MovementButton
      title={tx.note || tx.category_name || t('common.noNote')}
      meta={[dayText(tx), tx.note && (tx.category_name ?? t('common.noCategory')), tx.account_name ?? t('common.noAccount')]}
      amount={signed(tx.amount, tx.type)}
      tone={toneOf(tx.type)}
      onClick={() => onOpen(tx)}
    >
      {refunded > 0 && (
        <RowNote Icon={Undo2} tone="font-medium text-positive">
          {t('tx.refunded', { value: money(refunded) })}
        </RowNote>
      )}
      {refundOf && <RowNote Icon={Undo2}>{t('tx.refundRow', { name: refundOf })}</RowNote>}
      {summary && (
        <RowNote Icon={Split}>{t('parts.rowBadge', { index: summary.index, count: summary.count, total: money(summary.total) })}</RowNote>
      )}
      {open.length > 0 && <DebtChips debts={open} />}
      {linked && (open.length === 0 || status) && (
        <RowNote Icon={Link2}>{[open.length === 0 && linked.friendName, status && t(status)].filter(Boolean).join(' · ')}</RowNote>
      )}
    </MovementButton>
  )
}

// Registo dividido: uma linha com o total; ao tocar abre as partes por baixo.
function GroupRow({ row, expanded, onToggle, categories, linked, debts, onOpen, onEdit }) {
  const categoryOf = (p) => p.category_name ?? categories.find((c) => c.id === p.category_id)?.name ?? t('common.noCategory')
  const total = fromCents(row.parts.reduce((sum, p) => sum + toCents(p.amount), 0))
  return (
    <>
      <MovementButton
        title={row.title || row.parts.map((p) => p.note || categoryOf(p)).join(' + ')}
        meta={[dayText(row), row.account_name ?? t('common.noAccount')]}
        amount={signed(total, row.type)}
        tone={toneOf(row.type)}
        expanded={expanded}
        onClick={onToggle}
      >
        <DebtChips debts={groupDebts(row.parts, debts)} />
        <span className="flex items-center gap-1 text-xs text-label-2">
          <Split size={12} aria-hidden="true" />
          {t('parts.groupCount', { n: row.parts.length })}
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`transition-transform duration-150 motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`}
          />
        </span>
      </MovementButton>
      {expanded && (
        <ul className="mb-2 ml-3 border-l-2 border-separator pl-3">
          {row.parts.map((p) => {
            const open = openDebts(debts.get(p.id))
            return (
              <li key={p.id}>
                <MovementButton
                  part
                  title={p.note || categoryOf(p)}
                  meta={[p.note && categoryOf(p), open.length === 0 && linked.get(p.id)?.friendName]}
                  amount={signed(p.amount, p.type)}
                  tone="text-label-2"
                  onClick={() => onOpen(p)}
                >
                  <DebtChips debts={open} />
                </MovementButton>
              </li>
            )
          })}
          <li>
            <button
              type="button"
              onClick={() => onEdit(row)}
              className={`flex min-h-11 items-center gap-1.5 rounded-control px-1 text-sm font-semibold text-accent ${focusRing}`}
            >
              <Pencil size={15} aria-hidden="true" /> {t('parts.editEntry')}
            </button>
          </li>
        </ul>
      )}
    </>
  )
}

const TYPES = [
  { value: 'all', labelKey: 'list.all' },
  { value: 'expense', labelKey: 'list.expenses' },
  { value: 'income', labelKey: 'list.incomes' },
]
const SEARCH_DELAY_MS = 300

// Pesquisa enquanto se escreve, em todo o histórico, e um botão que abre os filtros.
function SearchBar({ view, onChange, categories, accounts }) {
  const [text, setText] = useState(view.query)
  const [applied, setApplied] = useState(view.query)
  const [showFilters, setShowFilters] = useState(false)
  if (view.query !== applied) {
    // Mudou por fora ("Limpar filtros"): o campo acompanha.
    setApplied(view.query)
    if (view.query.trim() !== text.trim()) setText(view.query)
  }

  useEffect(() => {
    if (text === view.query) return undefined
    const timer = setTimeout(() => onChange({ query: text }), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [text, view.query, onChange])

  const activeFilters = [view.type !== 'all', view.accountId, view.categoryId].filter(Boolean).length
  const options = view.type === 'all' ? categories : categories.filter((c) => c.type === view.type)

  function setType(type) {
    const keep = type === 'all' || categories.find((c) => c.id === view.categoryId)?.type === type
    onChange({ type, categoryId: keep ? view.categoryId : '' })
  }

  const selectClass = 'min-h-11 w-full min-w-0 rounded-control border-0 bg-fill px-3 text-base text-label focus:ring-2 focus:ring-accent'

  return (
    <div className="space-y-2.5">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          onChange({ query: text })
          e.currentTarget.querySelector('input').blur() // fecha o teclado para se ver a lista
        }}
        className="flex gap-2"
      >
        <div className="relative min-w-0 flex-1">
          <Search size={17} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-label-2" />
          <input
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('list.search')}
            aria-label={t('list.search')}
            className={`min-h-11 w-full rounded-control border-0 bg-fill py-2 pl-9 text-base text-label placeholder:text-label-2 focus:ring-2 focus:ring-accent ${text ? 'pr-11' : 'pr-3'}`}
          />
          {text && (
            <button
              type="button"
              onClick={() => {
                setText('')
                onChange({ query: '' })
              }}
              aria-label={t('list.clearSearch')}
              className={`absolute top-1/2 right-0 flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-label-2 ${focusRing}`}
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowFilters(!showFilters)}
          aria-expanded={showFilters}
          aria-label={activeFilters > 0 ? t('list.filtersOn', { n: activeFilters }) : t('list.filters')}
          className={`flex size-11 shrink-0 items-center justify-center rounded-control ${activeFilters > 0 ? 'bg-accent-fill text-white' : 'bg-fill text-label'} ${focusRing}`}
        >
          <SlidersHorizontal size={19} aria-hidden="true" />
        </button>
      </form>

      {showFilters && (
        <>
          <Segmented label={t('list.filterType')} options={TYPES.map((o) => ({ value: o.value, label: t(o.labelKey) }))} value={view.type} onChange={setType} />
          <select value={view.accountId} onChange={(e) => onChange({ accountId: e.target.value })} aria-label={t('list.filterAccount')} className={selectClass}>
            <option value="">{t('list.allAccounts')}</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select value={view.categoryId} onChange={(e) => onChange({ categoryId: e.target.value })} aria-label={t('list.filterCategory')} className={selectClass}>
            <option value="">{t('list.allCategories')}</option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </>
      )}
    </div>
  )
}

async function readPage({ query, type, accountId, categoryId, month, page }) {
  const { rows, totalCount } = await listMovementsPage({
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
    type,
    accountId,
    categoryId,
    month: monthRange(month),
    search: query.trim() ? parseSmartQuery(query) : null,
  })
  const transactions = rows.filter((r) => r.source === 'transaction')
  const [parts, refunds] = await Promise.all([
    listGroupTransactions(transactions.map((r) => r.group_id)),
    getRefundTotals(transactions.map((r) => r.id)),
  ])
  return { rows, totalCount, parts, refunds: [...refunds] }
}

// Movimentos do mês (ou de todo o histórico, ao pesquisar). `refreshToken` muda quando o Registo grava
// alguma coisa; `onRowChanged` avisa-o do que mudou aqui.
export default function TransactionList({ categories, accounts, refreshToken, onAddFirst, onRowChanged }) {
  // Filtros, mês e página no mesmo estado: mudar um filtro volta à primeira página num só pedido.
  const [view, setView] = useState(() => ({ ...NO_FILTERS, month: monthStart(new Date()), page: 1 }))
  // { rows, totalCount, parts, refunds }. Abre com a primeira página do mês guardada da última vez.
  const [data, setData] = useState(() => {
    const saved = readSaved('movements')
    return saved?.month === monthKey(new Date()) ? saved : null
  })
  const [friends, setFriends] = useSavedState('friendEntries') // { entries, names }
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [friendsError, setFriendsError] = useState('')
  const [reload, setReload] = useState(0)
  const [openTx, setOpenTx] = useState(null)
  // Abrir o registo dividido direto no editor (nome + partes), sem passar por uma parte.
  const [editingGroup, setEditingGroup] = useState(false)
  const [ordering, setOrdering] = useState(false) // arrastar dentro do dia
  const [expanded, setExpanded] = useState(() => new Set())

  const change = useCallback((patch) => setView((v) => ({ ...v, page: 1, ...patch })), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    readPage(view)
      .then((next) => {
        if (cancelled) return
        setData(next)
        setPageError('')
        if (!isFiltered(view) && view.page === 1 && monthKey(view.month) === monthKey(new Date())) {
          writeSaved('movements', { ...next, month: monthKey(view.month) })
        }
      })
      .catch((err) => {
        if (cancelled) return
        // A página deixou de existir (apagou-se a última linha dela): vai para a anterior.
        if (err?.code === 'PGRST103' && view.page > 1) setView((v) => ({ ...v, page: v.page - 1 }))
        else setPageError(errorText(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [view, refreshToken, reload])

  useEffect(() => {
    let cancelled = false
    Promise.all([listAllEntries(), listFriendNames()])
      .then(([entries, names]) => {
        if (cancelled) return
        setFriends({ entries, names: [...names] })
        setFriendsError('')
      })
      .catch((err) => !cancelled && setFriendsError(errorText(err)))
    return () => {
      cancelled = true
    }
  }, [refreshToken, reload, setFriends])

  const refreshList = () => setReload((n) => n + 1)
  function handleChanged() {
    refreshList()
    onRowChanged?.()
  }

  const rows = useMemo(() => data?.rows ?? [], [data])
  const groups = useMemo(() => {
    const map = new Map()
    for (const tx of data?.parts ?? []) map.set(tx.group_id, [...(map.get(tx.group_id) ?? []), tx])
    return map
  }, [data])
  const refunds = useMemo(() => new Map(data?.refunds), [data])
  const { linked, debts } = useMemo(() => {
    const names = new Map(friends?.names)
    return { linked: linkedByTransaction(friends?.entries, names), debts: debtsByTransaction(friends?.entries ?? [], names) }
  }, [friends])

  const searching = view.query.trim() !== ''
  const filtered = isFiltered(view)
  // Com pesquisa ou filtro de categoria só aparecem algumas partes: mostram-se
  // soltas, senão o total da linha não bateria com o que se filtrou.
  const displayRows = useMemo(
    () => (searching || view.categoryId ? rows : collapseGroups(rows, groups)),
    [searching, view.categoryId, rows, groups],
  )

  function toggleGroup(id) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  function open(tx, asGroup = false) {
    setEditingGroup(asGroup)
    setOpenTx(tx)
  }

  if (ordering) {
    return (
      <div className="space-y-3">
        <MonthPicker value={view.month} onChange={(month) => change({ month })} />
        <DayOrderList
          month={monthRange(view.month)}
          onDone={(changed) => {
            setOrdering(false)
            if (changed) refreshList()
          }}
        />
      </div>
    )
  }

  const error = pageError || friendsError
  const ready = data && friends
  const count = data?.totalCount ?? 0

  return (
    <div className="space-y-3">
      <SearchBar view={view} onChange={change} categories={categories} accounts={accounts} />

      {!searching && <MonthPicker value={view.month} onChange={(month) => change({ month })} />}

      <ErrorNotice message={error} onRetry={refreshList} />

      {/* Sem resultados, o aviso em baixo já o diz e já tem o botão: aqui fica só para o leitor de ecrã. */}
      {ready && (
        <div className={count === 0 ? 'sr-only' : 'flex min-h-6 items-center justify-between text-xs text-label-2'}>
          <span className="amount" role="status">
            {t(searching ? (count === 1 ? 'list.found1' : 'list.foundN') : count === 1 ? 'list.count1' : 'list.countN', { n: count })}
          </span>
          {count > 0 && filtered ? (
            <button type="button" onClick={() => change(NO_FILTERS)} className={`-my-2 min-h-11 rounded-control px-1 font-medium text-accent ${focusRing}`}>
              {t('list.clearFilters')}
            </button>
          ) : (
            count > 1 && (
              <button
                type="button"
                onClick={() => setOrdering(true)}
                className={`-my-2 flex min-h-11 items-center gap-1 rounded-control px-1 font-medium text-accent ${focusRing}`}
              >
                <ArrowUpDown size={15} aria-hidden="true" /> {t('order.button')}
              </button>
            )
          )}
        </div>
      )}

      {/* Ao pesquisar, a lista ocupa pelo menos o ecrã: com poucos resultados a página encolhia e o
          campo fugia do sítio enquanto se escrevia. */}
      <div className={searching ? 'min-h-dvh' : ''}>
        {!ready ? (
          !error && <ListSkeleton rows={5} />
        ) : rows.length === 0 ? (
          !loading && (
            <EmptyState
              title={filtered ? t('list.noMatch') : t('list.emptyMonth', { month: monthText(view.month) })}
              description={t(filtered ? 'list.searchHelp' : 'list.emptyHelp')}
              actionLabel={t(filtered ? 'list.clearFilters' : 'list.addFirst')}
              onAction={filtered ? () => change(NO_FILTERS) : onAddFirst}
            />
          )
        ) : (
          <>
            <ul className={`divide-y divide-separator transition-opacity duration-150 ${loading ? 'opacity-60' : ''}`}>
              {displayRows.map((tx) => (
                <li key={`${tx.source}:${tx.id}`}>
                  {tx.source === 'group' ? (
                    <GroupRow
                      row={tx}
                      expanded={expanded.has(tx.group_id)}
                      onToggle={() => toggleGroup(tx.group_id)}
                      categories={categories}
                      linked={linked}
                      debts={debts}
                      onOpen={open}
                      onEdit={(g) => open(g.parts[0], true)}
                    />
                  ) : tx.source === 'transfer' ? (
                    <TransferRow tx={tx} onOpen={open} />
                  ) : tx.source === 'ledger' ? (
                    <LedgerRow tx={tx} onOpen={open} />
                  ) : (
                    <TransactionRow
                      tx={tx}
                      linked={linked.get(tx.id)}
                      debts={debts.get(tx.id)}
                      refunded={refunds.get(tx.id)}
                      refundOf={tx.refund_category_id && categories.find((c) => c.id === tx.refund_category_id)?.name}
                      group={tx.group_id && groups.get(tx.group_id)}
                      onOpen={open}
                    />
                  )}
                </li>
              ))}
            </ul>
            <Pager page={view.page} totalPages={Math.ceil(count / PAGE_SIZE)} onChange={(page) => change({ page })} />
          </>
        )}
      </div>

      <TransactionDetailModal
        tx={openTx}
        categories={categories}
        accounts={accounts}
        linkedEntry={openTx ? linked.get(openTx.id) : undefined}
        debts={openTx ? debts.get(openTx.id) : undefined}
        group={openTx?.group_id ? groups.get(openTx.group_id) : undefined}
        startSplitting={editingGroup}
        onClose={() => {
          setOpenTx(null)
          setEditingGroup(false)
        }}
        onChanged={handleChanged}
      />
    </div>
  )
}
