// Chamada no dia 1 de cada mês (pg_cron + pg_net): avisa que o resumo do mês anterior está pronto.

import { admin, HOUR, readAll, sendPush, servePush, subscriptionsOf } from '../_shared/push.ts'
import { wantsNotification } from '../_shared/notifyPrefs.js'
import { monthlyMessage } from '../_shared/texts.js'
import { lisbonNow } from '../send-daily-reminder/reminder.js'

type Profile = { id: string; locale: string | null; preferences: unknown }

// Se registou algum movimento ou transferência entre as duas datas ('YYYY-MM-DD', a segunda de fora).
async function hasRecords(userId: string, from: string, to: string) {
  for (const table of ['transactions', 'transfers']) {
    const { data, error } = await admin
      .from(table)
      .select('id')
      .eq('user_id', userId)
      .gte('occurred_on', from)
      .lt('occurred_on', to)
      .limit(1)
    if (error) throw new Error(error.message)
    if (data.length > 0) return true
  }
  return false
}

servePush(async () => {
  const thisMonth = lisbonNow().date.slice(0, 7)
  const [year, month] = thisMonth.split('-').map(Number)
  const lastMonth = month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, '0')}`

  const profiles = await readAll<Profile>(() => admin.from('profiles').select('id, locale, preferences'))
  // Definições > Notificações: quem desligou o resumo do mês fica de fora.
  const wanted = new Map(profiles.filter((p) => wantsNotification(p.preferences, 'monthly')).map((p) => [p.id, p]))
  const subscriptions = await subscriptionsOf([...wanted.keys()])

  const messages = new Map()
  for (const userId of new Set(subscriptions.map((s) => s.user_id))) {
    messages.set(
      userId,
      monthlyMessage({
        month: lastMonth,
        hasRecords: await hasRecords(userId, `${lastMonth}-01`, `${thisMonth}-01`),
        locale: wanted.get(userId)!.locale,
      }),
    )
  }
  return (await sendPush(subscriptions, (userId) => messages.get(userId), { TTL: 72 * HOUR })).counts
})
