import { ArrowDownLeft, ArrowUpRight, Banknote, TrendingUp } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import CategoryDrilldownModal from '../components/CategoryDrilldownModal'
import { EmptyState, ErrorNotice, ListSkeleton, Skeleton } from '../components/Feedback'
import HiddenChartNotice from '../components/HiddenChartNotice'
import LendingDetailModal from '../components/LendingDetailModal'
import Money from '../components/Money'
import MonthCalendar from '../components/MonthCalendar'
import MonthlyReportButtons from '../components/MonthlyReportButtons'
import MonthPicker from '../components/MonthPicker'
import { useMovementDetail } from '../components/MovementDetail'
import Group, { Row } from '../components/ui/Group'
import PageHeader from '../components/ui/PageHeader'
import Segmented from '../components/ui/Segmented'
import { useMoneyText, usePrivacy } from '../context/privacyContext'
import { t } from '../i18n'
import { addMonths, monthKey, monthStart, parseMonthKey, toIsoDate } from '../lib/dates'
import { errorText } from '../lib/errorText'
import { eur, eurSigned } from '../lib/format'
import { loadMonths } from '../lib/monthData'
import { EVOLUTION_MONTHS, monthView, splitByMonth } from '../lib/monthView'
import { restoreRefunds } from '../lib/refunds'
import { readSaved, writeSaved } from '../lib/savedState'
import { useLiveRefresh } from '../lib/useLiveRefresh'
import { yearReady } from '../lib/yearInvite'

// Cores pelos tokens de index.css (com par claro/escuro).
const INCOME_COLOR = 'var(--positive)'
const EXPENSE_COLOR = 'var(--negative)'
const BAR_COLOR = 'var(--accent)' // magnitude das barras de gasto, não identidade
const AXIS_COLOR = 'var(--label-2)'
const GRID_COLOR = 'var(--separator)'

function comparisonText({ pct, day }) {
  const kind = pct === 0 ? 'same' : pct > 0 ? 'more' : 'less'
  return t(`bal.${kind}${day === null ? 'AsLast' : 'SoFar'}`, { pct: Math.abs(pct), day })
}

// Um só bloco para o mês: o saldo é o número principal, ganhos e gastos vêm por baixo como apoio, e as
// frases de contexto ficam dentro do mesmo bloco.
function MonthSummary({ totals, comparison }) {
  const money = useMoneyText()
  const saldo = totals.income - totals.expense
  // Abaixo de meio cêntimo é zero: a soma em vírgula flutuante pode dar
  // -0,0000…1 e pintar de vermelho um mês que ficou exatamente a zeros.
  const tone = Math.abs(saldo) < 0.005 ? 'text-label' : saldo > 0 ? 'text-positive' : 'text-negative'
  const sides = [
    { label: t('list.incomes'), value: totals.income, Icon: ArrowDownLeft, tone: 'text-positive' },
    { label: t('list.expenses'), value: totals.expense, Icon: ArrowUpRight, tone: 'text-negative' },
  ]
  return (
    <section aria-label={t('bal.summaryAria')} className="rounded-group bg-surface p-5">
      <p className="text-xs font-medium text-label-2">{t('bal.monthBalance')}</p>
      <p className={`amount display mt-1 truncate text-4xl leading-none font-bold tracking-tight ${tone}`}>
        <Money>{eurSigned(saldo)}</Money>
      </p>

      <div className="mt-5 grid grid-cols-2 gap-4 border-t-[0.5px] border-separator pt-4">
        {sides.map(({ label, value, Icon, tone: iconTone }) => (
          <div key={label} className="min-w-0">
            <p className="flex items-center gap-1 text-xs text-label-2">
              <Icon size={15} strokeWidth={2.4} aria-hidden="true" className={iconTone} />
              {label}
            </p>
            <p className="amount mt-0.5 truncate text-lg font-semibold tracking-tight text-label">
              <Money value={value} />
            </p>
          </div>
        ))}
      </div>

      {(comparison || totals.savings > 0) && (
        <div className="mt-4 space-y-1 text-xs leading-snug text-label-2">
          {comparison && <p>{comparisonText(comparison)}</p>}
          {totals.savings > 0 && <p>{t('bal.savings', { value: money(totals.savings) })}</p>}
        </div>
      )}
    </section>
  )
}

// Barras por categoria, com a percentagem do total. Tocar abre os movimentos dela.
function CategoryBars({ items, color, onSelect }) {
  return (
    <ul className="grouped overflow-hidden rounded-group bg-surface">
      {items.map((c) => (
        <li key={c.name}>
          <button
            type="button"
            onClick={() => onSelect(c.name)}
            className="pressable block min-h-11 w-full px-4 py-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
          >
            <span className="flex items-baseline gap-3">
              <span className="min-w-0 flex-1 truncate text-base text-label">{c.name}</span>
              <span className="amount shrink-0 text-xs text-label-2">{Math.round(c.share * 100)}%</span>
              <span className="amount shrink-0 text-base font-medium text-label">
                <Money value={c.amount} />
              </span>
            </span>
            <span className="mt-2 block h-1.5 w-full overflow-hidden rounded-full bg-fill">
              <span className="block h-full rounded-full" style={{ width: `${c.share * 100}%`, backgroundColor: color }} />
            </span>
          </button>
        </li>
      ))}
      <li className="flex min-h-11 items-center justify-between gap-3 px-4 py-2.5 text-base font-semibold text-label">
        <span>{t('bal.total')}</span>
        <span className="amount">
          <Money value={items.reduce((sum, c) => sum + c.amount, 0)} />
        </span>
      </li>
    </ul>
  )
}

function EvolutionChart({ data }) {
  const { hidden } = usePrivacy()
  if (hidden) return <HiddenChartNotice />
  const tick = { fontSize: 13, fill: AXIS_COLOR }
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} barGap={2}>
        <CartesianGrid vertical={false} stroke={GRID_COLOR} strokeDasharray="3 3" />
        <XAxis dataKey="label" tick={tick} axisLine={{ stroke: GRID_COLOR }} tickLine={false} />
        <YAxis tick={tick} axisLine={false} tickLine={false} width={44} />
        <Tooltip
          formatter={(value) => eur(Number(value))}
          cursor={{ fill: 'var(--fill)' }}
          contentStyle={{
            fontSize: 13,
            borderRadius: 12,
            border: '0.5px solid var(--separator)',
            backgroundColor: 'var(--surface-raised)',
            boxShadow: 'var(--shadow-raised)',
          }}
          labelStyle={{ color: 'var(--label-2)', fontWeight: 600, marginBottom: 2 }}
        />
        <Legend itemSorter={null} wrapperStyle={{ fontSize: 13, color: 'var(--label-2)' }} />
        <Bar dataKey="income" name={t('list.incomes')} fill={INCOME_COLOR} radius={[4, 4, 0, 0]} />
        <Bar dataKey="expense" name={t('list.expenses')} fill={EXPENSE_COLOR} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

// O aviso do dia 1 abre o mês que acabou: /balanco?mes=2026-11.
function monthFromUrl(search) {
  const thisMonth = monthStart(new Date())
  const asked = parseMonthKey(new URLSearchParams(search).get('mes'))
  return asked && asked < thisMonth ? asked : thisMonth
}

export default function Balance() {
  const navigate = useNavigate()
  const { search } = useLocation()
  const [month, setMonth] = useState(() => monthFromUrl(search))
  // { months: { 'AAAA-MM': [movimento] }, categories, friendsFailed }: o que já se leu, para mudar de
  // mês sem esperar. Cada mudança volta a pedir os seis meses por trás.
  const [data, setData] = useState(() => readSaved('balance') ?? { months: {}, categories: [], friendsFailed: false })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [tab, setTab] = useState('expense')
  const [openCategory, setOpenCategory] = useState(null) // nome
  const [lendingTab, setLendingTab] = useState(null) // null = fechado; 'out' | 'back' | 'borrowed' | 'paid'

  // A janela de 6 meses acompanha o mês selecionado (termina nele), por isso dá para ir a qualquer mês
  // com histórico.
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    const dates = Array.from({ length: EVOLUTION_MONTHS }, (_, i) => addMonths(month, i + 1 - EVOLUTION_MONTHS))
    loadMonths({ from: toIsoDate(dates[0]), to: toIsoDate(addMonths(month, 1)) })
      .then(({ transactions, categories, friendsFailed }) => {
        if (cancelled) return
        const months = splitByMonth(transactions, dates)
        setData((prev) => ({ months: { ...prev.months, ...months }, categories, friendsFailed }))
        setError('')
        if (monthKey(month) === monthKey(new Date())) writeSaved('balance', { months, categories, friendsFailed })
      })
      .catch((err) => !cancelled && setError(errorText(err)))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [month, reload])

  const refresh = useCallback(() => setReload((n) => n + 1), [])
  useLiveRefresh(refresh)
  const { open: openMovement, detail } = useMovementDetail(refresh)
  const view = useMemo(() => monthView(data, month), [data, month])

  const top = (
    <>
      <PageHeader title={t('nav.balance')} />
      <MonthPicker value={month} onChange={setMonth} disableFuture />
      <ErrorNotice message={error || (data.friendsFailed ? t('bal.friendsPartial') : '')} onRetry={refresh} />
    </>
  )

  if (!view) {
    return (
      <div className="space-y-8">
        {top}
        {!error && (
          <>
            <Skeleton className="h-44" />
            <Skeleton className="h-80" />
            <ListSkeleton rows={4} />
          </>
        )}
      </div>
    )
  }

  const { totals, expenses, incomes, insights, evolution } = view
  const breakdown = tab === 'expense' ? expenses : incomes
  const color = tab === 'expense' ? BAR_COLOR : INCOME_COLOR
  const loans = [
    { tab: 'out', label: t('bal.lent'), value: totals.lentOut, always: true },
    { tab: 'back', label: t('bal.paidBack'), value: totals.lentBack, always: true },
    { tab: 'borrowed', label: t('bal.borrowed'), value: totals.borrowed },
    { tab: 'paid', label: t('bal.paidToFriends'), value: totals.paidToFriends },
  ]

  return (
    <div className="space-y-8">
      {top}

      <MonthSummary totals={totals} comparison={view.comparison} />

      <MonthCalendar key={monthKey(month)} monthDate={month} transactions={view.txs} onOpen={openMovement} />

      {insights.length > 0 && (
        <Group header={t('bal.insights')} list inset="3rem">
          {insights.map((i) => (
            <li key={i.name} className="flex items-start gap-3 px-4 py-3">
              <TrendingUp size={20} strokeWidth={2.1} aria-hidden="true" className="mt-0.5 shrink-0 text-warning" />
              <p className="text-sm leading-snug text-label">
                <strong className="font-semibold">{i.name}</strong>: {t('bal.insight', { pct: i.diffPct })}
              </p>
            </li>
          ))}
        </Group>
      )}

      <section aria-label={t('bal.byCategory')} className="space-y-3">
        <h2 className="px-4 text-xs font-semibold tracking-wide text-label-2 uppercase">{t('bal.byCategory')}</h2>
        <Segmented
          label={t('bal.movementType')}
          options={[
            { value: 'expense', label: t('list.expenses') },
            { value: 'income', label: t('list.incomes') },
          ]}
          value={tab}
          onChange={setTab}
        />
        {breakdown.length > 0 ? (
          <CategoryBars items={breakdown} color={color} onSelect={setOpenCategory} />
        ) : tab === 'expense' ? (
          <EmptyState title={t('bal.noExpenses')} description={t('bal.noExpensesBody')} actionLabel={t('bal.logExpense')} onAction={() => navigate('/')} />
        ) : (
          <EmptyState title={t('bal.noIncome')} />
        )}
      </section>

      {loans.some((l) => l.value > 0) && (
        <Group header={t('bal.loans')} list footer={t('bal.loansFooter')}>
          {loans
            .filter((l) => l.always || l.value > 0)
            .map((l) => (
              <Row key={l.tab} as="button" chevron onClick={() => setLendingTab(l.tab)} title={l.label} value={<Money value={l.value} />} />
            ))}
        </Group>
      )}

      <Group header={t('bal.evolution')} footer={t('bal.evolutionFooter')}>
        <div className="h-56 w-full">
          <EvolutionChart data={evolution} />
        </div>
      </Group>

      {yearReady(month.getFullYear()) && view.txs.length > 0 && (
        <Group list>
          <Row
            as={Link}
            to={`/ano/${month.getFullYear()}`}
            chevron
            leading={<Banknote size={20} className="shrink-0 text-accent" aria-hidden="true" />}
            title={t('yr.row')}
            value={month.getFullYear()}
            valueClassName="text-label-2"
          />
        </Group>
      )}

      {/* O relatório usa o que já está calculado para o ecrã: um relatório que
          discordasse do que se vê seria pior do que não existir. */}
      <MonthlyReportButtons
        disabled={loading}
        report={{
          month,
          income: totals.income,
          expense: totals.expense,
          savingsAmount: totals.savings,
          expenseByCategory: expenses,
          incomeByCategory: incomes,
          // Os empréstimos ficam fora das contas (como nos totais) e dentro da lista de movimentos.
          spending: view.txs.filter((tx) => !view.lendingIds.has(tx.category_id)),
          statement: restoreRefunds(view.txs),
        }}
      />

      <LendingDetailModal
        key={lendingTab ?? 'closed'}
        open={lendingTab !== null}
        initialTab={lendingTab ?? 'out'}
        month={month}
        txs={view.txs}
        categories={data.categories}
        onClose={() => setLendingTab(null)}
      />
      <CategoryDrilldownModal
        category={breakdown.find((c) => c.name === openCategory) ?? null}
        color={color}
        onOpen={openMovement}
        onClose={() => setOpenCategory(null)}
      />
      {detail}
    </div>
  )
}
