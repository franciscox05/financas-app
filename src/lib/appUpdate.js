import { useSyncExternalStore } from 'react'
import { hasUnsavedInput } from './typing'

// Versões novas da app. O service worker (src/sw.js) instala-se e fica ativo sozinho, para uma app
// instalada nunca ficar presa numa versão antiga; falta só recarregar a página, e isso apagava o que
// se estava a escrever. Agora recarrega logo se a app acabou de abrir, ou ao sair dela sem nada por
// gravar; até lá mostra a linha "Versão nova disponível".
const CHECK_EVERY_MS = 60 * 60 * 1000
const JUST_OPENED_MS = 15 * 1000
const RETRY_KEY = 'stingy.reloadedForChunk'

let ready = false
const listeners = new Set()

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useUpdateReady() {
  return useSyncExternalStore(subscribe, () => ready)
}

export function applyUpdate() {
  window.location.reload()
}

export function startAppUpdates() {
  // Uma página por carregar já não existe no servidor (foi publicada outra versão): recarregar traz a
  // versão nova já nessa página. Só uma vez por minuto, para uma falha de rede não ficar em ciclo.
  window.addEventListener('vite:preloadError', (event) => {
    const last = Number(sessionStorage.getItem(RETRY_KEY) ?? 0)
    if (!navigator.onLine || Date.now() - last < 60 * 1000) return
    event.preventDefault()
    sessionStorage.setItem(RETRY_KEY, String(Date.now()))
    applyUpdate()
  })

  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const openedAt = Date.now()
  const hadVersion = Boolean(navigator.serviceWorker.controller) // senão é a primeira instalação
  let registration

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadVersion) return
    if (Date.now() - openedAt < JUST_OPENED_MS && !hasUnsavedInput()) applyUpdate()
    else {
      ready = true
      for (const listener of listeners) listener()
    }
  })

  const check = () => registration?.update().catch(() => {}) // sem rede: fica para a próxima
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check()
    else if (ready && !hasUnsavedInput()) applyUpdate()
  })
  setInterval(check, CHECK_EVERY_MS)

  navigator.serviceWorker
    .register('/sw.js')
    .then((r) => {
      registration = r
    })
    .catch(() => {}) // sem service worker a app funciona na mesma, só não abre sem rede
}
