import { t } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { useToast } from '../context/toastContext'
import {
  cancelPendingEntry,
  getMirrorSettlement,
  requestCancel,
  respondCancel,
  respondEntry,
  retireDeclinedEntry,
} from '../lib/linkedDb'
import { canRequestCancel, canRespond, isCancelRequestForMe } from '../lib/linkedLogic'
import { notifyPendingChanged } from '../lib/pendingEvents'
import ConfirmDialog from './ConfirmDialog'
import SettlementFields from './SettlementFields'
import { inputClass, primaryButton, secondaryButton } from './ui/styles'
import { errorText } from '../lib/errorText'

const EMPTY_CHOICE = { ready: false, settlement: '', accountId: null, categoryId: null }

// Ações de uma linha do conta-corrente de um amigo ligado. `onChanged` recarrega
// o ecrã; `onResend` abre a folha pré-preenchida para corrigir um contestado.
export default function PendingEntryActions({ entry, friend, viewerId, onChanged, onResend }) {
  const toast = useToast()
  const [mode, setMode] = useState(null) // null | 'contest' | 'accept'
  const [note, setNote] = useState('')
  const [choice, setChoice] = useState(EMPTY_CHOICE)
  const [suggestedSettlement, setSuggestedSettlement] = useState('')
  const [loadingSuggestion, setLoadingSuggestion] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const mounted = useRef(true)
  const busyRef = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // Uma só ação de cada vez (também contra duplo toque antes de re-render).
  async function run(action, successMessage) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      await action()
      notifyPendingChanged()
      if (!mounted.current) return
      toast.success(successMessage)
      setMode(null)
      await onChanged()
    } catch (err) {
      if (mounted.current) setError(errorText(err))
    } finally {
      busyRef.current = false
      if (mounted.current) setBusy(false)
    }
  }

  const isRepayment = entry.kind === 'repaid_to_me' || entry.kind === 'repaid_to_them'
  const errorLine = error && (
    <p role="alert" className="text-sm text-negative">
      {error}
    </p>
  )

  if (canRespond(entry, viewerId)) {
    if (mode === 'contest') {
      return (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault()
            run(() => respondEntry({ id: entry.id, accept: false, note: note.trim() }), t('pend.contested'))
          }}
        >
          <label htmlFor={`contest-${entry.id}`} className="block text-xs font-medium text-label-2">
            O que não está certo? (opcional)
          </label>
          <input
            id={`contest-${entry.id}`}
            type="text"
            autoComplete="off"
            autoFocus
            value={note}
            disabled={busy}
            onChange={(e) => setNote(e.target.value)}
            className={inputClass}
          />
          {errorLine}
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className={primaryButton}>
              {busy ? t('pend.sending') : t('pend.contest')}
            </button>
            <button type="button" disabled={busy} onClick={() => setMode(null)} className={secondaryButton}>
              {t('pend.back')}
            </button>
          </div>
        </form>
      )
    }

    if (mode === 'accept') {
      return (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (!choice.ready) return
            run(
              () =>
                respondEntry({
                  id: entry.id,
                  accept: true,
                  settlement: choice.settlement,
                  accountId: choice.accountId,
                  categoryId: choice.categoryId,
                }),
              t('pend.accepted'),
            )
          }}
        >
          <SettlementFields
            kind={entry.kind}
            idPrefix={`accept-${entry.id}`}
            disabled={busy}
            onChange={setChoice}
            initialSettlement={suggestedSettlement}
          />
          {errorLine}
          <div className="flex gap-2">
            <button type="submit" disabled={busy || !choice.ready} className={primaryButton}>
              {busy ? t('common.saving') : t('pend.accept')}
            </button>
            <button type="button" disabled={busy} onClick={() => setMode(null)} className={secondaryButton}>
              {t('pend.back')}
            </button>
          </div>
        </form>
      )
    }

    return (
      <div className="space-y-2">
        <p className="text-sm text-label">{t('pend.isRight')}</p>
        {errorLine}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy || loadingSuggestion}
            onClick={async () => {
              if (isRepayment) {
                setChoice(EMPTY_CHOICE)
                setError('')
                setSuggestedSettlement('')
                setLoadingSuggestion(true)
                try {
                  const suggestion = await getMirrorSettlement(entry.id)
                  if (mounted.current) setSuggestedSettlement(suggestion ?? '')
                } catch {
                  // Sem sugestão não é bloqueante: o aceitador escolhe à mão.
                } finally {
                  if (mounted.current) setLoadingSuggestion(false)
                }
                if (mounted.current) setMode('accept')
              } else {
                run(() => respondEntry({ id: entry.id, accept: true }), t('pend.accepted'))
              }
            }}
            className={primaryButton}
          >
            {loadingSuggestion ? t('common.loadingDots') : t('pend.accept')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setNote('')
              setError('')
              setMode('contest')
            }}
            className={secondaryButton}
          >
            {t('pend.contest')}
          </button>
        </div>
      </div>
    )
  }

  if (entry.status === 'pending' && entry.mirror_id && entry.created_by === viewerId) {
    return (
      <div className="space-y-2">
        {errorLine}
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => cancelPendingEntry(entry.id), t('pend.requestCancelled'))}
          className={secondaryButton}
        >
          {busy ? t('pend.cancelling') : t('pend.cancel')}
        </button>
      </div>
    )
  }

  if (isCancelRequestForMe(entry, viewerId)) {
    return (
      <div className="space-y-2">
        {errorLine}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => respondCancel(entry.id, true), t('pend.annulled'))}
            className={primaryButton}
          >
            {t('pend.accept')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => respondCancel(entry.id, false), t('pend.annulRefused'))}
            className={secondaryButton}
          >
            {t('pend.refuse')}
          </button>
        </div>
      </div>
    )
  }

  if (entry.status === 'declined' && entry.created_by === viewerId && !entry.is_opening) {
    return (
      <div className="space-y-2">
        {errorLine}
        <div className="flex gap-2">
          {onResend && (
            <button type="button" disabled={busy} onClick={() => onResend(entry)} className={secondaryButton}>
              {t('pend.fixResend')}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => retireDeclinedEntry(entry.id), t('pend.entryCancelled'))}
            className={secondaryButton}
          >
            {busy ? t('pend.cancelling') : t('pend.cancelEntry')}
          </button>
        </div>
      </div>
    )
  }

  // O saldo anterior não se anula.
  if (canRequestCancel(entry) && !entry.is_opening) {
    return (
      <div className="space-y-2">
        {errorLine}
        {/* Ação rara: fica discreta (link pequeno) para não dominar cada linha do histórico. */}
        <button
          type="button"
          disabled={busy}
          onClick={() => setConfirmCancel(true)}
          className="-ml-1 min-h-11 px-1 text-[0.8125rem] font-medium text-label-3 underline-offset-2 hover:text-label-2 hover:underline disabled:opacity-50"
        >
          {t('pend.requestAnnul')}
        </button>
        <ConfirmDialog
          open={confirmCancel}
          title={t('pend.requestAnnulQ')}
          message={t('pend.requestAnnulMsg', { name: friend.name })}
          confirmLabel={t('pend.requestAnnul')}
          onCancel={() => setConfirmCancel(false)}
          onConfirm={() => {
            setConfirmCancel(false)
            run(() => requestCancel(entry.id), t('pend.annulRequested'))
          }}
        />
      </div>
    )
  }

  return null
}
