import { ChevronLeft } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useToast } from '../context/toastContext'
import { t } from '../i18n'
import { listGroupTransactions, updateLinkedTransaction, updateTransactionsBulk } from '../lib/db'
import { eur } from '../lib/format'
import { listFriendsWithBalance, listLedgerLinksForTransactions } from '../lib/friendsDb'
import { fromCents, partsFromTransactions, toCents, validateParts } from '../lib/parts'
import { savePartsGroup } from '../lib/partsDb'
import { ErrorNotice, ListSkeleton } from './Feedback'
import OptionalTimeField from './OptionalTimeField'
import PartsEditor from './PartsEditor'
import { buttonBase } from './ui/styles'
import { errorText } from '../lib/errorText'

// Dividir (ou rever) as partes de um registo que já existe, dentro do modal
// de detalhe do Registo. O total é o que saiu/entrou na conta e não muda aqui:
// as partes têm de somar esse valor.
const fieldClass = 'w-full min-w-0 rounded-control border-0 bg-fill px-3 text-label focus:ring-2 focus:ring-accent'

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
    const lendingCategoryId = categories.find((c) => c.type === 'expense' && c.is_lending)?.id
    if (parts.some((p) => p.friendId && !p.locked) && !lendingCategoryId) {
      setError(t('parts.err.noLending'))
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
      // As partes que já existiam ficam com a conta, data e hora novas (as novas já nascem com elas).
      const before = tx.occurred_time ? tx.occurred_time.slice(0, 5) : ''
      const shared = {}
      if (accountId !== tx.account_id) shared.account_id = accountId
      if (occurredOn !== tx.occurred_on) shared.occurred_on = occurredOn
      if (occurredTime !== before) shared.occurred_time = occurredTime || null
      // Só as partes que ficaram no mesmo sítio (as trocadas por uma de pessoa foram apagadas).
      const removed = new Set(parts.filter((p) => p.id && p.friendId && !p.locked).map((p) => p.id))
      const kept = parts.filter((p) => p.id && !removed.has(p.id))
      if (kept.length > 0 && Object.keys(shared).length > 0) {
        // Partes de pessoa: mudam a transação E o movimento na ficha da pessoa (mesma data),
        // pela função do servidor; as outras mudam só a transação.
        const personIds = new Set(kept.filter((p) => p.locked).map((p) => p.id))
        for (const p of kept.filter((x) => personIds.has(x.id))) {
          const orig = state.existing.find((x) => x.id === p.id)
          await updateLinkedTransaction(p.id, {
            amount: Number(orig?.amount ?? p.amount),
            categoryId: orig?.category_id,
            accountId,
            occurredOn,
            note: orig?.note ?? null,
            occurredTime,
            changeTime: occurredTime !== before,
          })
        }
        const plainIds = kept.filter((p) => !personIds.has(p.id)).map((p) => p.id)
        if (plainIds.length > 0) await updateTransactionsBulk(plainIds, shared)
      }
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
              required
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('parts.namePlaceholder')}
              className={fieldClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="min-w-0">
              <label htmlFor="parts-account" className="mb-1.5 block text-[0.8125rem] font-medium text-label-2">
                {t('common.account')}
              </label>
              <select id="parts-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} className={fieldClass}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label htmlFor="parts-date" className="mb-1.5 block text-[0.8125rem] font-medium text-label-2">
                {t('tx.field.date')}
              </label>
              <input id="parts-date" type="date" required value={occurredOn} onChange={(e) => setOccurredOn(e.target.value)} className={fieldClass} />
            </div>
          </div>
          <OptionalTimeField id="parts-time" label={t('time.label')} value={occurredTime} onChange={setOccurredTime} inputClass={fieldClass} />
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
