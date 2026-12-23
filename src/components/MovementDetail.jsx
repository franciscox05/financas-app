import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToast } from '../context/toastContext'
import { t } from '../i18n'
import { getMovement, listAccounts, listCategories, listGroupTransactions } from '../lib/db'
import { errorText } from '../lib/errorText'
import { listAllEntries, listFriendNames } from '../lib/friendsDb'
import { debtsByTransaction, linkedByTransaction } from '../lib/ledgerViews'
import TransactionDetailModal from './TransactionDetailModal'

async function readDetail({ source, id }) {
  const [tx, entries, names, categories, accounts] = await Promise.all([
    getMovement(source, id),
    listAllEntries(),
    listFriendNames(),
    listCategories(),
    listAccounts(),
  ])
  if (!tx) throw new Error(t('mv.gone'))
  return {
    tx,
    categories,
    accounts,
    linkedEntry: linkedByTransaction(entries, names).get(id),
    debts: debtsByTransaction(entries, names).get(id),
    group: tx.group_id ? await listGroupTransactions([tx.group_id]) : undefined,
  }
}

// Abrir um movimento a partir de outra lista (calendário e categorias do Balanço, folha da conta).
// Devolve { open, detail }: `open(tx)` ao tocar na linha e `detail` para pôr na página. As linhas que
// não são um movimento da conta (perdões e compras pagas por um amigo) abrem a ficha do amigo.
export function useMovementDetail(onChanged) {
  const navigate = useNavigate()
  const [target, setTarget] = useState(null)

  const open = useCallback(
    (tx) => {
      if (tx.is_forgiveness || tx.is_owed_expense) navigate(`/dividas/${tx.friend_id}`)
      else setTarget({ source: tx.source ?? 'transaction', id: tx.id })
    },
    [navigate],
  )
  const close = useCallback(() => setTarget(null), [])

  return { open, detail: target && <Detail key={target.id} target={target} onClose={close} onChanged={onChanged} /> }
}

function Detail({ target, onClose, onChanged }) {
  const toast = useToast()
  const [data, setData] = useState(null)

  useEffect(() => {
    let cancelled = false
    readDetail(target)
      .then((next) => !cancelled && setData(next))
      .catch((err) => {
        if (cancelled) return
        onClose()
        toast.error(errorText(err))
      })
    return () => {
      cancelled = true
    }
  }, [target, onClose, toast])

  return <TransactionDetailModal tx={null} {...data} loading={!data} onClose={onClose} onChanged={onChanged} />
}
