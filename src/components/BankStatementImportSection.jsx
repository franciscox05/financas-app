import { t } from '../i18n'
import { ArrowLeftRight, TriangleAlert, Upload } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useToast } from '../context/toastContext'
import { defaultAccountId as lastAccountId } from '../lib/defaultAccount'
import { importableCategories, startingCategoryId } from '../lib/importCategories'
import { findDuplicates } from '../lib/importDuplicates'
import { buildCsvRows, detectColumns, parseCsvFile } from '../lib/csvImportParser'
import { createTransactionsBulk, listCategoryRules, listTransactionsInRange } from '../lib/db'
import { eur } from '../lib/format'
import { createSaveOnce } from '../lib/saveOnce'
import Group from './ui/Group'
import PageHeader from './ui/PageHeader'
import Segmented from './ui/Segmented'
import { checkboxClass, inputClass, labelClass, primaryButton, secondaryButton } from './ui/styles'
import { errorText } from '../lib/errorText'

const ROW_TYPES = [
  { value: 'expense', labelKey: 'kind.expense', tone: 'negative' },
  { value: 'income', labelKey: 'kind.income', tone: 'positive' },
]

// `to` de listTransactionsInRange é exclusivo: sem o dia seguinte, os movimentos
// do último dia do extrato não eram vistos e importavam-se em duplicado.
function dayAfter(iso) {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

// Gestão → Importar extrato: lê um CSV do banco, mostra cada linha para rever e só depois grava.
export default function BankStatementImportSection({ accounts, categories: allCategories }) {
  const toast = useToast()
  const categories = importableCategories(allCategories)
  const [parsing, setParsing] = useState(false)
  const [error, setError] = useState('')

  // null = ainda sem ficheiro; preenchido depois de parseCsvFile()
  const [detection, setDetection] = useState(null) // { headers, data, columns, confident }
  const [manualColumns, setManualColumns] = useState(null) // override do utilizador quando a deteção falha

  const [rows, setRows] = useState(null) // linhas prontas para revisão (fase 3)
  const [defaultAccountId, setDefaultAccountId] = useState('')
  const [bulkCategoryId, setBulkCategoryId] = useState('')
  const [categoryRules, setCategoryRules] = useState([])
  const [importing, setImporting] = useState(false)
  const [saveOnce] = useState(createSaveOnce)

  const needsManualMapping = detection && !detection.confident && !manualColumns

  async function handleFile(file) {
    if (!file) return
    setError('')
    setParsing(true)
    setDetection(null)
    setManualColumns(null)
    setRows(null)
    try {
      const { headers, data } = await parseCsvFile(file)
      const sample = data.slice(0, 20)
      const detected = detectColumns(headers, sample)
      setDetection({ headers, data, ...detected })
      if (detected.confident) {
        await buildPreview(data, detected.columns)
      }
    } catch (err) {
      setError(errorText(err))
    } finally {
      setParsing(false)
    }
  }

  async function buildPreview(data, cols) {
    setError('')
    try {
      const built = buildCsvRows(data, cols)
      const dates = built.map((r) => r.occurredOn).filter(Boolean).sort()
      const [existing, rules] = await Promise.all([
        dates.length > 0
          ? listTransactionsInRange({ from: dates[0], to: dayAfter(dates[dates.length - 1]) })
          : Promise.resolve([]),
        listCategoryRules(),
      ])
      // Linhas que parecem já registadas (lib/importDuplicates.js): iguais ou
      // com o mesmo dia e valor mas outra nota. Ambas vêm desmarcadas.
      const duplicates = findDuplicates(existing, built)

      setCategoryRules(rules)

      const account = lastAccountId(accounts, 'expense')
      setDefaultAccountId(account)

      const withDefaults = built.map((row, i) => {
        const likelyDuplicate = duplicates[i].level !== null
        return {
          ...row,
          included: !row.invalid && !likelyDuplicate,
          likelyDuplicate,
          duplicateLevel: duplicates[i].level,
          duplicateOf: duplicates[i].match,
          accountId: account,
          categoryId: row.invalid ? '' : defaultCategoryFor(row.type, rules, row.note),
          note: row.note,
        }
      })
      setRows(withDefaults)
    } catch (err) {
      setError(errorText(err))
    }
  }

  const defaultCategoryFor = (type, rules, note) => startingCategoryId({ categories, rules, type, note })

  async function handleConfirmManualMapping(cols) {
    setManualColumns(cols)
    setParsing(true)
    try {
      await buildPreview(detection.data, cols)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setParsing(false)
    }
  }

  function updateRow(index, changes) {
    setRows((prev) => prev.map((r) => (r.index === index ? { ...r, ...changes } : r)))
  }

  function applyDefaultAccountToAll(accountId) {
    setDefaultAccountId(accountId)
    setRows((prev) => prev.map((r) => ({ ...r, accountId })))
  }

  // Trocar Gasto/Ganho tem de re-sugerir a categoria: as categorias são de um
  // tipo só, e manter a antiga deixaria a linha com uma categoria de gastos num
  // ganho (o <select> ficava vazio e a gravação era rejeitada).
  function changeRowType(index, type) {
    setRows((prev) =>
      prev.map((r) =>
        r.index === index ? { ...r, type, categoryId: defaultCategoryFor(type, categoryRules, r.note) } : r,
      ),
    )
  }

  // Alguns bancos exportam os gastos como valores positivos (ou invertem as
  // colunas Débito/Crédito): aí o extrato inteiro entra ao contrário e trocar
  // linha a linha seria impraticável.
  function invertAllTypes() {
    setRows((prev) =>
      prev.map((r) => {
        if (r.invalid) return r
        const type = r.type === 'income' ? 'expense' : 'income'
        return { ...r, type, categoryId: defaultCategoryFor(type, categoryRules, r.note) }
      }),
    )
  }

  // Só às linhas do mesmo tipo: uma categoria de gastos num ganho deixava o registo fora dos dois
  // totais (ou a base de dados recusava a importação inteira).
  function applyBulkCategory(categoryId) {
    setBulkCategoryId(categoryId)
    const type = categories.find((c) => c.id === categoryId)?.type
    if (!type) return
    setRows((prev) => prev.map((r) => (r.included && r.type === type ? { ...r, categoryId } : r)))
  }

  function resetAll() {
    setDetection(null)
    setManualColumns(null)
    setRows(null)
    setError('')
  }

  async function handleImport() {
    const included = rows.filter((r) => r.included)
    if (included.length === 0) {
      setError(t('bank.pickOne'))
      return
    }
    if (included.some((r) => !r.accountId || !r.categoryId)) {
      setError(t('bank.missing'))
      return
    }
    // A nota é o nome do registo na lista: alguns bancos deixam linhas sem descrição.
    const unnamed = included.filter((r) => !String(r.note ?? '').trim()).length
    if (unnamed > 0) {
      setError(t(unnamed === 1 ? 'bank.noNote1' : 'bank.noNoteN', { n: unnamed }))
      return
    }
    setImporting(true)
    setError('')
    try {
      const values = included.map((r) => ({
        occurredOn: r.occurredOn,
        type: r.type,
        amount: r.amount,
        note: r.note,
        categoryId: r.categoryId,
        accountId: r.accountId,
      }))
      await saveOnce(values, (id) => createTransactionsBulk(values, id))
      toast.success(t('imp.imported', { n: included.length }))
      resetAll()
    } catch (err) {
      toast.error(t('imp.failed', { msg: errorText(err) }))
    } finally {
      setImporting(false)
    }
  }

  const includedCount = rows?.filter((r) => r.included).length ?? 0

  return (
    <>
      <PageHeader title={t('bank.title')} subtitle={t('bank.desc')} />

      {!detection && (
        <label className="pressable flex cursor-pointer flex-col items-center justify-center gap-2 rounded-group bg-surface px-4 py-10 text-center has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
          <Upload size={24} className="text-accent" aria-hidden="true" />
          <span className="text-base font-medium text-label">
            {parsing ? t('bank.reading') : t('bank.choose')}
          </span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            disabled={parsing}
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </label>
      )}

      {needsManualMapping && (
        <ManualColumnMapping headers={detection.headers} onConfirm={handleConfirmManualMapping} disabled={parsing} />
      )}

      {!rows && error && (
        <p role="alert" className="px-1 text-sm text-negative">
          {error}
        </p>
      )}

      {rows && rows.length > 0 && (
        <div data-unsaved className="space-y-4">
          <Group header={t('bank.bulk')} footer={t('bank.swapHelp')}>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="bank-account" className={labelClass}>{t('bank.allAccount')}</label>
                <select
                  id="bank-account"
                  value={defaultAccountId}
                  onChange={(e) => applyDefaultAccountToAll(e.target.value)}
                  className={inputClass}
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="bank-category" className={labelClass}>{t('bank.selCategory')}</label>
                <select
                  id="bank-category"
                  value={bulkCategoryId}
                  onChange={(e) => applyBulkCategory(e.target.value)}
                  className={inputClass}
                >
                  <option value="">{t('bank.choosePh')}</option>
                  {ROW_TYPES.map((opt) => (
                    <optgroup key={opt.value} label={t(opt.labelKey)}>
                      {categories
                        .filter((c) => c.type === opt.value)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="button"
              onClick={invertAllTypes}
              className={`${secondaryButton} mt-4 flex w-full items-center justify-center gap-1.5`}
            >
              <ArrowLeftRight size={16} aria-hidden="true" />
              {t('bank.swap')}
            </button>
          </Group>

          <p className="px-1 text-xs text-label-2">{t('bank.readCount', { rows: rows.length, sel: includedCount })}</p>

          <ul className="space-y-2">
            {rows.map((row) => (
              <RowCard
                key={row.index}
                row={row}
                accounts={accounts}
                categories={categories.filter((c) => c.type === row.type)}
                onChange={(changes) => updateRow(row.index, changes)}
                onTypeChange={(type) => changeRowType(row.index, type)}
              />
            ))}
          </ul>

          {error && (
            <p role="alert" className="px-1 text-sm text-negative">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={resetAll} disabled={importing} className={secondaryButton}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={handleImport}
              disabled={importing || includedCount === 0}
              className={`${primaryButton} flex flex-1 items-center justify-center gap-1.5`}
            >
              <Upload size={16} aria-hidden="true" />
              {importing ? t('imp.importing') : t('imp.importN', { n: includedCount })}
            </button>
          </div>
        </div>
      )}
    </>
  )
}

function RowCard({ row, accounts, categories, onChange, onTypeChange }) {
  return (
    <li
      className={`space-y-2 rounded-group p-4 ${row.invalid ? 'bg-negative/10' : 'bg-surface'}`}
    >
      <label className="flex items-start gap-2.5">
        <input
          type="checkbox"
          checked={row.included}
          disabled={row.invalid}
          onChange={(e) => onChange({ included: e.target.checked })}
          className={checkboxClass}
        />
        <span className="min-w-0 flex-1 text-sm">
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-label-2">{row.originalDate || t('bank.noDate')}</span>
            <span className={`amount text-base font-semibold ${row.type === 'income' ? 'text-positive' : 'text-negative'}`}>
              {row.invalid ? row.originalAmount || '—' : eur(row.amount)}
            </span>
          </span>
          {row.invalid && (
            <span className="mt-0.5 flex items-center gap-1 text-xs leading-snug text-negative">
              <TriangleAlert size={14} aria-hidden="true" className="shrink-0" /> {t('bank.unreadable')}
            </span>
          )}
          {row.likelyDuplicate && (
            <span className="mt-0.5 flex items-center gap-1 text-xs leading-snug text-warning">
              <TriangleAlert size={14} aria-hidden="true" className="shrink-0" />{' '}
              {row.duplicateLevel === 'likely'
                ? t('bank.duplicateLikely', { note: row.duplicateOf || t('common.noNote') })
                : t('bank.duplicate')}
            </span>
          )}
        </span>
      </label>

      {!row.invalid && (
        <div className="space-y-2">
          <Segmented
            label={t('bank.typeAria')}
            value={row.type}
            disabled={!row.included}
            onChange={onTypeChange}
            options={ROW_TYPES.map((opt) => ({ value: opt.value, label: t(opt.labelKey), tone: opt.tone }))}
          />
          <input
            type="text"
            value={row.note}
            onChange={(e) => onChange({ note: e.target.value })}
            placeholder={t('common.note')}
            aria-label={t('common.note')}
            disabled={!row.included}
            className={inputClass}
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={row.accountId}
              onChange={(e) => onChange({ accountId: e.target.value })}
              aria-label={t('common.account')}
              disabled={!row.included}
              className={inputClass}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select
              value={row.categoryId}
              onChange={(e) => onChange({ categoryId: e.target.value })}
              aria-label={t('common.category')}
              disabled={!row.included}
              className={inputClass}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
    </li>
  )
}

const ROLE_LABELS = {
  date: 'bank.col.date',
  amount: 'bank.col.amount',
  debit: 'bank.col.debit',
  credit: 'bank.col.credit',
  description: 'bank.col.description',
}

function ManualColumnMapping({ headers, onConfirm, disabled }) {
  const [cols, setCols] = useState({ date: '', amount: '', debit: '', credit: '', description: '' })

  const canConfirm = useMemo(() => Boolean(cols.date) && (Boolean(cols.amount) || (cols.debit && cols.credit)), [cols])

  return (
    <div className="space-y-3 rounded-group bg-surface p-4">
      <p className="text-sm leading-snug text-label-2">{t('bank.manualHelp')}</p>
      {Object.entries(ROLE_LABELS).map(([role, label]) => (
        <div key={role}>
          <label htmlFor={`bank-col-${role}`} className={labelClass}>{t(label)}</label>
          <select
            id={`bank-col-${role}`}
            value={cols[role]}
            onChange={(e) => setCols((prev) => ({ ...prev, [role]: e.target.value }))}
            className={inputClass}
          >
            <option value="">{t('bank.none')}</option>
            {headers.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onConfirm(cols)}
        disabled={!canConfirm || disabled}
        className={`${primaryButton} w-full`}
      >
        {t('bank.confirmCols')}
      </button>
    </div>
  )
}
