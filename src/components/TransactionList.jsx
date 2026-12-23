import { t } from '../i18n'
import { ArrowRightLeft, ArrowUpDown, ChevronDown, Link2, Pencil, Search, Split, Undo2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { getRefundTotals, listGroupTransactions, listMovementsPage, supportsManualOrder, supportsTransactionGroups } from '../lib/db'
import { getDebtStatesForTransactions, getLedgerEntriesForTransactions } from '../lib/friendsDb'
import { addMonths, monthLabel, monthStart, toIsoDate } from '../lib/dates'
import { entryLabel } from '../lib/ledgerMath'
import { collapseGroups, fromCents, groupSummary, toCents } from '../lib/parts'
import { parseSmartQuery } from '../lib/smartSearch'
import { EmptyState, ErrorNotice, ListSkeleton, Pager } from './Feedback'
import Money from './Money'
import MonthPicker from './MonthPicker'
import TransactionDetailModal from './TransactionDetailModal'
import DayOrderList from './DayOrderList'
import DebtChips from './DebtChips'
import Segmented from './ui/Segmented'
import { eur, ptDate } from '../lib/format'
import { errorText } from '../lib/errorText'

const PAGE_SIZE = 25

function formatAmount(amount, type) {
  const sign = type === 'income' ? '+' : '-'
  return `${sign}${eur(amount)}`
}

// Texto extra junto ao nome do amigo na ligação — só para estados que valem a pena
// destacar; confirmado/cancelado não precisam de aviso (fica só o nome).
const LINKED_BADGE_TEXT = {
  pending: 'linked.pending',
  declined: 'linked.declined',
  cancel_requested: 'linked.cancelRequested',
}

// As margens negativas deixam o realce passar o texto dos dois lados sem o deslocar.
const rowButtonClass =
  '-mx-3 flex w-[calc(100%+1.5rem)] min-h-14 select-none items-center justify-between gap-3 rounded-control px-3 py-2 text-left transition-[background-color,scale] duration-150 ease-out [-webkit-touch-callout:none] hover:bg-fill active:scale-[0.985] active:bg-accent/15 motion-reduce:transition-none motion-reduce:active:scale-100'

// Todas as linhas são só de leitura e clicáveis: abrem o modal de detalhe, que
// trata de edição/apagar com as regras certas para cada tipo de movimento.
function TransferRow({ tx, onOpen }) {
  // "Conta como gasto" (ex. investimentos): mesma transferência, mas lê-se como
  // um gasto normal — vermelho, categoria em vez da seta de conta a conta.
  if (tx.counts_as_expense) {
    return (
      <li>
        <button type="button" onClick={() => onOpen(tx)} className={rowButtonClass}>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-label">
              {tx.note || tx.category_name || t('common.investment')}
            </p>
            <p className="flex items-center gap-1 truncate text-xs text-label-2">
              {ptDate(tx.occurred_on)}
              {tx.note && ` · ${tx.category_name ?? t('common.noCategory')}`} · {tx.account_name ?? t('common.account')}
              <ArrowRightLeft size={11} aria-hidden="true" className="shrink-0" />
              {tx.counter_account_name ?? t('common.account')}
            </p>
          </div>
          <span className="shrink-0 text-sm font-semibold text-negative">
            <Money>{formatAmount(tx.amount, 'expense')}</Money>
          </span>
        </button>
      </li>
    )
  }

  return (
    <li>
      <button type="button" onClick={() => onOpen(tx)} className={rowButtonClass}>
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 truncate text-sm font-medium text-label">
            <ArrowRightLeft size={13} className="shrink-0 text-accent" />
            {tx.note || t('kind.transfer')}
          </p>
          <p className="truncate text-xs text-label-2">
            {ptDate(tx.occurred_on)} · {tx.account_name ?? t('common.account')} → {tx.counter_account_name ?? t('common.account')}
          </p>
        </div>
        <span className="shrink-0 text-sm font-semibold text-accent">
          <Money>{eur(tx.amount)}</Money>
        </span>
      </button>
    </li>
  )
}

function LedgerMovementRow({ tx, onOpen }) {
  return (
    <li>
      <button type="button" onClick={() => onOpen(tx)} className={rowButtonClass}>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-label">
            {tx.note || entryLabel(tx.ledger_kind)}
          </p>
          <p className="flex items-center gap-1 text-xs text-label-2">
            {ptDate(tx.occurred_on)}
            <Link2 size={11} aria-hidden="true" className="shrink-0" />
            {tx.friend_name}
            {LINKED_BADGE_TEXT[tx.ledger_status] ? ` · ${t(LINKED_BADGE_TEXT[tx.ledger_status])}` : ''}
          </p>
        </div>
        <span className={`shrink-0 text-sm font-semibold ${tx.type === 'income' ? 'text-positive' : 'text-negative'}`}>
          <Money>{formatAmount(tx.amount, tx.type)}</Money>
        </span>
      </button>
    </li>
  )
}

function TransactionRow({ tx, linkedEntry, debts, group, refundOf, refunded, onOpen }) {
  const summary = tx.group_id && group?.length > 1 ? groupSummary(group, tx.id) : null
  return (
    <li>
      <button type="button" onClick={() => onOpen(tx)} className={rowButtonClass}>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-label">
            {tx.note || tx.category_name || t('common.noNote')}
          </p>
          <p className="truncate text-xs text-label-2">
            {ptDate(tx.occurred_on)}
            {tx.occurred_time && ` ${tx.occurred_time.slice(0, 5)}`}
            {tx.note && ` · ${tx.category_name ?? t('common.noCategory')}`} · {tx.account_name ?? t('common.noAccount')}
          </p>
          {refunded > 0 && (
            <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-positive">
              <Undo2 size={11} aria-hidden="true" />
              {t('tx.refunded', { value: eur(refunded) })}
            </p>
          )}
          {refundOf && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-label-2">
              <Undo2 size={11} aria-hidden="true" />
              {t('tx.refundRow', { name: refundOf })}
            </p>
          )}
          {summary && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-label-2">
              <Split size={11} aria-hidden="true" />
              {t('parts.rowBadge', { index: summary.index, count: summary.count, total: eur(summary.total) })}
            </p>
          )}
          {openDebts(debts).length > 0 ? (
            <DebtChips debts={openDebts(debts)} className="mt-0.5" />
          ) : (
            linkedEntry && (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-label-2">
                <Link2 size={11} aria-hidden="true" />
                {linkedEntry.friendName}
                {LINKED_BADGE_TEXT[linkedEntry.status] ? ` · ${t(LINKED_BADGE_TEXT[linkedEntry.status])}` : ''}
              </p>
            )
          )}
          {openDebts(debts).length > 0 && LINKED_BADGE_TEXT[linkedEntry?.status] && (
            <p className="text-xs text-label-2">{t(LINKED_BADGE_TEXT[linkedEntry.status])}</p>
          )}
        </div>
        <span className={`shrink-0 text-sm font-semibold ${tx.type === 'income' ? 'text-positive' : 'text-negative'}`}>
          <Money>{formatAmount(tx.amount, tx.type)}</Money>
        </span>
      </button>
    </li>
  )
}

// Na lista só se avisa o que ainda falta receber ("Avó deve-te 6,20 €"). O que já
// foi pago, e a que dívidas cada pagamento corresponde, vê-se ao abrir o registo
// (senão cada linha repetia "já pagou" e a lista ficava carregada).
const openDebts = (debts) => (debts ?? []).filter((d) => !d.covers && !d.settled)

// Dívidas de todas as partes de um registo dividido, somadas por pessoa, para a
// linha fechada mostrar "Avó deve-te 6,90 €" sem ser preciso abrir as partes.
function groupDebts(parts, debtStates) {
  const byKey = new Map()
  for (const p of parts) {
    for (const d of debtStates.get(p.id) ?? []) {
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

// Registo dividido: uma linha com o total; ao tocar abre as partes por baixo.
function GroupRow({ row, expanded, onToggle, categories, linkedEntries, debtStates, onOpen, onEdit }) {
  const catName = (p) => p.category_name ?? categories.find((c) => c.id === p.category_id)?.name
  const totalCents = row.parts.reduce((s, p) => s + toCents(p.amount), 0)
  const title = row.title || row.parts.map((p) => p.note || catName(p)).filter(Boolean).join(' + ') || t('common.noNote')
  return (
    <li>
      <button type="button" onClick={onToggle} aria-expanded={expanded} className={rowButtonClass}>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-label">{title}</p>
          <p className="flex items-center gap-1 truncate text-xs text-label-2">
            {ptDate(row.occurred_on)}
            {row.occurred_time && ` ${row.occurred_time.slice(0, 5)}`} · {row.account_name ?? t('common.noAccount')}
          </p>
          <DebtChips debts={groupDebts(row.parts, debtStates)} className="mt-0.5" />
          <p className="mt-0.5 flex items-center gap-1 text-xs text-label-2">
            <Split size={11} aria-hidden="true" />
            {t('parts.groupCount', { n: row.parts.length })}
            <ChevronDown size={12} aria-hidden="true" className={`transition-transform duration-150 ${expanded ? 'rotate-180' : ''}`} />
          </p>
        </div>
        <span className={`shrink-0 text-sm font-semibold ${row.type === 'income' ? 'text-positive' : 'text-negative'}`}>
          <Money>{formatAmount(fromCents(totalCents), row.type)}</Money>
        </span>
      </button>
      {expanded && (
        <ul className="mb-2 ml-3 space-y-0.5 border-l-2 border-separator pl-3">
          {row.parts.map((p) => {
            const linked = linkedEntries.get(p.id)
            return (
              <li key={p.id}>
                <button type="button" onClick={() => onOpen(p)} className={rowButtonClass}>
                  <div className="min-w-0">
                    <p className="truncate text-sm text-label">{p.note || catName(p) || t('common.noNote')}</p>
                    <p className="truncate text-xs text-label-2">
                      {p.note && (catName(p) ?? t('common.noCategory'))}
                      {linked && !openDebts(debtStates.get(p.id)).length && `${p.note ? ' · ' : ''}${linked.friendName}`}
                    </p>
                    <DebtChips debts={openDebts(debtStates.get(p.id))} />
                  </div>
                  <span className="shrink-0 text-sm text-label-2">
                    <Money>{formatAmount(p.amount, p.type)}</Money>
                  </span>
                </button>
              </li>
            )
          })}
          <li>
            <button type="button" onClick={() => onEdit(row)} className="flex min-h-11 items-center gap-1.5 px-1 text-sm font-semibold text-accent">
              <Pencil size={14} aria-hidden="true" /> {t('parts.editEntry')}
            </button>
          </li>
        </ul>
      )}
    </li>
  )
}

const TYPE_OPTIONS = [
  { value: 'all', labelKey: 'list.all' },
  { value: 'expense', labelKey: 'list.expenses' },
  { value: 'income', labelKey: 'list.incomes' },
]

const fieldClass =
  'w-full rounded-control border-0 bg-fill px-3 text-label focus:ring-2 focus:ring-accent text-sm'

function TransactionFilters({ filters, onChange, categories, accounts }) {
  const categoryOptions =
    filters.type === 'all' ? categories : categories.filter((c) => c.type === filters.type)

  function setType(type) {
    const stillValid =
      type === 'all' ||
      !filters.categoryId ||
      categories.find((c) => c.id === filters.categoryId)?.type === type
    onChange({ ...filters, type, categoryId: stillValid ? filters.categoryId : '' })
  }

  // O texto só vira pesquisa ao carregar Enter (ou ao limpar) — pesquisar a cada
  // pausa recarregava a lista e fazia a página saltar enquanto se escrevia.
  const [draft, setDraft] = useState(filters.query)
  useEffect(() => {
    setDraft(filters.query)
  }, [filters.query])

  function submitSearch(e) {
    e.preventDefault()
    onChange({ ...filters, query: draft })
  }

  return (
    <div className="space-y-2.5">
      <form onSubmit={submitSearch} className="relative">
        <Search
          size={17}
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-label-2"
        />
        <input
          type="search"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
            // Apagar tudo (inclui o "x" nativo do type=search) repõe a lista de imediato.
            if (e.target.value === '' && filters.query !== '') onChange({ ...filters, query: '' })
          }}
          enterKeyHint="search"
          placeholder={t('list.search')}
          aria-label={t('list.searchAria')}
          className={`w-full rounded-control border-0 bg-fill py-2 pl-9 text-label placeholder:text-label-2 focus:ring-2 focus:ring-accent ${draft ? 'pr-11' : 'pr-3'}`}
        />
        {draft && (
          <button
            type="button"
            onClick={() => {
              setDraft('')
              onChange({ ...filters, query: '' })
            }}
            aria-label={t('list.clearSearch')}
            className="absolute right-0 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-label-2"
          >
            <X size={15} aria-hidden="true" />
          </button>
        )}
      </form>

      <Segmented label={t('list.filterType')} options={TYPE_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) }))} value={filters.type} onChange={setType} />

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <select
          value={filters.accountId}
          onChange={(e) => onChange({ ...filters, accountId: e.target.value })}
          aria-label={t('list.filterAccount')}
          className={fieldClass}
        >
          <option value="">{t('list.allAccounts')}</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select
          value={filters.categoryId}
          onChange={(e) => onChange({ ...filters, categoryId: e.target.value })}
          aria-label={t('list.filterCategory')}
          className={fieldClass}
        >
          <option value="">{t('list.allCategories')}</option>
          {categoryOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}

const EMPTY_FILTERS = { query: '', type: 'all', accountId: '', categoryId: '' }

export default function TransactionList({ categories, accounts, refreshToken, onAddFirst, onRowChanged }) {
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [selectedMonth, setSelectedMonth] = useState(() => monthStart(new Date()))
  const [rows, setRows] = useState([])
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  // Um só modal de cada vez: abrir outro fecha o anterior (é só trocar o tx).
  const [modalTx, setModalTx] = useState(null)
  // Abrir o registo dividido direto no editor (nome + partes), sem passar por uma parte.
  const [editingGroup, setEditingGroup] = useState(false)
  // {transactionId: entry} para a página atual — um só pedido por página, não um por linha.
  const [linkedEntries, setLinkedEntries] = useState(new Map())
  const [debtStates, setDebtStates] = useState(new Map())
  const [refundTotals, setRefundTotals] = useState(new Map())
  // Modo "Ordenar" (arrastar dentro do dia). Só aparece se a base de dados já
  // tiver a coluna da ordem manual (migração 20261201000000).
  const [ordering, setOrdering] = useState(false)
  const [canOrder, setCanOrder] = useState(false)
  const [orderToken, setOrderToken] = useState(0)
  // "Dividir em partes" (migração 20261202000000) e as partes de cada grupo
  // visível na página: {group_id: [transações]}.
  const [canSplit, setCanSplit] = useState(false)
  const [groups, setGroups] = useState(new Map())
  const [expandedGroups, setExpandedGroups] = useState(new Set())

  useEffect(() => {
    let cancelled = false
    supportsTransactionGroups()
      .then((ok) => {
        if (!cancelled) setCanSplit(ok)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const ids = [...new Set(rows.map((r) => r.group_id).filter(Boolean))]
    if (ids.length === 0) {
      setGroups(new Map())
      return
    }
    let cancelled = false
    listGroupTransactions(ids)
      .then((list) => {
        if (cancelled) return
        const map = new Map()
        for (const tx of list) map.set(tx.group_id, [...(map.get(tx.group_id) ?? []), tx])
        setGroups(map)
      })
      .catch(() => {
        if (!cancelled) setGroups(new Map())
      })
    return () => {
      cancelled = true
    }
  }, [rows])

  useEffect(() => {
    let cancelled = false
    supportsManualOrder()
      .then((ok) => {
        if (!cancelled) setCanOrder(ok)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const parsedSmart = useMemo(() => parseSmartQuery(filters.query), [filters.query])

  // Por omissão a lista fica presa ao mês selecionado (como o resto da app),
  // em vez de mostrar tudo desde sempre. Uma pesquisa com data explícita (ex.
  // "maio 2025") é mais específica, por isso tem prioridade sobre o mês.
  const smart = useMemo(() => {
    if (parsedSmart.dateFrom || parsedSmart.dateTo) return parsedSmart
    return {
      ...parsedSmart,
      dateFrom: toIsoDate(selectedMonth),
      dateTo: toIsoDate(addMonths(selectedMonth, 1)),
    }
  }, [parsedSmart, selectedMonth])

  // Ligações a amigos da página atual, visíveis sempre (não só ao editar/apagar) — só
  // para transações reais ligadas (os próprios movimentos "ledger" já se mostram a si
  // mesmos, não precisam de ir buscar mais nada).
  useEffect(() => {
    const groupIds = [...groups.values()].flat().map((g) => g.id)
    const ids = [...new Set([...rows.filter((r) => r.source === 'transaction').map((r) => r.id), ...groupIds])]
    if (ids.length === 0) {
      setLinkedEntries(new Map())
      setDebtStates(new Map())
      setRefundTotals(new Map())
      return
    }
    let cancelled = false
    getRefundTotals(ids)
      .then((map) => {
        if (!cancelled) setRefundTotals(map)
      })
      .catch(() => {
        if (!cancelled) setRefundTotals(new Map())
      })
    getDebtStatesForTransactions(ids)
      .then((map) => {
        if (!cancelled) setDebtStates(map)
      })
      .catch(() => {
        if (!cancelled) setDebtStates(new Map())
      })
    getLedgerEntriesForTransactions(ids)
      .then((map) => {
        if (!cancelled) setLinkedEntries(map)
      })
      .catch(() => {
        if (!cancelled) setLinkedEntries(new Map())
      })
    return () => {
      cancelled = true
    }
  }, [rows, groups])

  async function loadPage(offset) {
    const { rows: pageRows, totalCount: count } = await listMovementsPage({
      limit: PAGE_SIZE,
      offset,
      type: filters.type,
      accountId: filters.accountId,
      categoryId: filters.categoryId,
      smart,
    })
    return { pageRows, count }
  }

  // Mudar filtros, mês ou pesquisa volta sempre à primeira página e fecha o modal aberto.
  useEffect(() => {
    setPage(1)
    setModalTx(null)
  }, [filters.type, filters.accountId, filters.categoryId, filters.query, selectedMonth, refreshToken])

  useEffect(() => {
    let cancelled = false
    async function run() {
      setLoading(true)
      setError('')
      try {
        const { pageRows, count } = await loadPage((page - 1) * PAGE_SIZE)
        if (cancelled) return
        setRows(pageRows)
        setTotalCount(count)
      } catch (err) {
        if (!cancelled) setError(errorText(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    run()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.type, filters.accountId, filters.categoryId, filters.query, selectedMonth, refreshToken, page, orderToken])

  function handleUpdated(updatedTx) {
    setRows((prev) => prev.map((r) => (r.id === updatedTx.id ? updatedTx : r)))
    onRowChanged?.()
  }

  function handleDeleted(id) {
    setRows((prev) => prev.filter((r) => r.id !== id))
    setTotalCount((prev) => Math.max(0, prev - 1))
    onRowChanged?.()
  }

  // Após "Desfazer" recriar a transação (com novo id), a forma mais simples e
  // correta de a voltar a mostrar é recarregar a primeira página — evita ter
  // de adivinhar a posição de ordenação certa entre as linhas já carregadas.
  async function handleRestored() {
    try {
      const { pageRows, count } = await loadPage(0)
      setPage(1)
      setRows(pageRows)
      setTotalCount(count)
    } catch (err) {
      setError(errorText(err))
    }
    onRowChanged?.()
  }

  const hasActiveFilters =
    filters.query.trim() !== '' || filters.type !== 'all' || filters.accountId !== '' || filters.categoryId !== ''

  // Com pesquisa ou filtro de categoria só aparecem algumas partes: mostram-se
  // soltas, senão o total da linha não bateria com o que se filtrou.
  const collapse = filters.query.trim() === '' && filters.categoryId === ''
  const displayRows = useMemo(() => (collapse ? collapseGroups(rows, groups) : rows), [collapse, rows, groups])

  function toggleGroup(id) {
    setExpandedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  if (ordering) {
    return (
      <div className="space-y-3">
        <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
        <DayOrderList
          dateFrom={toIsoDate(selectedMonth)}
          dateTo={toIsoDate(addMonths(selectedMonth, 1))}
          onDone={(changed) => {
            setOrdering(false)
            if (changed) setOrderToken((n) => n + 1)
          }}
        />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />

      <TransactionFilters
        filters={filters}
        onChange={setFilters}
        categories={categories}
        accounts={accounts}
      />

      <div className="flex min-h-6 items-center justify-between text-[0.8125rem] text-label-2" aria-live="polite">
        <span className="amount">{t(totalCount === 1 ? 'list.count1' : 'list.countN', { n: totalCount })}</span>
        {hasActiveFilters ? (
          <button
            type="button"
            onClick={() => setFilters(EMPTY_FILTERS)}
            className="-my-2 min-h-11 px-1 font-medium text-accent"
          >
            {t('list.clearFilters')}
          </button>
        ) : (
          canOrder &&
          totalCount > 1 && (
            <button
              type="button"
              onClick={() => {
                setModalTx(null)
                setOrdering(true)
              }}
              className="-my-2 flex min-h-11 items-center gap-1 px-1 font-medium text-accent"
            >
              <ArrowUpDown size={15} aria-hidden="true" /> {t('order.button')}
            </button>
          )
        )}
      </div>

      {/* Skeleton só no primeiro carregamento: a trocar a lista por 5 linhas a cada
          recarga a página encolhia e o scroll saltava. */}
      {loading && rows.length === 0 ? (
        <ListSkeleton rows={5} />
      ) : error ? (
        <ErrorNotice message={error} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={hasActiveFilters ? t('list.noMatch') : t('list.emptyMonth', { month: monthLabel(selectedMonth) })}
          description={
            hasActiveFilters
              ? t('list.searchHelp')
              : t('list.emptyHelp')
          }
          actionLabel={hasActiveFilters ? t('list.clearFilters') : t('list.addFirst')}
          onAction={hasActiveFilters ? () => setFilters(EMPTY_FILTERS) : onAddFirst}
        />
      ) : (
        <>
          <ul
            className={`divide-y divide-separator transition-opacity duration-150 ${
              loading ? 'opacity-60' : ''
            }`}
          >
            {displayRows.map((tx) =>
              tx.source === 'group' ? (
                <GroupRow
                  key={tx.id}
                  row={tx}
                  expanded={expandedGroups.has(tx.group_id)}
                  onToggle={() => toggleGroup(tx.group_id)}
                  categories={categories}
                  linkedEntries={linkedEntries}
                  debtStates={debtStates}
                  onOpen={(p) => {
                    setEditingGroup(false)
                    setModalTx(p)
                  }}
                  onEdit={(g) => {
                    setEditingGroup(true)
                    setModalTx(g.parts[0])
                  }}
                />
              ) : tx.source === 'transfer' ? (
                <TransferRow key={tx.id} tx={tx} onOpen={setModalTx} />
              ) : tx.source === 'ledger' ? (
                <LedgerMovementRow key={tx.id} tx={tx} onOpen={setModalTx} />
              ) : (
                <TransactionRow
                  key={tx.id}
                  tx={tx}
                  linkedEntry={linkedEntries.get(tx.id)}
                  debts={debtStates.get(tx.id)}
                  refunded={refundTotals.get(tx.id)}
                  refundOf={tx.refund_category_id ? categories.find((c) => c.id === tx.refund_category_id)?.name : undefined}
                  group={tx.group_id ? groups.get(tx.group_id) : undefined}
                  onOpen={setModalTx}
                />
              ),
            )}
          </ul>
          <Pager page={page} totalPages={Math.ceil(totalCount / PAGE_SIZE)} onChange={setPage} />
        </>
      )}

      <TransactionDetailModal
        tx={modalTx}
        categories={categories}
        accounts={accounts}
        linkedEntry={modalTx ? linkedEntries.get(modalTx.id) : undefined}
        debts={modalTx ? debtStates.get(modalTx.id) : undefined}
        group={modalTx?.group_id ? groups.get(modalTx.group_id) : undefined}
        canSplit={canSplit}
        startSplitting={editingGroup}
        onPartsSaved={() => {
          setOrderToken((n) => n + 1)
          onRowChanged?.()
        }}
        onClose={() => {
          setModalTx(null)
          setEditingGroup(false)
        }}
        onUpdated={handleUpdated}
        onDeleted={handleDeleted}
        onRestored={handleRestored}
        onRowChanged={onRowChanged}
      />
    </div>
  )
}
