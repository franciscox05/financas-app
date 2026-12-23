import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useT } from '../i18n'
import { forgetDevice } from '../lib/deviceData'
import { errorText } from '../lib/errorText'
import { deleteAccount } from '../lib/profileDb'
import Modal from './Modal'
import Field, { FieldError } from './ui/Field'
import SheetTitle from './ui/SheetTitle'
import { dangerButton, inputClass, secondaryButton } from './ui/styles'

// Definições → Apagar conta (RGPD). Não dá para desfazer, por isso pede que se escreva a palavra de
// confirmação. Quem apaga é a base de dados, só com o id da própria sessão.
export default function DeleteAccountSection() {
  const t = useT()
  const { signOut } = useAuth()
  const [open, setOpen] = useState(false)

  async function handleDelete() {
    await deleteAccount()
    forgetDevice()
    await signOut()
  }

  return (
    <section>
      <button type="button" onClick={() => setOpen(true)} className={`${dangerButton} w-full`}>
        {t('del.button')}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} label={t('del.title')}>
        <DeleteAccountForm onDelete={handleDelete} onCancel={() => setOpen(false)} />
      </Modal>
    </section>
  )
}

function DeleteAccountForm({ onDelete, onCancel }) {
  const t = useT()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const word = t('del.word')
  const ready = typed.trim().toUpperCase() === word

  async function handleSubmit(e) {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setError('')
    try {
      await onDelete()
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <SheetTitle>{t('del.title')}</SheetTitle>
      <p className="text-sm leading-snug text-label">{t('del.body')}</p>
      <p className="text-sm leading-snug text-label-2">{t('del.exportFirst')}</p>
      <Field id="delete-confirm" label={t('del.typeToConfirm', { word })}>
        <input
          id="delete-confirm"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          className={inputClass}
        />
      </Field>
      <FieldError id="delete" error={error} />
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className={`${secondaryButton} flex-1`}>
          {t('common.cancel')}
        </button>
        <button type="submit" disabled={!ready || busy} className={`${dangerButton} flex-1`}>
          {busy ? t('del.busy') : t('del.confirm')}
        </button>
      </div>
    </form>
  )
}
