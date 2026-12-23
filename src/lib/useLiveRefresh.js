import { useEffect, useEffectEvent } from 'react'
import { onPendingChanged } from './pendingEvents'

// Volta a ler os dados da página quando podem ter mudado fora dela: ação de um amigo, voltar à app,
// voltar a ter rede ou puxar para atualizar.
export function useLiveRefresh(refresh) {
  const run = useEffectEvent(refresh)
  useEffect(() => onPendingChanged(() => run()), [])
}
