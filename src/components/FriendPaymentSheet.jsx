import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { errorText } from '../lib/errorText'
import { listEntries, listFriendsWithBalance } from '../lib/friendsDb'
import { eur } from '../lib/format'
import { balanceOf } from '../lib/ledgerMath'
import { ErrorNotice, ListSkeleton } from './Feedback'
import RepaymentSheet from './RepaymentSheet'
import { inputClass, labelClass } from './ui/styles'

// Registar um pagamento a partir do Registo: escolhes a pessoa, vês as dívidas que
// há entre vocês e a folha de pagamento (a mesma da ficha do amigo) deixa escolher
// que dívida paga, pagar a menos ou ficar com a diferença.
// `direction`: 'in' = um amigo pagou-te (te devia); 'out' = pagaste a um amigo (lhe devias).
export default function FriendPaymentSheet({ direction, onDone, onCancel }) {
  const [friends, setFriends] = useState(null)
  const [error, setError] = useState('')
  const [friendId, setFriendId] = useState('')
  const [entries, setEntries] = useState(null)

  useEffect(() => {
    let cancelled = false
    listFriendsWithBalance()
      .then((list) => {
        if (cancelled) return
        // Só quem tem dívida no sentido certo (a quem ainda se pode pagar/receber).
        setFriends(list.filter((f) => (direction === 'in' ? f.balance > 0 : f.balance < 0)))
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err))
      })
    return () => {
      cancelled = true
    }
  }, [direction])

  useEffect(() => {
    if (!friendId) {
      setEntries(null)
      return undefined
    }
    let cancelled = false
    setEntries(null)
    listEntries(friendId)
      .then((list) => {
        if (!cancelled) setEntries(list)
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err))
      })
    return () => {
      cancelled = true
    }
  }, [friendId])

  const friend = friends?.find((f) => f.id === friendId)

  return (
    <div className="space-y-4">
      <h3 className="pr-10 text-[1.375rem] leading-tight font-bold tracking-tight text-label">
        {t(direction === 'in' ? 'fps.titleIn' : 'fps.titleOut')}
      </h3>
      {error && <ErrorNotice message={error} />}
      {!friends && !error ? (
        <ListSkeleton rows={2} />
      ) : friends && friends.length === 0 ? (
        <p className="py-4 text-[0.9375rem] text-label-2">{t(direction === 'in' ? 'fps.emptyIn' : 'fps.emptyOut')}</p>
      ) : (
        friends && (
          <div>
            <label htmlFor="fps-friend" className={labelClass}>
              {t(direction === 'in' ? 'fps.whoIn' : 'fps.whoOut')}
            </label>
            <select id="fps-friend" value={friendId} onChange={(e) => setFriendId(e.target.value)} className={inputClass}>
              <option value="">{t('fps.pick')}</option>
              {friends.map((f) => (
                <option key={f.id} value={f.id}>
                  {`${f.name} · ${eur(Math.abs(f.balance))}`}
                </option>
              ))}
            </select>
          </div>
        )
      )}
      {friend && entries && (
        <RepaymentSheet
          key={friend.id}
          friend={friend}
          balance={balanceOf(entries)}
          entries={entries}
          onStale={() => listEntries(friend.id).then(setEntries).catch(() => {})}
          onDone={onDone}
          onCancel={onCancel}
        />
      )}
      {friend && !entries && !error && <ListSkeleton rows={2} />}
      {(!friend || !entries) && (
        <button
          type="button"
          onClick={onCancel}
          className="min-h-11 w-full rounded-control border border-separator px-3 font-medium text-label"
        >
          {t('common.cancel')}
        </button>
      )}
    </div>
  )
}
