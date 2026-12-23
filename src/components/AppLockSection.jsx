import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/toastContext'
import { useT } from '../i18n'
import { disableAppLock, enableAppLock, isAppLockEnabled, isAppLockSupported } from '../lib/appLock'
import Switch from './ui/Switch'

// Perfil → Segurança: ligar/desligar o bloqueio com Face ID / impressão digital.
// Fica só neste aparelho (cada telemóvel liga o seu).
export default function AppLockSection() {
  const t = useT()
  const toast = useToast()
  const { user } = useAuth()
  const [supported, setSupported] = useState(null)
  const [enabled, setEnabled] = useState(() => isAppLockEnabled(user.id))
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    isAppLockSupported().then((ok) => !cancelled && setSupported(ok))
    return () => {
      cancelled = true
    }
  }, [])

  async function toggle() {
    if (enabled) {
      disableAppLock(user.id)
      setEnabled(false)
      toast.success(t('lock.off'))
      return
    }
    setBusy(true)
    try {
      await enableAppLock(user)
      setEnabled(true)
      toast.success(t('lock.on'))
    } catch {
      toast.error(t('lock.enableFailed'))
    } finally {
      setBusy(false)
    }
  }

  if (supported === null) return null

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-base text-label">{t('lock.setting')}</p>
        <p className="text-xs leading-snug text-label-2">{supported ? t('lock.settingHelp') : t('lock.unsupported')}</p>
      </div>
      <Switch checked={enabled} onChange={toggle} disabled={!supported || busy} label={t('lock.setting')} />
    </div>
  )
}
