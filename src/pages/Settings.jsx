import { BookOpen, ChevronLeft, FileText, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppLockSection from '../components/AppLockSection'
import DataExportSection from '../components/DataExportSection'
import LanguageSection from '../components/LanguageSection'
import NotificationToggle from '../components/NotificationToggle'
import ReminderSection from '../components/ReminderSection'
import Group, { Row } from '../components/ui/Group'
import Switch from '../components/ui/Switch'
import { focusRing } from '../components/ui/styles'
import { useToast } from '../context/toastContext'
import { useT } from '../i18n'
import { applySettings, getSettings, subscribeSettings } from '../lib/appSettings'
import { savePreferences } from '../lib/profileDb'

// Definições da app: aspeto, idioma e moeda, como contam os empréstimos,
// notificações, segurança, dados e documentos legais. As definições que mudam
// contas ou aspeto vivem em `profiles.preferences` (ver lib/appSettings.js).
export default function Settings() {
  const t = useT()
  const toast = useToast()
  const [settings, setSettings] = useState(getSettings)

  useEffect(() => subscribeSettings(setSettings), [])

  // Sem escolha guardada, o interruptor mostra o tema que o sistema está a usar.
  const isDark =
    settings.theme === 'dark' ||
    (settings.theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches)

  // Aplica logo no ecrã e grava no perfil; se a gravação falhar, volta atrás.
  async function update(patch) {
    const previous = getSettings()
    applySettings(patch)
    try {
      await savePreferences(patch)
    } catch {
      applySettings(previous)
      toast.error(t('set.saveFailed'))
    }
  }

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <Link
          to="/perfil"
          className={`pressable -ml-2 inline-flex min-h-11 items-center gap-0.5 rounded-control pr-3 pl-1 text-[1.0625rem] text-accent ${focusRing}`}
        >
          <ChevronLeft size={24} strokeWidth={2.1} aria-hidden="true" /> {t('set.back')}
        </Link>
        <h1 className="px-1 text-[2rem] leading-tight font-bold tracking-tight text-label">{t('set.title')}</h1>
      </header>

      <Group list inset="3.25rem">
        <Row
          as={Link}
          to="/ajuda"
          chevron
          leading={<BookOpen size={20} className="shrink-0 text-accent" aria-hidden="true" />}
          title={t('set.help')}
          subtitle={t('set.helpHint')}
        />
      </Group>

      {/* Tema e idioma juntos: o tema é só um interruptor (ligado = escuro). */}
      <Group header={t('set.general')}>
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[1.0625rem] text-label">{t('set.darkMode')}</p>
            <Switch checked={isDark} label={t('set.darkMode')} onChange={(on) => update({ theme: on ? 'dark' : 'light' })} />
          </div>
          <div className="border-t-[0.5px] border-separator pt-3">
            <LanguageSection />
          </div>
        </div>
      </Group>

      <Group header={t('set.lending')} footer={t('set.lendingFooter')}>
        <fieldset className="space-y-2">
          <legend className="sr-only">{t('set.lending')}</legend>
          {[
            { value: false, title: t('set.lendingApart'), hint: t('set.lendingApartHint') },
            { value: true, title: t('set.lendingAll'), hint: t('set.lendingAllHint') },
          ].map((opt) => (
            <label
              key={String(opt.value)}
              className="flex min-h-14 cursor-pointer items-start gap-3 rounded-control border border-separator px-3 py-2.5 transition-colors duration-150 ease-out has-[:checked]:border-accent has-[:checked]:bg-accent/10 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-accent motion-reduce:transition-none"
            >
              <input
                type="radio"
                name="lending-mode"
                checked={settings.lendingInTotals === opt.value}
                onChange={() => update({ lendingInTotals: opt.value })}
                className="mt-1 size-4 accent-accent"
              />
              <span>
                <span className="block font-medium text-label">{opt.title}</span>
                <span className="block text-sm text-label-2">{opt.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </Group>

      <Group header={t('set.notifications')} footer={t('set.notifFooter')}>
        <div className="space-y-3">
          <NotificationToggle variant="row" />
          <div className="divide-y-[0.5px] divide-separator border-t-[0.5px] border-separator">
            {[
              { key: 'daily', title: t('set.notifDaily'), hint: t('set.notifDailyHint') },
              { key: 'monthly', title: t('set.notifMonthly'), hint: t('set.notifMonthlyHint') },
              { key: 'friends', title: t('set.notifFriends'), hint: t('set.notifFriendsHint') },
            ].map((n) => (
              <div key={n.key} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="text-[1.0625rem] text-label">{n.title}</p>
                  <p className="text-[0.8125rem] text-label-2">{n.hint}</p>
                </div>
                <Switch
                  checked={settings.notify[n.key]}
                  label={n.title}
                  onChange={(on) => update({ notify: { ...settings.notify, [n.key]: on } })}
                />
              </div>
            ))}
          </div>
          {settings.notify.daily && (
            <div className="border-t-[0.5px] border-separator pt-3">
              <ReminderSection />
            </div>
          )}
        </div>
      </Group>

      <Group header={t('lock.section')}>
        <AppLockSection />
      </Group>

      <Group header={t('data.title')}>
        <DataExportSection />
      </Group>

      <Group header={t('set.legal')} list inset="3.25rem">
        <Row
          as={Link}
          to="/termos"
          chevron
          leading={<FileText size={20} className="shrink-0 text-accent" aria-hidden="true" />}
          title={t('legal.terms')}
        />
        <Row
          as={Link}
          to="/privacidade"
          chevron
          leading={<ShieldCheck size={20} className="shrink-0 text-accent" aria-hidden="true" />}
          title={t('legal.privacy')}
        />
      </Group>
    </div>
  )
}
