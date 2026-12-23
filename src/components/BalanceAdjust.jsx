import { useState } from 'react'
import { useToast } from '../context/toastContext'
import { useT } from '../i18n'
import { parseBalanceValue } from '../lib/balanceInput'
import { today } from '../lib/dates'
import { createSnapshot, deleteSnapshot } from '../lib/db'
import { errorText } from '../lib/errorText'
import { eurSigned } from '../lib/format'
import Money from './Money'
import AmountInput from './ui/AmountInput'
import Field from './ui/Field'
import { inputClass, primaryButton, secondaryButton } from './ui/styles'

// "Acertar saldo": escreve-se quanto a conta tem de verdade e vê-se logo a diferença para o que a app
// calcula. Fica registado como acerto com a data de hoje (ver `balanceAt`); o aviso traz "Desfazer".
export default function BalanceAdjust({ account, balance, onChanged }) {
  const t = useT()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const value = parseBalanceValue(text)
  const difference = value === null ? null : Math.round((value - balance) * 100) / 100

  function close() {
    setOpen(false)
    setText('')
    setError('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (value === null) {
      setError(t('adj.err'))
      return
    }
    setSaving(true)
    try {
      const saved = await createSnapshot({ accountId: account.id, value, snapshotDate: today() })
      close()
      onChanged()
      toast.success(t('adj.saved', { name: account.name }), {
        action: {
          label: t('common.undo'),
          onClick: () =>
            deleteSnapshot(saved.id)
              .then(onChanged)
              .catch((err) => toast.error(t('common.undoFailed', { msg: errorText(err) }))),
        },
      })
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSaving(false)
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${secondaryButton} w-full`}>
        {t('adj.open')}
      </button>
    )
  }

  const id = `adjust-${account.id}`
  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-control bg-fill p-3">
      <Field id={id} label={t('adj.label')} error={error}>
        <AmountInput
          id={id}
          autoFocus
          value={text}
          onChange={(next) => {
            setText(next)
            setError('')
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-help`}
          className={inputClass}
        />
        <p id={`${id}-help`} className="mt-1.5 text-xs leading-snug text-label-2">
          {difference === null ? (
            t('adj.help')
          ) : difference === 0 ? (
            t('adj.same')
          ) : (
            <Money>{t('adj.difference', { value: eurSigned(difference) })}</Money>
          )}
        </p>
      </Field>
      <div className="flex gap-2">
        <button type="button" onClick={close} className={`${secondaryButton} flex-1`}>
          {t('common.cancel')}
        </button>
        <button type="submit" disabled={saving} className={`${primaryButton} flex-1`}>
          {saving ? t('common.saving') : t('common.save')}
        </button>
      </div>
    </form>
  )
}
