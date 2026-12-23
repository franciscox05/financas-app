import { t } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { useToast } from '../context/toastContext'
import { getMyMbwayPhone, saveMbwayPhone } from '../lib/friendsDb'
import { inputClass, primaryButton } from './ui/styles'
import { errorText } from '../lib/errorText'

// O número que aparece nos lembretes de WhatsApp/SMS para os amigos pagarem por MB WAY.
export default function MbwayPhoneSection() {
  const toast = useToast()
  const [value, setValue] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    getMyMbwayPhone()
      .then((phone) => {
        if (mounted.current) setValue(phone ?? '')
      })
      .catch((err) => {
        if (mounted.current) setError(errorText(err) || t('phone.loadFailed'))
      })
      .finally(() => {
        if (mounted.current) setLoaded(true)
      })
    return () => {
      mounted.current = false
    }
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await saveMbwayPhone(value)
      if (mounted.current) {
        toast.success(value.trim() === '' ? t('mbway.removed') : t('mbway.saved'))
      }
    } catch (err) {
      if (mounted.current) setError(errorText(err) || t('phone.saveFailed'))
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  return (
    <div className="border-t border-separator pt-4">
      <form onSubmit={handleSubmit} className="space-y-2">
        <label htmlFor="my-mbway" className="block text-xs font-medium text-label-2">
          {t('mbway.mine')}
        </label>
        <p className="text-xs text-label-2">{t('mbway.help')}</p>
        <div className="flex gap-2">
          <input
            id="my-mbway"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            placeholder={t('fr.phonePlaceholder')}
            value={value}
            disabled={!loaded || busy}
            onChange={(e) => setValue(e.target.value)}
            className={inputClass}
          />
          <button
            type="submit"
            disabled={busy || !loaded}
            className={primaryButton}
          >
            {busy ? t('common.saving') : t('common.save')}
          </button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-negative">
            {error}
          </p>
        )}
      </form>
    </div>
  )
}
