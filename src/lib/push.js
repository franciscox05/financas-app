import { t } from '../i18n/index.js'
import { deletePushSubscription, upsertPushSubscription } from './db'

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = atob(base64)
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)))
}

// No iPhone, falar com o serviço de notificações da Apple pode demorar ou
// ficar pendurado (rede fraca, app acabada de abrir). Sem limite, o
// interruptor ficava a rodar para sempre e não deixava voltar a tentar.
function withTimeout(promise, ms, message) {
  let timer
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms)
    }),
  ]).finally(() => clearTimeout(timer))
}

function swReady() {
  return withTimeout(navigator.serviceWorker.ready, 10000, t('push.timeout'))
}

export function isPushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

export async function getExistingSubscription() {
  if (!isPushSupported()) return null
  const registration = await swReady()
  return registration.pushManager.getSubscription()
}

export async function subscribeToPush() {
  const vapidKey = import.meta.env.VITE_VAPID_PUBLIC_KEY
  if (!vapidKey) throw new Error(t('push.noKey'))

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new Error(t('push.denied'))
  }

  const registration = await swReady()
  // Se o aparelho ainda tem uma subscrição válida, reaproveita-a (é só voltar
  // a guardá-la no servidor): é instantâneo, em vez de pedir uma nova à Apple.
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await withTimeout(
      registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
      }),
      30000,
      t('push.timeout'),
    ))

  const json = subscription.toJSON()
  await upsertPushSubscription({
    endpoint: json.endpoint,
    p256dh: json.keys.p256dh,
    auth: json.keys.auth,
  })

  return subscription
}

export async function unsubscribeFromPush() {
  const subscription = await getExistingSubscription()
  if (!subscription) return
  // Basta uma das duas. Fora do servidor, ninguém envia para aqui. Desligada no
  // aparelho, o primeiro envio falha e o servidor limpa-a.
  const [server, device] = await Promise.allSettled([
    deletePushSubscription(subscription.endpoint),
    withTimeout(subscription.unsubscribe(), 10000, t('push.timeout')),
  ])
  if (server.status === 'rejected' && !device.value) throw server.reason
}
