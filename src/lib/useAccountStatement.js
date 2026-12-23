import { useCallback, useEffect, useState } from 'react'
import { accountStatement } from './accountBalance'
import { today } from './dates'
import { listAllAccountTransactions, listNetWorthSnapshots, listTransfers } from './db'
import { errorText } from './errorText.js'

// Extrato de uma conta (ver `accountStatement`): `lines` é null enquanto carrega pela primeira vez.
// Mudar `version` volta a pedir tudo, sem tirar as linhas do ecrã.
export function useAccountStatement(accountId, version) {
  const [state, setState] = useState({ lines: null, error: '' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    Promise.all([listAllAccountTransactions(accountId), listNetWorthSnapshots(), listTransfers()])
      .then(([txs, snaps, trs]) => {
        if (!cancelled) setState({ lines: accountStatement(accountId, txs, snaps, today(), trs), error: '' })
      })
      .catch((err) => !cancelled && setState((s) => ({ ...s, error: errorText(err) })))
    return () => {
      cancelled = true
    }
  }, [accountId, version, attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  return { ...state, retry }
}
