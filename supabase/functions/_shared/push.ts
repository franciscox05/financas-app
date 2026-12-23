// Parte comum às funções de notificações: quem pode chamar, leitura de todas as linhas e envio.
//
// Protegidas por um segredo partilhado (CRON_SECRET) em vez do JWT do Supabase, porque quem chama é o
// próprio Postgres (pg_net), não um utilizador autenticado.

import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3'

const PAGE = 1000
export const HOUR = 3600 // segundos, para o TTL: quanto tempo o aviso espera por um aparelho sem rede

export const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

export type Subscription = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string }
export type Message = { title: string; body: string; url?: string }

export class BadRequest extends Error {}

export function servePush(handler: (req: Request) => Promise<unknown>) {
  webpush.setVapidDetails(
    Deno.env.get('VAPID_SUBJECT')!,
    Deno.env.get('VAPID_PUBLIC_KEY')!,
    Deno.env.get('VAPID_PRIVATE_KEY')!,
  )
  Deno.serve(async (req) => {
    if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) {
      return new Response('Unauthorized', { status: 401 })
    }
    try {
      return Response.json(await handler(req))
    } catch (err) {
      if (err instanceof BadRequest) return new Response('Bad request', { status: 400 })
      console.error(err)
      return Response.json({ error: (err as Error).message }, { status: 500 })
    }
  })
}

// O servidor devolve no máximo 1000 linhas de cada vez: lê página a página até ao fim.
// deno-lint-ignore no-explicit-any
export async function readAll<T>(query: () => any): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await query().order('id').range(rows.length, rows.length + PAGE - 1)
    if (error) throw new Error(error.message)
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

export function subscriptionsOf(userIds: string[]) {
  return readAll<Subscription>(() =>
    admin.from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth').in('user_id', userIds),
  )
}

// Envia a cada aparelho a mensagem do seu dono. As subscrições mortas (410 Gone / 404) são apagadas
// para não voltar a tentar.
export async function sendPush(subscriptions: Subscription[], messageFor: (userId: string) => Message, options = {}) {
  const results = await Promise.allSettled(
    subscriptions.map((sub) =>
      webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(messageFor(sub.user_id)),
        options,
      ),
    ),
  )
  const sentTo = new Set<string>()
  const expired: string[] = []
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') sentTo.add(subscriptions[i].user_id)
    else if ([404, 410].includes(result.reason?.statusCode)) expired.push(subscriptions[i].id)
    else console.error('push falhou:', result.reason?.statusCode ?? '', result.reason?.message)
  })
  if (expired.length > 0) await admin.from('push_subscriptions').delete().in('id', expired)
  return {
    sentTo,
    counts: {
      notified: results.filter((r) => r.status === 'fulfilled').length,
      failed: results.filter((r) => r.status === 'rejected').length,
      expiredRemoved: expired.length,
    },
  }
}
