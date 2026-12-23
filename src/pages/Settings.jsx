import { BookOpen, FileText, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppLockSection from '../components/AppLockSection'
import DataExportSection from '../components/DataExportSection'
import DeleteAccountSection from '../components/DeleteAccountSection'
import LanguageSection from '../components/LanguageSection'
import NotificationToggle from '../components/NotificationToggle'
import ReminderSection from '../components/ReminderSection'
import ChoiceList from '../components/ui/ChoiceList'
import Group, { Row } from '../components/ui/Group'
import PageHeader from '../components/ui/PageHeader'
import Switch from '../components/ui/Switch'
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
      <PageHeader title={t('set.title')} back="/perfil" />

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
            <p className="text-base text-label">{t('set.darkMode')}</p>
            <Switch checked={isDark} label={t('set.darkMode')} onChange={(on) => update({ theme: on ? 'dark' : 'light' })} />
          </div>
          <div className="border-t-[0.5px] border-separator pt-3">
            <LanguageSection />
          </div>
        </div>
      </Group>

      <Group header={t('set.lending')} footer={t('set.lendingFooter')}>
        <div className="-my-4">
          <ChoiceList
            bare
            name="lending-mode"
            legend={t('set.lending')}
            hideLegend
            value={settings.lendingInTotals}
            onChange={(value) => update({ lendingInTotals: value })}
            options={[
              { value: false, title: t('set.lendingApart'), hint: t('set.lendingApartHint') },
              { value: true, title: t('set.lendingAll'), hint: t('set.lendingAllHint') },
            ]}
          />
        </div>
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
                  <p className="text-base text-label">{n.title}</p>
                  <p className="text-xs text-label-2">{n.hint}</p>
                </div>
                <Switch
                  checked={settings.notify[n.key]}
                  label={n.title}
                  onChange={(on) => update({ notify: { ...settings.notify, [n.key]: on } })}
                />
              </div>
            ))}
          </div>
          {settings.notify.daily && <ReminderSection />}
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

      <DeleteAccountSection />
    </div>
  )
}
