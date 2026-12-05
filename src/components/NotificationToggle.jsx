import { Bell, BellOff } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useToast } from '../context/toastContext'
import { getExistingSubscription, isPushSupported, subscribeToPush, unsubscribeFromPush } from '../lib/push'
import { t } from '../i18n'
import Switch from './ui/Switch'
import { errorText } from '../lib/errorText'

const BLOCKED_MESSAGE =
  'notif.blockedHelp'

// Avisa os outros componentes (sino do topo, Definições) de que a subscrição mudou.
export const PUSH_CHANGED = 'stingy:push-changed'

// `variant="row"`: linha com interruptor para as Definições; sem ele, o sino do topo.
export default function NotificationToggle({ variant = 'icon' }) {
  const toast = useToast()
  const [supported, setSupported] = useState(false)
  const [subscribed, setSubscribed] = useState(false)
  const [blocked, setBlocked] = useState(false)
  // false | 'on' | 'off': o que está a fazer agora (para mostrar "A ativar…").
  const [busy, setBusy] = useState(false)

  // O estado vem sempre do browser (permissão + subscrição), não de memória:
  // assim, se a pessoa mudar a permissão nas Definições e voltar à app, o
  // botão acompanha sem precisar de recarregar.
  const refresh = useCallback(async () => {
    const ok = isPushSupported()
    setSupported(ok)
    if (!ok) return
    const denied = Notification.permission === 'denied'
    setBlocked(denied)
    try {
      const sub = await getExistingSubscription()
      setSubscribed(!!sub && !denied)
    } catch {
      setSubscribed(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', refresh)
    window.addEventListener(PUSH_CHANGED, refresh)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', refresh)
      window.removeEventListener(PUSH_CHANGED, refresh)
    }
  }, [refresh])

  async function handleToggle() {
    if (busy) return
    // Depois de "Não permitir" o browser nunca volta a perguntar; o pedido
    // falharia sempre em silêncio. Explica onde se desbloqueia.
    if (!subscribed && Notification.permission === 'denied') {
      setBlocked(true)
      toast.info(t(BLOCKED_MESSAGE))
      return
    }
    setBusy(subscribed ? 'off' : 'on')
    try {
      if (subscribed) {
        await unsubscribeFromPush()
        setSubscribed(false)
        toast.info(t('notif.off'))
      } else {
        await subscribeToPush()
        setSubscribed(true)
        toast.success(t('notif.on'))
      }
      window.dispatchEvent(new Event(PUSH_CHANGED))
    } catch (err) {
      if (Notification.permission === 'denied') {
        setBlocked(true)
        toast.info(t(BLOCKED_MESSAGE))
      } else {
        toast.error(errorText(err))
      }
    } finally {
      setBusy(false)
    }
  }

  if (!supported) {
    return variant === 'row' ? <p className="text-[0.9375rem] text-label-2">{t('set.notifUnsupported')}</p> : null
  }

  const title = blocked
    ? t('notif.blocked')
    : subscribed
      ? t('notif.disable')
      : t('notif.enable')

  if (variant === 'row') {
    return (
      <div className="flex min-h-11 items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[1.0625rem] text-label">{t('set.notifPush')}</p>
          {busy ? (
            <p className="text-[0.8125rem] text-label-2" aria-live="polite">
              {t(busy === 'on' ? 'notif.turningOn' : 'notif.turningOff')}
            </p>
          ) : (
            blocked && <p className="text-[0.8125rem] text-negative">{t('notif.blocked')}</p>
          )}
        </div>
        <Switch checked={busy ? busy === 'on' : subscribed} disabled={Boolean(busy)} onChange={handleToggle} label={t('set.notifPush')} />
      </div>
    )
  }

  return (
    <button
      onClick={handleToggle}
      disabled={Boolean(busy)}
      title={title}
      aria-label={title}
      aria-pressed={subscribed}
      className="pressable flex size-11 shrink-0 items-center justify-center rounded-full text-label-2 disabled:opacity-50"
    >
      {subscribed ? (
        <Bell size={21} strokeWidth={1.9} aria-hidden="true" className="text-accent" />
      ) : (
        <BellOff size={21} strokeWidth={1.9} aria-hidden="true" className={blocked ? 'text-negative' : ''} />
      )}
    </button>
  )
}
