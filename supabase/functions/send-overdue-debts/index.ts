// Chamada todos os dias (pg_cron + pg_net): avisa quem tem amigos a dever-lhe com o prazo passado e o
// saldo ainda a favor. Avisa no dia a seguir ao prazo e depois uma vez por semana.

import { admin, HOUR, readAll, sendPush, servePush, subscriptionsOf } from '../_shared/push.ts'
import { wantsNotification } from '../_shared/notifyPrefs.js'
import { isOverdueReminderDay, overdueMessage } from '../_shared/texts.js'
import { lisbonNow } from '../send-daily-reminder/reminder.js'

type Debt = { id: string; user_id: string; friend_id: string; due_on: string; friends: { name: string } }

servePush(async () => {
  // `due_on` é a data local do utilizador (Lisboa); o servidor corre em UTC.
  const today = lisbonNow().date
  const overdue = await readAll<Debt>(() =>
    admin
      .from('ledger_entries')
      .select('id, user_id, friend_id, due_on, friends(name)')
      .eq('kind', 'paid_for_them')
      .in('status', ['confirmed', 'cancel_requested'])
      .lt('due_on', today),
  )
  const debts = overdue.filter((d) => isOverdueReminderDay(d.due_on, today))
  if (debts.length === 0) return { notified: 0 }

  // Só contam se o saldo com esse amigo continua a favor do utilizador.
  const { data: balances, error: balanceError } = await admin
    .from('friend_balances')
    .select('friend_id, balance')
    .in('friend_id', [...new Set(debts.map((d) => d.friend_id))])
  if (balanceError) throw new Error(balanceError.message)
  const owing = new Set(balances.filter((b) => Number(b.balance) > 0).map((b) => b.friend_id))

  const friendsOf = new Map<string, Map<string, string>>()
  for (const d of debts) {
    if (!owing.has(d.friend_id)) continue
    if (!friendsOf.has(d.user_id)) friendsOf.set(d.user_id, new Map())
    friendsOf.get(d.user_id)!.set(d.friend_id, d.friends.name)
  }
  if (friendsOf.size === 0) return { notified: 0 }

  const { data: profiles, error } = await admin
    .from('profiles')
    .select('id, locale, preferences')
    .in('id', [...friendsOf.keys()])
  if (error) throw new Error(error.message)
  // Definições > Notificações: quem desligou os avisos de amigos fica de fora.
  const wanted = new Map(profiles.filter((p) => wantsNotification(p.preferences, 'friends')).map((p) => [p.id, p]))

  const { counts } = await sendPush(
    await subscriptionsOf([...wanted.keys()]),
    (userId) =>
      overdueMessage({
        friends: [...friendsOf.get(userId)!].map(([id, name]) => ({ id, name })),
        locale: wanted.get(userId)!.locale,
      }),
    { TTL: 24 * HOUR },
  )
  return counts
})
