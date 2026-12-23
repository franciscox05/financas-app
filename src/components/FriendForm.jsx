import { useState } from 'react'
import { useToast } from '../context/toastContext'
import { t } from '../i18n'
import { errorText } from '../lib/errorText'
import { createFriend, updateFriend } from '../lib/friendsDb'
import Field, { FieldError } from './ui/Field'
import SheetTitle from './ui/SheetTitle'
import { checkboxClass, inputClass, primaryButton } from './ui/styles'

// Folha de um amigo: criar (sem `friend`) ou mudar o nome e o telemóvel. `onSaved` recebe o amigo gravado.
export default function FriendForm({ friend, onSaved }) {
  const toast = useToast()
  const [name, setName] = useState(friend?.name ?? '')
  const [phone, setPhone] = useState(friend?.phone ?? '')
  const [requestLink, setRequestLink] = useState(true)
  const [error, setError] = useState(null) // { field, text }
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    if (!name.trim()) {
      setError({ field: 'name', text: t('fr.err.name') })
      return
    }
    setSaving(true)
    setError(null)
    try {
      if (friend) {
        const updated = await updateFriend({ id: friend.id, name, phone })
        toast.success(t('fl.updated'))
        onSaved(updated)
      } else {
        const sendRequest = requestLink && phone.trim() !== ''
        const created = await createFriend({ name, phone, requestLink: sendRequest })
        toast.success(sendRequest ? t('fr.addedRequest') : t('fr.added'))
        onSaved(created)
      }
    } catch (err) {
      if (err.friendCreated) {
        // O amigo ficou criado; só o pedido de ligação falhou.
        toast.error(errorText(err))
        onSaved(null)
        return
      }
      setError({ field: 'form', text: errorText(err) || t('fl.saveFailed') })
      setSaving(false)
    }
  }

  const nameError = error?.field === 'name' ? error.text : ''

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <SheetTitle>{t(friend ? 'fl.editDetails' : 'fr.new')}</SheetTitle>
      <Field id="friend-name" label={t('fr.name')} error={nameError}>
        <input
          id="friend-name"
          type="text"
          placeholder={t('fr.namePlaceholder')}
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={Boolean(nameError)}
          aria-describedby={nameError ? 'friend-name-error' : undefined}
          className={inputClass}
        />
      </Field>
      <Field id="friend-phone" label={t('fr.phone')}>
        <input
          id="friend-phone"
          type="tel"
          inputMode="tel"
          placeholder={t('fr.phonePlaceholder')}
          autoComplete="off"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className={inputClass}
        />
      </Field>
      {!friend && phone.trim() !== '' && (
        <div>
          <label className="flex min-h-11 items-center gap-3 text-base text-label">
            <input
              type="checkbox"
              checked={requestLink}
              onChange={(e) => setRequestLink(e.target.checked)}
              className={checkboxClass}
              aria-describedby="friend-request-link-hint"
            />
            {t('fr.linkRequest')}
          </label>
          <p id="friend-request-link-hint" className="text-xs leading-snug text-label-2">
            {t('fr.linkHelp')}
          </p>
        </div>
      )}
      <FieldError id="friend-form" error={error?.field === 'form' ? error.text : ''} />
      <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>
        {t(saving ? 'common.saving' : friend ? 'common.save' : 'fr.save')}
      </button>
    </form>
  )
}
