import { ChevronLeft } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useToast } from '../context/toastContext'
import { t } from '../i18n'
import { ensureLendingCategory, listGroupTransactions } from '../lib/db'
import { eur } from '../lib/format'
import { listFriendsWithBalance, listLedgerLinksForTransactions } from '../lib/friendsDb'
import { fromCents, partsFromTransactions, toCents, validateParts } from '../lib/parts'
import { savePartsGroup } from '../lib/partsDb'
import { ErrorNotice, ListSkeleton } from './Feedback'
import OptionalTimeField from './OptionalTimeField'
import SheetTitle from './ui/SheetTitle'
import PartsEditor from './PartsEditor'
import Field, { FieldError } from './ui/Field'
import { focusRing, inputClass, primaryButton } from './ui/styles'
import { errorText } from '../lib/errorText'

// Dividir (ou rever) as partes de um registo que já existe, dentro do modal
// de detalhe do Registo. O total é o que saiu/entrou na conta e não muda aqui:
// as partes têm de somar esse valor.
export default function PartsPanel({ tx, categories, accounts = [], titleId, onBack, onSaved }) {
  const toast = useToast()
  const [state, setState] = useState({ loading: true, error: '', existing: [], friends: [] })
  const [parts, setParts] = useState([])
  const [title, setTitle] = useState('')
  const [accountId, setAccountId] = useState(tx.account_id)
  const [occurredOn, setOccurredOn] = useState(tx.occurred_on)
  const [occurredTime, setOccurredTime] = useState(tx.occurred_time ? tx.occurred_time.slice(0, 5) : '')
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
        if (!cancelled) setState((s) => ({ ...s, loading: false, error: errorText(err) }))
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
    if (!title.trim()) {
      setError(t('parts.err.name'))
      return
    }
    if (!accountId || !occurredOn) {
      setError(t('parts.err.accountDate'))
      return
    }
    const problem = validateParts(totalCents, parts, { type: tx.type, allowSingle: isGroup, requireNote: true })
    if (problem) {
      setError(t(problem, { total: eur(fromCents(totalCents)) }))
      return
    }
    // Mudar a data de partes de pessoas ligadas a uma conta Stingy: a data é partilhada com
    // essa pessoa e muda-se na ficha dela, não aqui.
    const friendStatus = new Map(state.friends.map((f) => [f.id, f.status]))
    if (occurredOn !== tx.occurred_on && parts.some((p) => p.locked && friendStatus.get(p.friendId) === 'connected')) {
      setError(t('parts.err.dateConnected'))
      return
    }
    setBusy(true)
    setError('')
    try {
      const lendingCategoryId = parts.some((p) => p.friendId && !p.locked)
        ? (await ensureLendingCategory('expense')).id
        : undefined
      await savePartsGroup({
        base: {
          type: tx.type,
          accountId,
          occurredOn,
          occurredTime,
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
      toast.error(t('common.saveFailed', { msg: errorText(err) }))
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
          className={`pressable -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full text-accent ${focusRing}`}
        >
          <ChevronLeft size={24} aria-hidden="true" />
        </button>
        <SheetTitle id={titleId}>{t(isGroup ? 'parts.titleEdit' : 'parts.titleNew')}</SheetTitle>
      </div>

      {state.loading ? (
        <ListSkeleton rows={2} />
      ) : state.error ? (
        <ErrorNotice message={state.error} />
      ) : (
        <>
          <p className="text-sm text-label-2">
            {t('parts.totalLine', { total: eur(fromCents(totalCents)) })}
            {!isGroup && ` ${t('parts.howTo')}`}
          </p>
          <Field id="parts-title" label={t('parts.nameLabel')}>
            <input
              id="parts-title"
              type="text"
              value={title}
              maxLength={80}
              required
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('parts.namePlaceholder')}
              className={inputClass}
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field id="parts-account" label={t('common.account')}>
              <select id="parts-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="parts-date" label={t('tx.field.date')}>
              <input id="parts-date" type="date" required value={occurredOn} onChange={(e) => setOccurredOn(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <OptionalTimeField id="parts-time" label={t('time.label')} value={occurredTime} onChange={setOccurredTime} />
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
          <FieldError id="parts" error={error} />
          <button type="button" onClick={handleSave} disabled={busy} className={`${primaryButton} w-full`}>
            {busy ? t('common.saving') : t('common.save')}
          </button>
        </>
      )}
    </div>
  )
}
