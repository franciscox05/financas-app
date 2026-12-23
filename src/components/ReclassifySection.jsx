import { t } from '../i18n'
import { useMemo, useState } from 'react'
import { useToast } from '../context/toastContext'
import { listTransactionsInRange, updateTransactionsBulk } from '../lib/db'
import { addMonths, toIsoDate, today } from '../lib/dates'
import { shortDate } from '../lib/format'
import Money from './Money'
import { errorText } from '../lib/errorText'
import { buildNoteGroups, commonValue, planReclassify } from '../lib/reclassify'
import MonthYearFields from './MonthYearFields'
import Group from './ui/Group'
import PageHeader from './ui/PageHeader'
import { inputClass, primaryButton, secondaryButton } from './ui/styles'

// Agrupa transações já guardadas pela mesma nota (e tipo), para corrigir a
// categoria/conta de muitas de uma vez — útil depois de uma importação em massa
// que caiu tudo em "Outros Gastos"/"Outros Ganhos". Regras em lib/reclassify.js.
export default function ReclassifySection({ accounts, categories }) {
  const toast = useToast()
  const [year, setYear] = useState(() => Number(today().slice(0, 4)))
  const [month, setMonth] = useState(() => Number(today().slice(5, 7)))
  const [groups, setGroups] = useState(null)
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleLoad() {
    setError('')
    setLoading(true)
    try {
      const rangeStart = new Date(year, month - 1, 1)
      const rangeEnd = addMonths(rangeStart, 1)
      const list = await listTransactionsInRange({
        from: toIsoDate(rangeStart),
        to: toIsoDate(rangeEnd),
      })
      const built = buildNoteGroups(list, new Set(categories.filter((c) => c.is_lending).map((c) => c.id)))
      if (built.length === 0) {
        setError(t('rc.noTx'))
        setGroups(null)
        return
      }
      setTransactions(list)
      setGroups(built)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setLoading(false)
    }
  }

  function updateGroup(key, changes) {
    setGroups((prev) => prev.map((g) => (g.key === key ? { ...g, ...changes } : g)))
  }

  const plan = useMemo(() => (groups ? planReclassify(groups, transactions) : []), [groups, transactions])
  const changedCount = new Set(plan.flatMap((p) => p.ids)).size

  async function handleSave() {
    setSaving(true)
    setError('')
    try {
      for (const { ids, fields } of plan) await updateTransactionsBulk(ids, fields)
      toast.success(t(changedCount === 1 ? 'rc.updated1' : 'rc.updatedN', { n: changedCount }))
      setGroups(null)
    } catch (err) {
      setError(t('common.saveFailed', { msg: errorText(err) }))
    } finally {
      setSaving(false)
    }
  }

  const errorLine = error && (
    <p role="alert" className="px-1 text-sm text-negative">
      {error}
    </p>
  )

  return (
    <>
      <PageHeader title={t('rc.title')} subtitle={t('rc.desc')} />
      <Group>
        <div className="space-y-4">
          <MonthYearFields month={month} year={year} onMonth={setMonth} onYear={setYear} disabled={loading || Boolean(groups)} />
          {!groups && (
            <button type="button" onClick={handleLoad} disabled={loading} className={`${primaryButton} w-full`}>
              {loading ? t('common.loadingDots') : t('rc.load')}
            </button>
          )}
        </div>
      </Group>
      {!groups && errorLine}

      {groups && (
        <div data-unsaved={changedCount > 0 ? '' : undefined} className="space-y-4">
          <p className="px-1 text-sm text-label-2">
            {t('rc.summary', { n: groups.reduce((s, g) => s + g.items.length, 0), groups: groups.length })}
          </p>

          <ul className="space-y-2">
            {groups.map((g) => {
              const commonCategory = commonValue(g.items, 'category_id')
              const commonAccount = commonValue(g.items, 'account_id')
              return (
                <li key={g.key} className="space-y-2 rounded-group bg-surface p-4">
                  <p className="flex items-baseline justify-between gap-3 text-base">
                    <span className="min-w-0 truncate text-label">
                      {g.note || t('rc.noNoteOn', { date: shortDate(g.items[0].occurred_on) })}
                      {g.items.length > 1 && <span className="text-label-2"> · {g.items.length}×</span>}
                    </span>
                    <span className={`amount shrink-0 font-semibold ${g.type === 'income' ? 'text-positive' : 'text-negative'}`}>
                      <Money value={g.total} />
                    </span>
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={g.categoryId ?? commonCategory}
                      onChange={(e) => updateGroup(g.key, { categoryId: e.target.value })}
                      aria-label={t('common.category')}
                      className={inputClass}
                    >
                      {!commonCategory && <option value="">{t('rc.several')}</option>}
                      {categories
                        .filter((c) => c.type === g.type && !c.is_lending)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                    <select
                      value={g.accountId ?? commonAccount}
                      onChange={(e) => updateGroup(g.key, { accountId: e.target.value })}
                      aria-label={t('common.account')}
                      className={inputClass}
                    >
                      {!commonAccount && <option value="">{t('rc.several')}</option>}
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </li>
              )
            })}
          </ul>

          {errorLine}
          <div className="flex gap-2">
            <button type="button" onClick={() => setGroups(null)} disabled={saving} className={secondaryButton}>
              {t('common.cancel')}
            </button>
            <button type="button" onClick={handleSave} disabled={saving || changedCount === 0} className={`${primaryButton} flex-1`}>
              {saving ? t('common.saving') : changedCount > 0 ? t('rc.saveN', { n: changedCount }) : t('rc.save')}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
