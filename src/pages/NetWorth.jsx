import { useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import AccountDetailModal from '../components/AccountDetailModal'
import { EmptyState, ErrorNotice, Skeleton } from '../components/Feedback'
import HiddenChartNotice from '../components/HiddenChartNotice'
import Money from '../components/Money'
import Group, { Row } from '../components/ui/Group'
import PageHeader from '../components/ui/PageHeader'
import Segmented from '../components/ui/Segmented'
import { usePrivacy } from '../context/privacyContext'
import { t } from '../i18n'
import { shortMonthLabel } from '../lib/dates'
import { eur, eurSigned, listDate } from '../lib/format'
import { useNetWorth } from '../lib/useNetWorth'

// Cores do gráfico pelos tokens de index.css (já com par claro/escuro).
const LINE_COLOR = 'var(--accent)'
const AXIS_COLOR = 'var(--label-2)'
const GRID_COLOR = 'var(--separator)'

// Divisão visual pedida pelo Francisco: liquidez e investimento são dinheiros
// com naturezas diferentes e deixam de aparecer numa lista corrida só.
const SEGMENTS = [
  { type: 'cash', labelKey: 'nw.cash', hintKey: 'nw.cashHint' },
  { type: 'investment', labelKey: 'nw.investment', hintKey: 'nw.investmentHint' },
]

const PERIODS = [
  { value: '6', labelKey: 'nw.period6' },
  { value: '12', labelKey: 'nw.period12' },
  { value: 'all', labelKey: 'nw.periodAll' },
]

export default function NetWorth() {
  const { view, error, load } = useNetWorth()
  const [accountId, setAccountId] = useState(null) // conta aberta na folha

  return (
    <div className="space-y-8">
      <PageHeader title={t('nav.networth')} />
      {error && <ErrorNotice message={error} onRetry={load} />}
      {view ? (
        <NetWorthBody view={view} onOpenAccount={setAccountId} />
      ) : (
        !error && (
          <div role="status" aria-label={t('common.loading')} className="space-y-8">
            <Skeleton className="h-20" />
            <Skeleton className="h-40" />
            <Skeleton className="h-56" />
          </div>
        )
      )}
      <AccountDetailModal
        account={view?.accounts.find((a) => a.id === accountId)}
        version={view}
        onChanged={load}
        onClose={() => setAccountId(null)}
      />
    </div>
  )
}

function NetWorthBody({ view, onOpenAccount }) {
  if (view.accounts.length === 0) {
    return <EmptyState title={t('nw.empty')} description={t('nw.emptyBody')} actionLabel={t('nw.emptyAction')} actionTo="/gestao/contas" />
  }
  return (
    <>
      {/* O número que interessa neste ecrã, sozinho e grande — sem caixa à
          volta, para ser a primeira coisa que se lê. */}
      <section aria-label={t('nw.total')} className="px-1">
        <p className="text-sm text-label-2">{t('nw.total')}</p>
        <p className="amount display mt-1 text-4xl leading-none font-bold tracking-tight text-label">
          <Money value={view.total} />
        </p>
        {view.change !== null && (
          <p className={`amount mt-2 text-sm font-medium ${view.change > 0 ? 'text-positive' : view.change < 0 ? 'text-negative' : 'text-label-2'}`}>
            {view.change === 0 ? t('nw.changeNone') : <Money>{t('nw.change', { value: eurSigned(view.change) })}</Money>}
          </p>
        )}
      </section>

      {/* A ordem das contas dentro de cada grupo é a definida em Gestão (`sort_order`). */}
      {SEGMENTS.map(({ type, labelKey, hintKey }) => {
        const accounts = view.accounts.filter((a) => a.type === type)
        if (accounts.length === 0) return null
        return (
          <Group
            key={type}
            list
            header={t(labelKey)}
            aside={<Money value={accounts.reduce((sum, a) => sum + a.balance, 0)} />}
            footer={t(hintKey)}
          >
            {accounts.map((a) => (
              <Row
                key={a.id}
                as="button"
                onClick={() => onOpenAccount(a.id)}
                title={a.name}
                subtitle={a.updatedOn ? t('nw.updated', { date: listDate(a.updatedOn) }) : undefined}
                value={<Money value={a.balance} />}
                chevron
              />
            ))}
          </Group>
        )
      })}

      <Evolution points={view.points} />
    </>
  )
}

function Evolution({ points }) {
  const { hidden } = usePrivacy()
  const [period, setPeriod] = useState('6')

  const data = useMemo(() => {
    const shown = period === 'all' ? points : points.slice(-Number(period))
    const withYear = shown.length > 12
    return shown.map(({ date, value }) => {
      const label = shortMonthLabel(new Date(`${date}T12:00:00`))
      return { month: withYear ? `${label} ${date.slice(2, 4)}` : label, value }
    })
  }, [points, period])

  return (
    <Group header={t('bal.evolution')} footer={data.some((p) => p.value === null) ? t('nw.evolutionFooter') : undefined}>
      {points.length > 6 && (
        <div className="mb-4">
          <Segmented
            label={t('nw.period')}
            value={period}
            onChange={setPeriod}
            options={PERIODS.map((p) => ({ value: p.value, label: t(p.labelKey) }))}
          />
        </div>
      )}
      <div className="h-56 w-full">
        {hidden ? (
          <HiddenChartNotice />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="networthFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={LINE_COLOR} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={LINE_COLOR} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke={GRID_COLOR} strokeDasharray="3 3" />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 13, fill: AXIS_COLOR }}
                axisLine={{ stroke: GRID_COLOR }}
                tickLine={false}
                minTickGap={16}
              />
              <YAxis tick={{ fontSize: 13, fill: AXIS_COLOR }} axisLine={false} tickLine={false} width={48} />
              <Tooltip
                formatter={(value) => eur(Number(value))}
                contentStyle={{
                  fontSize: 13,
                  borderRadius: 12,
                  border: '0.5px solid var(--separator)',
                  backgroundColor: 'var(--surface-raised)',
                  boxShadow: 'var(--shadow-raised)',
                }}
                itemStyle={{ color: 'var(--label)' }}
                labelStyle={{ color: 'var(--label-2)', fontWeight: 600, marginBottom: 2 }}
              />
              <Area
                type="monotone"
                dataKey="value"
                name={t('nw.series')}
                stroke={LINE_COLOR}
                strokeWidth={2.5}
                fill="url(#networthFill)"
                connectNulls={false}
                dot={data.length > 12 ? false : { r: 3.5, strokeWidth: 0, fill: LINE_COLOR }}
                activeDot={{ r: 5, strokeWidth: 0 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </Group>
  )
}
