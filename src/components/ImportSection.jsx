import { TriangleAlert, Upload } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '../context/toastContext'
import { t } from '../i18n'
import { normalize, suggestCategoryId } from '../lib/categorySuggest'
import { monthLabel, monthText, today } from '../lib/dates'
import { createTransactionsBulk, listCategoryRules, listTransactionsInRange } from '../lib/db'
import { defaultAccountId } from '../lib/defaultAccount'
import { errorText } from '../lib/errorText'
import { eur } from '../lib/format'
import { importableCategories, startingCategoryId } from '../lib/importCategories'
import { buildImportRows, detectMonthHeader, parseMonthText, unreadLines } from '../lib/importParser'
import { createSaveOnce } from '../lib/saveOnce'
import MonthYearFields from './MonthYearFields'
import Field from './ui/Field'
import Group from './ui/Group'
import PageHeader from './ui/PageHeader'
import { checkboxClass, inputClass, primaryButton, secondaryButton } from './ui/styles'

// Primeiro dia do mês (1 a 12) e do mês seguinte, em ISO.
function monthRange(year, month) {
  const iso = (y, m) => `${y}-${String(m).padStart(2, '0')}-01`
  return { from: iso(year, month), to: month === 12 ? iso(year + 1, 1) : iso(year, month + 1) }
}

// Gestão → Importar histórico: cola-se o texto de um mês ("Dia N -valor€ descrição") e revê-se por nota
// antes de gravar.
export default function ImportSection({ accounts, categories: allCategories }) {
  const toast = useToast()
  const categories = importableCategories(allCategories)
  const [year, setYear] = useState(() => Number(today().slice(0, 4)))
  const [month, setMonth] = useState(() => Number(today().slice(5, 7)))
  const [text, setText] = useState('')
  const [groups, setGroups] = useState(null) // por nota: { key, type, note, unnamed, occurrences, ... }
  const [busy, setBusy] = useState(false)
  const [saveOnce] = useState(createSaveOnce)
  const [error, setError] = useState('')
  const [monthNotice, setMonthNotice] = useState('')
  const [unread, setUnread] = useState([]) // linhas "Dia N" que não se conseguiram ler

  async function handleAnalyze() {
    setError('')
    const parsed = parseMonthText(text)
    if (parsed.length === 0) {
      setError(t('imp.noLines'))
      return
    }

    // O cabeçalho do próprio texto ("Maio 25") manda sobre o mês escolhido, para nunca importar para o
    // mês errado sem se dar por isso.
    const found = detectMonthHeader(text)
    const target = found ?? { year, month }
    const label = (v) => monthText(new Date(v.year, v.month - 1, 1))
    if (!found) setMonthNotice(t('imp.noHeader', { month: label(target) }))
    else if (found.year !== year || found.month !== month) setMonthNotice(t('imp.detected', { found: label(found), was: label({ year, month }) }))
    else setMonthNotice(t('imp.confirmed', { found: label(found) }))
    setYear(target.year)
    setMonth(target.month)
    setUnread(unreadLines(text, target.year, target.month))

    setBusy(true)
    try {
      const range = monthRange(target.year, target.month)
      const [history, rules] = await Promise.all([listTransactionsInRange({ from: '2000-01-01', to: range.to }), listCategoryRules()])
      const existing = new Set(
        history.filter((tx) => tx.occurred_on >= range.from).map((tx) => `${tx.occurred_on}|${Number(tx.amount)}|${normalize(tx.note || '')}`),
      )

      const byNote = new Map()
      for (const row of buildImportRows(parsed, target.year, target.month)) {
        const key = `${row.type}|${normalize(row.note)}`
        if (!byNote.has(key)) byNote.set(key, { key, type: row.type, note: row.note, unnamed: !row.note.trim(), occurrences: [] })
        byNote.get(key).occurrences.push(row)
      }
      const accountId = defaultAccountId(accounts, 'expense')
      setGroups(
        [...byNote.values()]
          .map((g) => ({
            ...g,
            total: g.occurrences.reduce((sum, o) => sum + o.amount, 0),
            duplicateCount: g.occurrences.filter((o) => existing.has(`${o.occurredOn}|${o.amount}|${normalize(o.note)}`)).length,
            included: true,
            categoryId: startingCategoryId({
              categories,
              rules,
              type: g.type,
              note: g.note,
              suggest: (note, type) => suggestCategoryId(note, type, history),
            }),
            accountId,
          }))
          .sort((a, b) => b.occurrences.length - a.occurrences.length),
      )
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  function updateGroup(key, changes) {
    setGroups((prev) => prev.map((g) => (g.key === key ? { ...g, ...changes } : g)))
  }

  async function handleImport() {
    const included = groups.filter((g) => g.included)
    if (included.length === 0) {
      setError(t('imp.pickOne'))
      return
    }
    // A nota é o nome do registo na lista.
    if (included.some((g) => !g.note.trim())) {
      setError(t('imp.noNote'))
      return
    }
    setBusy(true)
    setError('')
    try {
      const rows = included.flatMap((g) =>
        g.occurrences.map((o) => ({
          occurredOn: o.occurredOn,
          type: o.type,
          amount: o.amount,
          note: g.unnamed ? g.note.trim() : o.note,
          categoryId: g.categoryId,
          accountId: g.accountId,
        })),
      )
      await saveOnce(rows, (id) => createTransactionsBulk(rows, id))
      toast.success(t('imp.imported', { n: rows.length }))
      setGroups(null)
      setText('')
    } catch (err) {
      setError(t('imp.failed', { msg: errorText(err) }))
    } finally {
      setBusy(false)
    }
  }

  const errorLine = error && (
    <p role="alert" className="px-1 text-sm text-negative">
      {error}
    </p>
  )

  if (!groups) {
    return (
      <>
        <PageHeader title={t('imp.title')} subtitle={t('imp.desc')} />
        <Group>
          <div className="space-y-4">
            <MonthYearFields month={month} year={year} onMonth={setMonth} onYear={setYear} disabled={busy} />
            <Field id="import-text" label={t('imp.text')}>
              <textarea
                id="import-text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t('imp.textPh')}
                rows={8}
                className={`${inputClass} py-2.5`}
              />
            </Field>
            <button type="button" onClick={handleAnalyze} disabled={busy || !text.trim()} className={`${primaryButton} w-full`}>
              {busy ? t('imp.analyzing') : t('imp.analyze')}
            </button>
          </div>
        </Group>
        {errorLine}
      </>
    )
  }

  const selected = groups.filter((g) => g.included).reduce((sum, g) => sum + g.occurrences.length, 0)
  return (
    <>
      <PageHeader title={t('imp.title')} subtitle={monthLabel(new Date(year, month - 1, 1))} />
      <div data-unsaved className="space-y-4">
        <p className="rounded-control bg-warning/10 px-3 py-2.5 text-sm leading-snug text-label">{monthNotice}</p>
        {unread.length > 0 && (
          <div className="rounded-control bg-warning/10 px-3 py-2.5 text-sm leading-snug text-label">
            <p>{t(unread.length === 1 ? 'imp.unread1' : 'imp.unreadN', { n: unread.length })}</p>
            <ul className="mt-1 text-label-2">
              {unread.map((line, i) => (
                <li key={i} className="break-words">
                  {line}
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="px-1 text-sm leading-snug text-label-2">
          {t('imp.found', { n: groups.reduce((sum, g) => sum + g.occurrences.length, 0), groups: groups.length })}
        </p>

        <ul className="space-y-2">
          {groups.map((g) => (
            <li key={g.key} className="space-y-2 rounded-group bg-surface p-4">
              <label className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={g.included}
                  onChange={(e) => updateGroup(g.key, { included: e.target.checked })}
                  className={`${checkboxClass} mt-0.5`}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3 text-base">
                    <span className="min-w-0 truncate text-label">{g.unnamed ? t('rc.noNote') : g.note}</span>
                    <span className={`amount shrink-0 font-semibold ${g.type === 'income' ? 'text-positive' : 'text-negative'}`}>{eur(g.total)}</span>
                  </span>
                  <span className="block text-xs text-label-2">{t(g.occurrences.length === 1 ? 'imp.times1' : 'imp.timesN', { n: g.occurrences.length })}</span>
                  {g.duplicateCount > 0 && (
                    <span className="mt-0.5 flex items-center gap-1 text-xs text-warning">
                      <TriangleAlert size={14} aria-hidden="true" className="shrink-0" />
                      {t(g.duplicateCount === 1 ? 'imp.dup1' : 'imp.dupN', { n: g.duplicateCount })}
                    </span>
                  )}
                </span>
              </label>
              {g.unnamed && (
                <input
                  type="text"
                  autoComplete="off"
                  aria-label={t('common.note')}
                  placeholder={t('imp.notePh')}
                  value={g.note}
                  disabled={!g.included}
                  onChange={(e) => updateGroup(g.key, { note: e.target.value })}
                  className={inputClass}
                />
              )}
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label={t('common.category')}
                  value={g.categoryId}
                  disabled={!g.included}
                  onChange={(e) => updateGroup(g.key, { categoryId: e.target.value })}
                  className={inputClass}
                >
                  {categories
                    .filter((c) => c.type === g.type)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
                <select
                  aria-label={t('common.account')}
                  value={g.accountId}
                  disabled={!g.included}
                  onChange={(e) => updateGroup(g.key, { accountId: e.target.value })}
                  className={inputClass}
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </li>
          ))}
        </ul>

        {errorLine}
        <div className="flex gap-2">
          <button type="button" onClick={() => setGroups(null)} disabled={busy} className={secondaryButton}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={busy || selected === 0}
            className={`${primaryButton} flex flex-1 items-center justify-center gap-1.5`}
          >
            <Upload size={16} aria-hidden="true" />
            {busy ? t('imp.importing') : t('imp.importN', { n: selected })}
          </button>
        </div>
      </div>
    </>
  )
}
