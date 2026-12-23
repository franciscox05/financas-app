import { RefreshCw, WifiOff } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { useT } from '../i18n'
import { applyUpdate, useUpdateReady } from '../lib/appUpdate'
import { focusRing } from './ui/styles'

function subscribe(callback) {
  window.addEventListener('online', callback)
  window.addEventListener('offline', callback)
  return () => {
    window.removeEventListener('online', callback)
    window.removeEventListener('offline', callback)
  }
}

const getOnline = () => navigator.onLine

// Uma linha por baixo do cabeçalho: sem rede (vê-se a última leitura guardada, não dá para gravar) ou
// versão nova à espera de recarregar (ver lib/appUpdate.js).
export default function ConnectionBanner() {
  const t = useT()
  const online = useSyncExternalStore(subscribe, getOnline)
  const updateReady = useUpdateReady()

  if (!online) {
    return (
      <p role="status" className="mx-auto flex max-w-md items-center gap-2 px-4 pt-2 text-xs text-warning">
        <WifiOff size={15} strokeWidth={2.2} aria-hidden="true" className="shrink-0" />
        {t('net.offline')}
      </p>
    )
  }
  if (!updateReady) return null
  return (
    <p role="status" className="mx-auto flex max-w-md items-center gap-2 px-4 pt-1 text-xs text-label-2">
      <RefreshCw size={15} strokeWidth={2.2} aria-hidden="true" className="shrink-0" />
      {t('update.ready')}
      <button type="button" onClick={applyUpdate} className={`min-h-11 rounded-control px-1 font-semibold text-accent ${focusRing}`}>
        {t('update.apply')}
      </button>
    </p>
  )
}
