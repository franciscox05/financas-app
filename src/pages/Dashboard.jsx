import { ChevronRight, Download } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Card from '../components/Card'
import { EmptyState, ErrorNotice, FormSkeleton } from '../components/Feedback'
import FirstSteps from '../components/FirstSteps'
import InstallHint from '../components/InstallHint'
import Money from '../components/Money'
import MonthRecapCard from '../components/MonthRecapCard'
import QuickEntryForm from '../components/QuickEntryForm'
import RecurringDueCard from '../components/RecurringDueCard'
import TransactionList from '../components/TransactionList'
import YearCard from '../components/YearCard'
import PageHeader from '../components/ui/PageHeader'
import { useToast } from '../context/toastContext'
import { t } from '../i18n'
import { toCsv } from '../lib/csv'
import { monthKey, today } from '../lib/dates'
import { downloadFile } from '../lib/download'
import { listAccounts, listAllTransactionsForExport, listCategories, listEntryHistory } from '../lib/db'
import { errorText } from '../lib/errorText'
import { eurSigned } from '../lib/format'
import { loadRegisterSummary } from '../lib/monthData'
import { useSavedState } from '../lib/savedState'
import { useLiveRefresh } from '../lib/useLiveRefresh'
import { hasYear, yearToInvite } from '../lib/yearInvite'

export default function Dashboard() {
  const navigate = useNavigate()
  const { state: navState } = useLocation()
  const toast = useToast()
  const [lists, setLists] = useSavedState('lists') // { accounts, categories }
  const [summary, setSummary] = useSavedState('summary') // { month, totals, recap, friendsFailed }
  const [history, setHistory] = useState(null)
  // O ano a propor no topo. Guarda-se que tem registos que cheguem, para o convite estar lá logo ao abrir e
  // não empurrar o formulário a meio.
  const [invited] = useState(() => yearToInvite())
  const [yearWithRecords, setYearWithRecords] = useSavedState('yearWithRecords')
  const [failed, setFailed] = useState('')
  const [refreshToken, setRefreshToken] = useState(0)
  const [exporting, setExporting] = useState(false)

  // Tudo ao mesmo tempo e cada parte por si: o formulário só precisa das contas e das categorias, e o
  // que falhar não esconde o resto (fica o que lá estava e um aviso).
  const load = useCallback(async () => {
    const results = await Promise.allSettled([
      Promise.all([listAccounts(), listCategories()]).then(([accounts, categories]) => setLists({ accounts, categories })),
      loadRegisterSummary().then((data) => setSummary({ ...data, month: monthKey(new Date()) })),
      listEntryHistory().then((rows) => {
        setHistory(rows)
        if (invited && hasYear(rows, invited)) setYearWithRecords(invited)
      }),
    ])
    const error = results.find((r) => r.status === 'rejected')
    setFailed(error ? errorText(error.reason) : '')
  }, [setLists, setSummary, invited, setYearWithRecords])

  useEffect(() => {
    load()
  }, [load])

  // Depois de gravar: os totais, as sugestões e a lista voltam a ser pedidos.
  const refresh = useCallback(() => {
    setRefreshToken((n) => n + 1)
    load()
  }, [load])
  useLiveRefresh(refresh)

  const clearRepeat = useCallback(() => navigate('/', { replace: true, state: null }), [navigate])

  async function handleExport() {
    setExporting(true)
    try {
      const all = await listAllTransactionsForExport()
      const tipoLabel = { income: t('kind.income'), expense: t('kind.expense'), transfer: t('kind.transfer') }
      const csv = toCsv(all, [
        { label: t('csv.date'), value: (tx) => tx.occurred_on },
        // Movimentos com amigos que não mexeram nas contas: o tipo diz com quem são.
        {
          label: t('csv.type'),
          value: (tx) => (tx.source === 'ledger' ? t('csv.friendEntry', { name: tx.friend_name }) : (tipoLabel[tx.type] ?? tx.type)),
        },
        { label: t('csv.amount'), value: (tx) => Number(tx.amount) },
        { label: t('csv.category'), value: (tx) => tx.category_name ?? '' },
        { label: t('csv.account'), value: (tx) => tx.account_name ?? '' },
        { label: t('csv.toAccount'), value: (tx) => tx.counter_account_name ?? '' },
        { label: t('csv.note'), value: (tx) => tx.note ?? '' },
      ])
      downloadFile(`stingy-movimentos-${today()}.csv`, csv, 'text/csv;charset=utf-8')
      toast.success(t('dash.exported', { n: all.length }))
    } catch (err) {
      toast.error(t('dash.exportFailed', { msg: errorText(err) }))
    } finally {
      setExporting(false)
    }
  }

  // Leva ao formulário (botões "Regista o primeiro gasto").
  function focusQuickEntry() {
    window.scrollTo({ top: 0, behavior: 'smooth' })
    document.getElementById('qe-amount')?.focus({ preventScroll: true })
  }

  if (!lists) {
    return (
      <>
        <PageHeader title={t('nav.register')} />
        {failed ? <ErrorNotice message={failed} onRetry={load} /> : <FormSkeleton />}
      </>
    )
  }

  const { accounts, categories } = lists
  if (accounts.length === 0 || categories.length === 0) {
    return (
      <>
        <PageHeader title={t('nav.register')} />
        <EmptyState
          title={t('dash.noDefaults.title')}
          description={t('dash.noDefaults.body')}
          actionLabel={t('dash.noDefaults.action')}
          onAction={() => navigate(accounts.length === 0 ? '/gestao/contas' : '/gestao/categorias')}
        />
      </>
    )
  }

  // No dia 1 o resumo guardado ainda é o do mês anterior: espera-se pelo novo.
  const current = summary?.month === monthKey(new Date()) ? summary : null
  const { income = 0, expense = 0 } = current?.totals ?? {}
  const saldo = income - expense
  // Abaixo de meio cêntimo é zero (ver a mesma nota em Balance.jsx): evita o
  // "-0,00 €" a vermelho que a soma em vírgula flutuante podia dar.
  const saldoTone = Math.abs(saldo) < 0.005 ? 'text-label' : saldo > 0 ? 'text-positive' : 'text-negative'
  const warning = failed || (current?.friendsFailed ? t('dash.friendsFailed') : '')

  return (
    <>
      <PageHeader title={t('nav.register')} />

      <ErrorNotice message={warning} onRetry={load} />

      {invited !== null && invited === yearWithRecords && <YearCard year={invited} />}

      <QuickEntryForm
        accounts={accounts}
        categories={categories}
        history={history ?? []}
        repeat={navState?.repeat}
        onRepeatUsed={clearRepeat}
        onSaved={refresh}
      />

      <RecurringDueCard onLaunched={refresh} />

      {(income > 0 || expense > 0) && (
        <button
          type="button"
          onClick={() => navigate('/balanco')}
          className="pressable flex min-h-16 w-full items-center justify-between gap-3 rounded-group bg-surface px-4 py-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
        >
          <div className="min-w-0">
            <p className="text-xs text-label-2">{t('dash.monthBalance')}</p>
            <p className={`amount display truncate text-2xl leading-tight font-bold tracking-tight ${saldoTone}`}>
              <Money>{eurSigned(saldo)}</Money>
            </p>
          </div>
          <ChevronRight size={20} strokeWidth={2.25} aria-hidden="true" className="shrink-0 text-label-3" />
        </button>
      )}

      {current?.recap && <MonthRecapCard recap={current.recap} />}

      {history && <FirstSteps hasTransactions={history.length > 0} onAddFirst={focusQuickEntry} />}

      <InstallHint />

      <Card as="section" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold tracking-tight text-label">{t('dash.recent')}</h2>
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="pressable -mr-2 flex min-h-11 items-center gap-1.5 rounded-control px-2 text-sm font-medium text-accent disabled:opacity-50"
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
          onRowChanged={load}
        />
      </Card>
    </>
  )
}
