import { useRef, useState } from 'react'
import { useMoneyText } from '../context/privacyContext'
import { useToast } from '../context/toastContext'
import { t } from '../i18n'
import { listCategories } from '../lib/db'
import { keepCategoryId, releaseEffect } from '../lib/entryRelease'
import { errorText } from '../lib/errorText'
import { getEntryPurchase } from '../lib/friendsDb'
import { cancelPendingEntry, requestCancel, respondCancel, retireDeclinedEntry } from '../lib/linkedDb'
import { notifyPendingChanged } from '../lib/pendingEvents'
import ConfirmDialog from './ConfirmDialog'

// Ações que fazem um movimento partilhado deixar de valer.
const RELEASE = {
  cancel: { titleKey: 'rel.cancelQ', confirmKey: 'rel.cancelOk', doneKey: 'pend.requestCancelled', act: cancelPendingEntry },
  retire: { titleKey: 'rel.retireQ', confirmKey: 'pend.cancelEntry', doneKey: 'pend.entryCancelled', act: retireDeclinedEntry },
  accept: {
    titleKey: 'rel.acceptQ',
    confirmKey: 'rel.acceptOk',
    doneKey: 'pend.annulled',
    act: (id, options) => respondCancel(id, true, options),
  },
  request: { titleKey: 'pend.requestAnnulQ', confirmKey: 'pend.requestAnnul', doneKey: 'pend.annulRequested', act: requestCancel },
}

// Botão de uma dessas ações: vê o que está ligado na conta, pergunta dizendo o que vai mesmo acontecer
// (lib/entryRelease.js) e só depois age. `label` é o nome do botão quando só tem um ícone.
export default function ReleaseButton({ action, entry, friend, onChanged, disabled = false, label, className, children }) {
  const toast = useToast()
  const money = useMoneyText()
  const [ask, setAsk] = useState(null) // { purchase, effect }
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const { titleKey, confirmKey, doneKey, act } = RELEASE[action]

  // Uma só ação de cada vez, também contra duplo toque antes de o ecrã se atualizar.
  async function once(task) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    try {
      await task()
    } catch (err) {
      toast.error(errorText(err))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  async function release(purchase, keep) {
    let message = t(doneKey)
    if (keep) {
      const categories = await listCategories()
      const keepId = keepCategoryId(purchase, categories)
      if (!keepId) throw new Error(t('rel.noCategory'))
      await act(entry.id, { keepCategoryId: keepId })
      message = t('rel.kept', { category: categories.find((c) => c.id === keepId).name })
    } else {
      await act(entry.id)
    }
    notifyPendingChanged()
    toast.success(message)
    await onChanged()
  }

  const start = () =>
    once(async () => {
      // Aceitar a anulação de um movimento sem nada na conta não tem consequências a explicar.
      if (action === 'accept' && !entry.transaction_id) return release()
      const purchase = await getEntryPurchase(entry)
      setAsk({ purchase, effect: releaseEffect(entry, purchase) })
    })

  function confirm(keep) {
    const { purchase } = ask
    setAsk(null)
    once(() => release(purchase, keep))
  }

  return (
    <>
      <button type="button" onClick={start} disabled={disabled || busy} aria-label={label} className={className}>
        {children}
      </button>
      <ConfirmDialog
        open={ask !== null}
        title={t(titleKey)}
        message={
          ask ? t(action === 'request' ? `rel.request.${ask.effect}` : `rel.now.${ask.effect}`, { name: friend.name, value: money(entry.amount) }) : ''
        }
        confirmLabel={t(confirmKey)}
        cancelLabel={t('pend.back')}
        onCancel={() => setAsk(null)}
        onConfirm={() => confirm(false)}
        // Pedir a anulação não mexe em nada até o amigo aceitar: aí não há nada para escolher já.
        secondaryLabel={ask?.effect === 'whole' && action !== 'request' ? t('rel.keep') : undefined}
        onSecondary={() => confirm(true)}
      />
    </>
  )
}
