import { useCallback, useEffect, useState } from 'react'
import { listAccounts, listAllTransactionsForBalance, listNetWorthSnapshots, listTransfers } from './db'
import { errorText } from './errorText'
import { netWorthView } from './netWorthView'
import { useSavedState } from './savedState'
import { useLiveRefresh } from './useLiveRefresh'

// Saldo de cada conta e evolução do património (ver netWorthView.js), com a última leitura guardada
// neste aparelho. `view` é null enquanto não há nada para mostrar.
export function useNetWorth() {
  const [view, setView] = useSavedState('networth')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const [accounts, transactions, snapshots, transfers] = await Promise.all([
        listAccounts(),
        listAllTransactionsForBalance(),
        listNetWorthSnapshots(),
        listTransfers(),
      ])
      setView(netWorthView({ accounts, transactions, snapshots, transfers }))
      setError('')
    } catch (err) {
      setError(errorText(err))
    }
  }, [setView])

  useEffect(() => {
    load()
  }, [load])
  useLiveRefresh(load)

  return { view, error, load }
}
