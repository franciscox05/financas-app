import { t } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { useMoneyText } from '../context/privacyContext'
import { useToast } from '../context/toastContext'
import { ensureLendingCategory } from '../lib/db'
import { rememberAccount } from '../lib/defaultAccount'
import { shortDate } from '../lib/format'
import { listEntries } from '../lib/friendsDb'
import { getMirrorIsLoan, getMirrorSettlement, mergeDuplicateRepayment, respondCancel, respondEntry } from '../lib/linkedDb'
import { canRespond, findDuplicateRepayment, isCancelRequestForMe, loanAcceptType, noteForMe } from '../lib/linkedLogic'
import { notifyPendingChanged } from '../lib/pendingEvents'
import LoanAcceptFields from './LoanAcceptFields'
import ReleaseButton from './ReleaseButton'
import SettlementFields from './SettlementFields'
import { inputClass, primaryButton, secondaryButton } from './ui/styles'
import { errorText } from '../lib/errorText'

const EMPTY_CHOICE = { ready: false, settlement: '', accountId: null, categoryId: null }

// Ações de uma linha do conta-corrente de um amigo ligado. `onChanged` recarrega
// o ecrã; `onResend` abre a folha pré-preenchida para corrigir um contestado.
export default function PendingEntryActions({ entry, friend, viewerId, onChanged, onResend }) {
  const toast = useToast()
  const money = useMoneyText()
  const [mode, setMode] = useState(null) // null | 'contest' | 'accept' | 'acceptLoan' | 'duplicate'
  // Tipo da transação de um empréstimo aceite ('income' | 'expense'), ver loanAcceptType.
  const [loanType, setLoanType] = useState(null)
  const [note, setNote] = useState('')
  const [choice, setChoice] = useState(EMPTY_CHOICE)
  const [suggestedSettlement, setSuggestedSettlement] = useState('')
  const [loadingSuggestion, setLoadingSuggestion] = useState(false)
  // A mesma devolução já registada por mim: { entry, mode } (ver findDuplicateRepayment), ou null.
  const [duplicate, setDuplicate] = useState(null)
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
  // Aceitar com dinheiro a entrar ou a sair de uma conta minha (`type` 'income' | 'expense').
  async function acceptIntoAccount(type, { settlement, accountId, categoryId }) {
    const lendingId = accountId ? categoryId || (await ensureLendingCategory(type)).id : null
    const note = noteForMe(entry, viewerId, friend.name)
    await respondEntry({ id: entry.id, accept: true, note: note === entry.note ? null : note, settlement, accountId, categoryId: lendingId })
    if (accountId) rememberAccount(type, accountId)
  }

  // Aceitar uma devolução: primeiro vê se não é a mesma que eu já registei (os dois a registar o
  // mesmo pagamento contava-o a dobrar) e traz a forma de pagamento que o amigo escolheu.
  async function startAcceptRepayment() {
    setChoice(EMPTY_CHOICE)
    setError('')
    setSuggestedSettlement('')
    setLoadingSuggestion(true)
    // Sem sugestão ou sem lista não é bloqueante: aceita-se como sempre.
    const [suggestion, entries] = await Promise.all([
      getMirrorSettlement(entry.id).catch(() => null),
      listEntries(friend.id).catch(() => []),
    ])
    if (!mounted.current) return
    setSuggestedSettlement(suggestion ?? '')
    setLoadingSuggestion(false)
    const same = findDuplicateRepayment(entry, entries, viewerId)
    setDuplicate(same)
    setMode(same ? 'duplicate' : 'accept')
  }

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
            {t('pend.whatsWrong')}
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

    if (mode === 'duplicate' && duplicate) {
      const values = { name: friend.name, value: money(entry.amount), date: shortDate(duplicate.entry.occurred_on) }
      return (
        <div className="space-y-2">
          <p className="text-sm text-label">{t('dup.askSame', values)}</p>
          {errorLine}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                duplicate.mode === 'merge'
                  ? run(() => mergeDuplicateRepayment(entry.id, duplicate.entry.id), t('dup.merged'))
                  : run(() => respondEntry({ id: entry.id, accept: false, note: t('dup.contestNote') }), t('dup.contested', values))
              }
              className={primaryButton}
            >
              {busy ? t('common.saving') : t('dup.same')}
            </button>
            <button type="button" disabled={busy} onClick={() => setMode('accept')} className={secondaryButton}>
              {t('dup.two')}
            </button>
          </div>
        </div>
      )
    }

    if (mode === 'accept') {
      return (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (!choice.ready) return
            run(() => acceptIntoAccount(entry.kind === 'repaid_to_me' ? 'income' : 'expense', choice), t('pend.accepted'))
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

    if (mode === 'acceptLoan' && loanType) {
      return (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (!choice.ready) return
            run(() => acceptIntoAccount(loanType, choice), t('pend.accepted'))
          }}
        >
          <LoanAcceptFields type={loanType} idPrefix={`accept-${entry.id}`} disabled={busy} onChange={setChoice} />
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
              if (entry.is_forgiveness) {
                // Um perdão não mexe em dinheiro: não há conta nem forma de pagamento a escolher.
                run(() => respondEntry({ id: entry.id, accept: true, settlement: 'offset' }), t('pend.accepted'))
              } else if (isRepayment) {
                await startAcceptRepayment()
              } else {
                // Empréstimo de dinheiro: pede a conta antes de aceitar. Do lado "paid_for_them"
                // só o servidor sabe se o movimento do outro é um empréstimo.
                let type = loanAcceptType(entry)
                if (!type && entry.kind === 'paid_for_them') {
                  setError('')
                  setLoadingSuggestion(true)
                  try {
                    type = loanAcceptType(entry, await getMirrorIsLoan(entry.id))
                  } catch (err) {
                    // Sem saber se é um empréstimo não se aceita (faltaria a conta).
                    if (mounted.current) setError(errorText(err))
                    return
                  } finally {
                    if (mounted.current) setLoadingSuggestion(false)
                  }
                }
                if (!mounted.current) return
                if (type) {
                  setChoice(EMPTY_CHOICE)
                  setError('')
                  setLoanType(type)
                  setMode('acceptLoan')
                } else {
                  run(() => respondEntry({ id: entry.id, accept: true }), t('pend.accepted'))
                }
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
      <ReleaseButton action="cancel" entry={entry} friend={friend} onChanged={onChanged} className={secondaryButton}>
        {t('rel.cancelOk')}
      </ReleaseButton>
    )
  }

  if (isCancelRequestForMe(entry, viewerId)) {
    return (
      <div className="space-y-2">
        {errorLine}
        <div className="flex gap-2">
          <ReleaseButton action="accept" entry={entry} friend={friend} onChanged={onChanged} disabled={busy} className={primaryButton}>
            {t('pend.accept')}
          </ReleaseButton>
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
      <div className="flex gap-2">
        {onResend && (
          <button type="button" onClick={() => onResend(entry)} className={secondaryButton}>
            {t('pend.fixResend')}
          </button>
        )}
        <ReleaseButton action="retire" entry={entry} friend={friend} onChanged={onChanged} className={secondaryButton}>
          {t('pend.cancelEntry')}
        </ReleaseButton>
      </div>
    )
  }

  return null
}
