import { ChevronRight, Download } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { EmptyState, ErrorNotice, PageSkeleton } from '../components/Feedback'
import QuickEntryForm from '../components/QuickEntryForm'
import TransactionList from '../components/TransactionList'
import { useToast } from '../context/toastContext'
import { downloadCsv, toCsv } from '../lib/csv'
import { addMonths, monthLabel, monthStart, today, toIsoDate } from '../lib/dates'
import {
  listAccounts,
  listAllTransactionsForExport,
  listBudgets,
  listCategories,
  listTransactions,
  listTransactionsInRange,
} from '../lib/db'
import Money from '../components/Money'
import Card from '../components/Card'
import RecurringDueCard from '../components/RecurringDueCard'
import InstallHint from '../components/InstallHint'
import FirstSteps from '../components/FirstSteps'
import MonthRecapCard from '../components/MonthRecapCard'
import { RECAP_DAYS, shouldShowRecap, topExpenseCategory } from '../lib/monthRecap'
import PageHeader from '../components/ui/PageHeader'
import { eurSigned } from '../lib/format'
import { applyFriendShares, monthTotals } from '../lib/monthTotals'
import { listForgivenessInRange, listFriendSharesByTransaction, listOwedExpensesInRange } from '../lib/friendsDb'
import { owedExpensesAsTransactions } from '../lib/owedExpenses'
import { applyRefunds } from '../lib/refunds'
import { forgivenessAsTransactions } from '../lib/forgiveness'
import { categoriesForTotals, splitFriendShares } from '../lib/appSettings'
import { t } from '../i18n'
import { errorText } from '../lib/errorText'

export default function Dashboard() {
  const navigate = useNavigate()
  const [accounts, setAccounts] = useState([])
  const [categories, setCategories] = useState([])
  const [transactions, setTransactions] = useState([])
  const [monthSummary, setMonthSummary] = useState(null)
  const [hasBudget, setHasBudget] = useState(true)
  const [recap, setRecap] = useState(null)
  const [refreshToken, setRefreshToken] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [exporting, setExporting] = useState(false)
  const toast = useToast()

  const loadAll = useCallback(async () => {
    setLoadError('')
    try {
      const currentMonthIso = toIsoDate(monthStart(new Date()))
      const [accs, cats, txs, monthTxs] = await Promise.all([
        listAccounts(),
        listCategories(),
        listTransactions({ limit: 50 }),
        listTransactionsInRange({
          from: currentMonthIso,
          to: toIsoDate(addMonths(monthStart(new Date()), 1)),
        }),
      ])
      setAccounts(accs)
      setCategories(cats)
      setTransactions(txs)
      // Empréstimos e devoluções ficam fora do saldo do mês (ver monthTotals),
      // a menos que o utilizador escolha o contrário nas Definições (appSettings).
      const totalsCats = categoriesForTotals(cats)
      const sharesFor = (list) =>
        splitFriendShares()
          ? listFriendSharesByTransaction(list.map((t) => t.id)).catch(() => new Map())
          : Promise.resolve(new Map())
      const shares = await sharesFor(monthTxs)
      // Dívidas perdoadas contam no dia do registo (lib/forgiveness.js).
      const monthRange = { from: currentMonthIso, to: toIsoDate(addMonths(monthStart(new Date()), 1)) }
      const monthForgiven = await listForgivenessInRange(monthRange).catch(() => [])
      const monthOwed = await listOwedExpensesInRange(monthRange).catch(() => [])
      setMonthSummary(
        monthTotals([...applyFriendShares(applyRefunds(monthTxs, cats), shares, totalsCats), ...(splitFriendShares() ? [...forgivenessAsTransactions(monthForgiven), ...owedExpensesAsTransactions(monthOwed, cats)] : [])], totalsCats),
      )
      // Primeiros passos: só precisa de saber se já há orçamento (falha = não mostra o passo).
      const budgets = await listBudgets().catch(() => null)
      setHasBudget(budgets ? budgets.length > 0 : true)

      // Resumo do mês passado: só nos primeiros dias do mês. Falhar não estraga o Registo.
      try {
        const now = new Date()
        if (now.getDate() <= RECAP_DAYS) {
          const prevStart = addMonths(monthStart(now), -1)
          const prevTxs = await listTransactionsInRange({ from: toIsoDate(prevStart), to: currentMonthIso })
          const prevShares = await sharesFor(prevTxs)
          const prevForgiven = await listForgivenessInRange({ from: toIsoDate(prevStart), to: currentMonthIso }).catch(() => [])
          const prevOwed = await listOwedExpensesInRange({ from: toIsoDate(prevStart), to: currentMonthIso }).catch(() => [])
          const prevAdjusted = [...applyFriendShares(applyRefunds(prevTxs, cats), prevShares, totalsCats), ...(splitFriendShares() ? [...forgivenessAsTransactions(prevForgiven), ...owedExpensesAsTransactions(prevOwed, cats)] : [])]
          const totals = monthTotals(prevAdjusted, totalsCats)
          setRecap(
            shouldShowRecap({ day: now.getDate(), income: totals.income, expense: totals.expense })
              ? {
                  monthKey: toIsoDate(prevStart).slice(0, 7),
                  monthLabel: monthLabel(prevStart),
                  income: totals.income,
                  expense: totals.expense,
                  top: topExpenseCategory(prevAdjusted, totalsCats),
                }
              : null,
          )
        } else {
          setRecap(null)
        }
      } catch {
        setRecap(null)
      }
    } catch (err) {
      setLoadError(errorText(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  async function handleExport() {
    setExporting(true)
    try {
      const all = await listAllTransactionsForExport()
      const tipoLabel = { income: t('kind.income'), expense: t('kind.expense'), transfer: t('kind.transfer') }
      const csv = toCsv(all, [
        { label: t('csv.date'), value: (tx) => tx.occurred_on },
        { label: t('csv.type'), value: (tx) => (tx.source === 'ledger' ? t('csv.friendEntry', { name: tx.friend_name }) : (tipoLabel[tx.type] ?? tx.type)) },
        { label: t('csv.amount'), value: (tx) => Number(tx.amount).toFixed(2) },
        { label: t('csv.category'), value: (tx) => tx.category_name ?? '' },
        { label: t('csv.account'), value: (tx) => tx.account_name ?? '' },
        { label: t('csv.toAccount'), value: (tx) => tx.counter_account_name ?? '' },
        { label: t('csv.note'), value: (tx) => tx.note ?? '' },
      ])
      downloadCsv(`stingy-transacoes-${today()}.csv`, csv)
      toast.success(t('dash.exported', { n: all.length }))
    } catch (err) {
      toast.error(t('dash.exportFailed', { msg: errorText(err) }))
    } finally {
      setExporting(false)
    }
  }

  // Leva o utilizador ao formulário de registo (call-to-action do estado vazio).
  function focusQuickEntry() {
    const input = document.getElementById('quick-entry-amount')
    input?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    input?.focus({ preventScroll: true })
  }

  if (loading) {
    return (
      <>
        <PageHeader title={t('nav.register')} />
        <PageSkeleton />
      </>
    )
  }

  // Só ocupa a página toda se nunca houve dados; num refresh falhado mantém-se o
  // conteúdo já carregado e mostra-se um aviso por cima.
  if (loadError && accounts.length === 0) {
    return (
      <>
        <PageHeader title={t('nav.register')} />
        <ErrorNotice message={loadError} onRetry={loadAll} />
      </>
    )
  }

  if (accounts.length === 0 || categories.length === 0) {
    return (
      <>
        <PageHeader title={t('nav.register')} />
        <EmptyState
          title={t('dash.noDefaults.title')}
          description={t('dash.noDefaults.body')}
        />
      </>
    )
  }

  const saldo = monthSummary ? monthSummary.income - monthSummary.expense : 0
  // Abaixo de meio cêntimo é zero (ver a mesma nota em Balance.jsx): evita o
  // "-0,00 €" a vermelho que a soma em vírgula flutuante podia dar.
  const saldoTone = Math.abs(saldo) < 0.005 ? 'text-label' : saldo > 0 ? 'text-positive' : 'text-negative'

  return (
    <>
      <PageHeader title={t('nav.register')} />

      {loadError && <ErrorNotice message={loadError} onRetry={loadAll} />}

      <InstallHint />

      {recap && <MonthRecapCard recap={recap} />}

      <FirstSteps hasTransactions={transactions.length > 0} hasBudget={hasBudget} onAddFirst={focusQuickEntry} />

      {monthSummary && (monthSummary.income > 0 || monthSummary.expense > 0) && (
        <button
          type="button"
          onClick={() => navigate('/balanco')}
          className="pressable flex min-h-16 w-full items-center justify-between gap-3 rounded-group bg-surface px-4 py-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
        >
          <div className="min-w-0">
            <p className="text-[0.8125rem] text-label-2">{t('dash.monthBalance')}</p>
            <p className={`amount display truncate text-[1.625rem] leading-tight font-bold tracking-tight ${saldoTone}`}>
              <Money>{eurSigned(saldo)}</Money>
            </p>
          </div>
          <ChevronRight size={20} strokeWidth={2.25} aria-hidden="true" className="shrink-0 text-label-3" />
        </button>
      )}

      <RecurringDueCard
        onLaunched={() => {
          setRefreshToken((prev) => prev + 1)
          loadAll()
        }}
      />

      <QuickEntryForm
        accounts={accounts}
        categories={categories}
        transactions={transactions}
        onCreated={(tx) => {
          setTransactions((prev) => [tx, ...prev])
          setRefreshToken((prev) => prev + 1)
          loadAll()
        }}
        onTransferCreated={() => {
          setRefreshToken((prev) => prev + 1)
          loadAll()
        }}
      />

      <Card as="section" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[1.25rem] font-bold tracking-tight text-label">{t('dash.recent')}</h2>
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="pressable -mr-2 flex min-h-11 items-center gap-1.5 rounded-control px-2 text-[0.9375rem] font-medium text-accent disabled:opacity-50"
          >
            <Download size={17} aria-hidden="true" />
            {exporting ? t('dash.exporting') : t('dash.exportCsv')}
          </button>
        </div>
        <TransactionList
          categories={categories}
          accounts={accounts}
          refreshToken={refreshToken}
          onAddFirst={focusQuickEntry}
          onRowChanged={loadAll}
        />
      </Card>
    </>
  )
}
