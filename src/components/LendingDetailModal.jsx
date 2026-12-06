import { ChevronRight, HandCoins, Phone, X } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { t } from '../i18n'
import { getDebtStatesForTransactions, listFriendsWithBalance, listLedgerLinksForTransactions } from '../lib/friendsDb'
import DebtChips from './DebtChips'
import { formatPhoneDisplay } from '../lib/contactMessage'
import { describeBalance } from '../lib/ledgerMath'
import { lendingDetail } from '../lib/lendingDetail'
import { ptDate } from '../lib/format'
import { ErrorNotice, ListSkeleton } from './Feedback'
import FriendAvatar from './FriendAvatar'
import Modal from './Modal'
import Money from './Money'
import Segmented from './ui/Segmented'
import { focusRing } from './ui/styles'
import { errorText } from '../lib/errorText'

// Detalhe do bloco "Empréstimos e devoluções" do Balanço: para quem foi cada
// valor, quando, de que conta e quanto. Só leitura; tocar na pessoa abre a
// ficha dela em Amigos (onde se acerta, edita ou apaga).
export default function LendingDetailModal({ open, initialTab, monthLabel, txs, categories, onClose }) {
  const titleId = useId()
  const [tab, setTab] = useState(initialTab ?? 'out')
  const [links, setLinks] = useState(null)
  const [friends, setFriends] = useState(new Map())
  const [debts, setDebts] = useState(new Map())
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    setLinks(null)
    setError('')
    const ids = (txs ?? []).filter((tx) => !tx.synthetic).map((tx) => tx.id)
    Promise.all([
      listLedgerLinksForTransactions(ids),
      listFriendsWithBalance().catch(() => []),
      // Estado de cada dívida e a que dívidas cada pagamento corresponde (só informação).
      getDebtStatesForTransactions(ids).catch(() => new Map()),
    ])
      .then(([l, fs, ds]) => {
        if (cancelled) return
        setLinks(l)
        setDebts(ds)
        setFriends(new Map(fs.map((f) => [f.id, f])))
      })
      .catch((err) => {
        if (!cancelled) setError(errorText(err))
      })
    return () => {
      cancelled = true
    }
  }, [open, txs])

  const detail = useMemo(
    () => (links ? lendingDetail(txs, links, categories) : null),
    [links, txs, categories],
  )
  const groups = detail?.[tab] ?? []
  const total = groups.reduce((sum, g) => sum + g.total, 0)

  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId}>
      {open && (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <h2
              id={titleId}
              className="flex min-w-0 items-center gap-2 pt-1.5 text-[1.25rem] leading-tight font-bold tracking-tight text-label"
            >
              <HandCoins size={19} className="shrink-0 text-accent" aria-hidden="true" />
              {t('lend.title', { month: monthLabel })}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className={`pressable -mt-1.5 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full bg-fill text-label-2 ${focusRing}`}
            >
              <X size={20} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>

          <Segmented
            label={t('lend.tabs')}
            options={[
              { value: 'out', label: t('bal.lent') },
              { value: 'back', label: t('bal.paidBack') },
              ...((detail?.paid?.length ?? 0) > 0 || tab === 'paid' ? [{ value: 'paid', label: t('bal.paidToFriends') }] : []),
              ...((detail?.borrowed?.length ?? 0) > 0 || tab === 'borrowed' ? [{ value: 'borrowed', label: t('bal.borrowed') }] : []),
            ]}
            value={tab}
            onChange={setTab}
          />

          {error ? (
            <ErrorNotice message={error} />
          ) : !detail ? (
            <ListSkeleton rows={3} />
          ) : groups.length === 0 ? (
            <p className="py-6 text-center text-[0.9375rem] text-label-2">
              {t(tab === 'back' ? 'lend.emptyBack' : 'lend.emptyOut')}
            </p>
          ) : (
            <div className="space-y-3">
              {groups.map((g) => (
                <PersonGroup key={g.friendId ?? 'none'} group={g} friend={friends.get(g.friendId)} debts={debts} onClose={onClose} />
              ))}
              <div className="flex items-center justify-between px-1 pt-1 text-[1.0625rem] font-semibold text-label">
                <span>{t('bal.total')}</span>
                <span className="amount">
                  <Money value={total} />
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

function PersonGroup({ group, friend, debts, onClose }) {
  const name = friend?.name ?? (group.friendId ? t('lend.someone') : t('lend.noPerson'))
  const state = friend ? describeBalance(friend.balance) : null

  const header = (
    <div className="flex items-center gap-3 px-4 py-3">
      {group.friendId ? (
        <FriendAvatar name={name} avatarPath={friend?.avatarPath} size="md" />
      ) : (
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-fill text-label-2">
          <HandCoins size={20} aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[1.0625rem] font-semibold text-label">{name}</p>
        {friend?.phone && (
          <p className="flex items-center gap-1 truncate text-[0.8125rem] text-label-2">
            <Phone size={12} aria-hidden="true" /> {formatPhoneDisplay(friend.phone)}
          </p>
        )}
        {state && (
          <p className="text-[0.8125rem] text-label-2">
            {state.state === 'even' ? (
              t('lend.even')
            ) : (
              <>
                {t(state.state === 'owes_me' ? 'lend.owesYouNow' : 'lend.youOweNow')} <Money value={state.amount} />
              </>
            )}
          </p>
        )}
      </div>
      <span className="amount shrink-0 text-[1.0625rem] font-semibold text-label">
        <Money value={group.total} />
      </span>
      {group.friendId && friend && <ChevronRight size={18} className="shrink-0 text-label-3" aria-hidden="true" />}
    </div>
  )

  return (
    <section className="overflow-hidden rounded-group bg-fill/50">
      {group.friendId && friend ? (
        <Link
          to={`/dividas/${group.friendId}`}
          onClick={onClose}
          aria-label={t('lend.openFriend', { name })}
          className={`pressable block ${focusRing}`}
        >
          {header}
        </Link>
      ) : (
        header
      )}
      <ul className="grouped border-t-[0.5px] border-separator" style={{ '--row-inset': '1rem' }}>
        {group.items.map((item) => (
          <li key={item.key} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-[0.9375rem] text-label">{item.note || t('common.noNote')}</p>
              <p className="truncate text-[0.8125rem] text-label-2">
                {ptDate(item.occurredOn)}
                {item.occurredTime && ` ${item.occurredTime.slice(0, 5)}`}
                {item.accountName && ` · ${item.accountName}`}
              </p>
              <DebtChips debts={group.friendId ? debts.get(item.transactionId)?.filter((d) => d.friendId === group.friendId) : undefined} />
            </div>
            <span className="amount shrink-0 text-[0.9375rem] font-medium text-label">
              <Money value={item.amount} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
