import { useEffect, useState } from 'react'
import { useToast } from '../context/toastContext'
import { useT } from '../i18n'
import { getReminder, saveReminder } from '../lib/profileDb'
import { getExistingSubscription, isPushSupported } from '../lib/push'
import { inputClass, labelClass } from './ui/styles'
import { PUSH_CHANGED } from './NotificationToggle'

// A linha por cima só existe quando há alguma coisa para mostrar.
const boxClass = 'border-t-[0.5px] border-separator pt-3'

const HOURS = Array.from({ length: 24 }, (_, h) => h)
const label = (h) => `${String(h).padStart(2, '0')}:00`

// Perfil → Lembrete diário. Uma hora fixa ou "Automático" (hora de Lisboa; o
// servidor resolve o horário de verão). Só aparece com as notificações ativas.
export default function ReminderSection() {
  const t = useT()
  const toast = useToast()
  const [supported] = useState(isPushSupported)
  const [subscribed, setSubscribed] = useState(false)
  const [reminder, setReminder] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!supported) return
    let cancelled = false
    function load() {
      Promise.all([getExistingSubscription().catch(() => null), getReminder().catch(() => null)]).then(
        ([sub, saved]) => {
          if (cancelled) return
          setSubscribed(!!sub && Notification.permission !== 'denied')
          setReminder(saved)
        },
      )
    }
    load()
    // Ligar/desligar as notificações nas Definições atualiza logo esta secção.
    window.addEventListener(PUSH_CHANGED, load)
    return () => {
      cancelled = true
      window.removeEventListener(PUSH_CHANGED, load)
    }
  }, [supported])

  // Sem suporte push ou coluna ainda inexistente (migração por aplicar): nada a mostrar.
  if (!supported || reminder === null) return null

  if (!subscribed) {
    return <p className={`${boxClass} text-sm text-label-2`}>{t('reminder.needsNotif')}</p>
  }

  async function onChange(e) {
    const value = e.target.value
    const patch =
      value === 'auto'
        ? { reminder_auto: true }
        : { reminder_hour: Number(value), ...(reminder.auto !== null && { reminder_auto: false }) }
    const previous = reminder
    setReminder(
      value === 'auto'
        ? { ...reminder, auto: true }
        : { hour: Number(value), auto: reminder.auto === null ? null : false },
    )
    setBusy(true)
    try {
      setReminder(await saveReminder(patch))
      toast.success(t('reminder.saved'))
    } catch {
      setReminder(previous)
      toast.error(t('reminder.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={boxClass}>
      <label htmlFor="profile-reminder-hour" className={labelClass}>
        {t('reminder.label')}
      </label>
      <select
        id="profile-reminder-hour"
        value={reminder.auto ? 'auto' : reminder.hour}
        disabled={busy}
        onChange={onChange}
        className={inputClass}
      >
        {reminder.auto !== null && <option value="auto">{t('reminder.auto')}</option>}
        {HOURS.map((h) => (
          <option key={h} value={h}>
            {label(h)}
          </option>
        ))}
      </select>
      <p className="mt-1 text-xs text-label-2">
        {reminder.auto ? t('reminder.autoHelp', { hour: label(reminder.hour) }) : t('reminder.help')}
      </p>
    </div>
  )
}
