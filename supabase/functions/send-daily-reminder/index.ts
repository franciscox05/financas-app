// Chamada de hora a hora (pg_cron + pg_net): lembra quem escolheu esta hora (profiles.reminder_hour,
// hora de Lisboa) e ainda não registou nada hoje.

import { admin, HOUR, readAll, sendPush, servePush, subscriptionsOf } from '../_shared/push.ts'
import { wantsNotification } from '../_shared/notifyPrefs.js'
import { isDue, lisbonNow, reminderBody, REMINDER_TITLE } from './reminder.js'

servePush(async () => {
  // `occurred_on` é sempre a data LOCAL do utilizador (Europe/Lisbon).
  const now = lisbonNow()
  const { data: profiles, error } = await admin
    .from('profiles')
    .select('id, locale, reminder_hour, reminder_last_sent_on, preferences')
    .eq('reminder_hour', now.hour)
  if (error) throw new Error(error.message)

  // Definições > Notificações: quem desligou o lembrete diário fica de fora.
  const due = new Map(
    profiles.filter((p) => isDue(p, now) && wantsNotification(p.preferences, 'daily')).map((p) => [p.id, p]),
  )
  // Uma transferência também é um registo.
  for (const table of ['transactions', 'transfers']) {
    if (due.size === 0) return { hour: now.hour, notified: 0 }
    const logged = await readAll<{ user_id: string }>(() =>
      admin.from(table).select('id, user_id').eq('occurred_on', now.date).in('user_id', [...due.keys()]),
    )
    for (const row of logged) due.delete(row.user_id)
  }
  if (due.size === 0) return { hour: now.hour, notified: 0 }

  const { sentTo, counts } = await sendPush(
    await subscriptionsOf([...due.keys()]),
    (userId) => ({ title: REMINDER_TITLE, body: reminderBody(due.get(userId)!.locale) }),
    { TTL: 3 * HOUR }, // chegar no dia seguinte já não serve
  )
  // Marca quem recebeu, para não repetir hoje (hora repetida em outubro, reexecuções).
  if (sentTo.size > 0) {
    await admin.from('profiles').update({ reminder_last_sent_on: now.date }).in('id', [...sentTo])
  }
  return { hour: now.hour, ...counts }
})
