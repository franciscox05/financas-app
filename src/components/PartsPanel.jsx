import { ChevronLeft } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useToast } from '../context/toastContext'
import { t } from '../i18n'
import { listGroupTransactions } from '../lib/db'
import { eur } from '../lib/format'
import { listFriendsWithBalance, listLedgerLinksForTransactions } from '../lib/friendsDb'
import { fromCents, partsFromTransactions, toCents, validateParts } from '../lib/parts'
import { savePartsGroup } from '../lib/partsDb'
import { ErrorNotice, ListSkeleton } from './Feedback'
import PartsEditor from './PartsEditor'
import { buttonBase } from './ui/styles'

// Dividir (ou rever) as partes de um registo que já existe, dentro do modal
// de detalhe do Registo. O total é o que saiu/entrou na conta e não muda aqui:
// as partes têm de somar esse valor.
export default function PartsPanel({ tx, categories, titleId, onBack, onSaved }) {
  const toast = useToast()
  const [state, setState] = useState({ loading: true, error: '', existing: [], friends: [] })
  const [parts, setParts] = useState([])
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const lendingIds = useMemo(() => new Set(categories.filter((c) => c.is_lending).map((c) => c.id)), [categories])

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const existing = tx.group_id ? await listGroupTransactions([tx.group_id]) : [tx]
        const [links, friends] = await Promise.all([
          listLedgerLinksForTransactions(existing.map((x) => x.id)),
          listFriendsWithBalance().catch(() => []),
        ])
        if (cancelled) return
        const sorted = [...existing].sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1))
        const names = new Map(friends.map((f) => [f.id, f.name]))
        setParts(partsFromTransactions(sorted, links, lendingIds, names))
        setTitle(sorted.find((x) => x.group_title)?.group_title ?? '')
        setState({ loading: false, error: '', existing: sorted, friends })
      } catch (err) {
        if (!cancelled) setState((s) => ({ ...s, loading: false, error: err.message }))
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [tx, lendingIds])

  const totalCents = state.existing.reduce((s, x) => s + toCents(x.amount), 0)
  const isGroup = state.existing.length > 1

  async function handleSave() {
    const problem = validateParts(totalCents, parts, { type: tx.type, allowSingle: isGroup })
    if (problem) {
      setError(t(problem, { total: eur(fromCents(totalCents)) }))
      return
    }
    const lendingCategoryId = categories.find((c) => c.type === 'expense' && c.is_lending)?.id
    if (parts.some((p) => p.friendId && !p.locked) && !lendingCategoryId) {
      setError(t('parts.err.noLending'))
      return
    }
    setBusy(true)
    setError('')
    try {
      await savePartsGroup({
        base: {
          type: tx.type,
          accountId: tx.account_id,
          occurredOn: tx.occurred_on,
          occurredTime: tx.occurred_time ? tx.occurred_time.slice(0, 5) : '',
        },
        groupId: tx.group_id ?? null,
        groupTitle: title,
        parts,
        existing: state.existing,
        totalCents,
        lendingCategoryId,
        friends: state.friends,
      })
      toast.success(parts.length > 1 ? t('parts.saved', { n: parts.length }) : t('parts.joined'))
      onSaved()
    } catch (err) {
      toast.error(t('common.saveFailed', { msg: err.message }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="mb-1 flex items-center gap-1">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('parts.back')}
          className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-full text-accent"
        >
          <ChevronLeft size={24} aria-hidden="true" />
        </button>
        <h2 id={titleId} className="text-[1.25rem] leading-tight font-bold tracking-tight text-label">
          {isGroup ? t('parts.titleEdit') : t('parts.titleNew')}
        </h2>
      </div>

      {state.loading ? (
        <ListSkeleton rows={2} />
      ) : state.error ? (
        <ErrorNotice message={state.error} />
      ) : (
        <>
          <p className="text-[0.9375rem] text-label-2">
            {t('parts.totalLine', { total: eur(fromCents(totalCents)) })}
            {!isGroup && ` ${t('parts.howTo')}`}
          </p>
          <div>
            <label htmlFor="parts-title" className="mb-1.5 block text-[0.8125rem] font-medium text-label-2">
              {t('parts.nameLabel')}
            </label>
            <input
              id="parts-title"
              type="text"
              value={title}
              maxLength={80}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('parts.namePlaceholder')}
              className="w-full min-w-0 rounded-control border-0 bg-fill px-3 text-label focus:ring-2 focus:ring-accent"
            />
          </div>
          <PartsEditor
            totalCents={totalCents}
            type={tx.type}
            categories={categories}
            friends={state.friends}
            parts={parts}
            onChange={(next) => {
              setError('')
              setParts(next)
            }}
          />
          {error && (
            <p role="alert" className="text-sm text-negative">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={handleSave} disabled={busy} className={`${buttonBase} flex-1 bg-accent-fill text-white`}>
              {busy ? t('common.saving') : t('common.save')}
            </button>
            <button type="button" onClick={onBack} disabled={busy} className={`${buttonBase} flex-1 bg-fill text-label`}>
              {t('common.cancel')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
