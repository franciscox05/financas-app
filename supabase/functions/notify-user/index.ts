// Chamada pelos triggers da base de dados (via pg_net) para avisar um utilizador: pedidos de amizade e
// movimentos partilhados. Recebe { user_id, title, body, url }.

import { admin, BadRequest, HOUR, sendPush, servePush, subscriptionsOf } from '../_shared/push.ts'
import { wantsNotification } from '../_shared/notifyPrefs.js'
import { friendMessage } from '../_shared/texts.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

servePush(async (req) => {
  const payload = await req.json().catch(() => {
    throw new BadRequest()
  })
  const { user_id, title, body, url } = payload ?? {}
  if (typeof user_id !== 'string' || !UUID.test(user_id) || typeof body !== 'string' || !body) throw new BadRequest()
  if (title !== undefined && title !== null && typeof title !== 'string') throw new BadRequest()
  // O url só pode ser um caminho dentro da app: começa por "/" e não por "//" nem "/\" (que os browsers
  // tratam como outro site).
  const safeUrl = typeof url === 'string' && /^\/(?![/\\])/.test(url) ? url : '/'

  // Definições > Notificações: quem desligou os avisos de amigos não recebe nada.
  const { data: profile } = await admin.from('profiles').select('locale, preferences').eq('id', user_id).maybeSingle()
  if (!wantsNotification(profile?.preferences, 'friends')) return { notified: 0, skipped: 'opted_out' }

  const message = { ...friendMessage({ title, body, locale: profile?.locale }), url: safeUrl }
  // Urgência alta: o iOS entrega logo em vez de agrupar avisos "normais" quando o ecrã está bloqueado.
  // Sem TTL, o serviço de push descarta ao fim de 0 s se o aparelho estiver sem rede.
  const { counts } = await sendPush(await subscriptionsOf([user_id]), () => message, { urgency: 'high', TTL: HOUR })
  return counts
})
