import { Plus } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorNotice, PageSkeleton } from '../components/Feedback'
import FriendAvatar from '../components/FriendAvatar'
import FriendForm from '../components/FriendForm'
import IncomingRequests from '../components/IncomingRequests'
import Modal from '../components/Modal'
import Money from '../components/Money'
import PendingEntriesStrip from '../components/PendingEntriesStrip'
import Group, { Row } from '../components/ui/Group'
import IconButton from '../components/ui/IconButton'
import PageHeader from '../components/ui/PageHeader'
import { t } from '../i18n'
import { errorText } from '../lib/errorText'
import { listFriendsWithBalance } from '../lib/friendsDb'
import { describeBalance, positionsFromBalances } from '../lib/ledgerMath'
import { listPendingForMe } from '../lib/linkedDb'
import { friendStateLabel } from '../lib/linkedLogic'
import { useSavedState } from '../lib/savedState'
import { useLiveRefresh } from '../lib/useLiveRefresh'

const STATE_STYLES = {
  owes_me: { text: 'text-positive', labelKey: 'fr.owesYou' },
  i_owe: { text: 'text-negative', labelKey: 'fr.youOwe' },
  even: { text: 'text-label-2', labelKey: 'fr.even' },
}

export default function Friends() {
  const [data, setData] = useSavedState('friends') // { list, pending }; null = a carregar
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)

  // Amigos e movimentos por confirmar leem-se juntos. Os segundos são secundários: se falharem, os
  // amigos continuam visíveis. Só a leitura mais recente escreve no estado.
  const loadSeq = useRef(0)
  const load = useCallback(async () => {
    const seq = ++loadSeq.current
    try {
      const [list, pending] = await Promise.all([listFriendsWithBalance(), listPendingForMe().catch(() => [])])
      if (seq !== loadSeq.current) return
      setData({ list, pending })
      setError('')
    } catch (err) {
      if (seq === loadSeq.current) setError(errorText(err))
    }
  }, [setData])

  useEffect(() => {
    load()
  }, [load])
  useLiveRefresh(load)

  const addButton = (
    <IconButton label={t('fr.add')} tone="accent" onClick={() => setShowForm(true)}>
      <Plus size={26} strokeWidth={2.1} aria-hidden="true" />
    </IconButton>
  )

  if (!data) {
    return (
      <div className="space-y-8">
        <PageHeader title={t('nav.friends')} />
        {error ? <ErrorNotice message={error} onRetry={load} /> : <PageSkeleton />}
      </div>
    )
  }

  const { list, pending } = data // por ordem alfabética, pedido do Francisco
  // Duas posições, não um líquido: 50 € a receber de um amigo e 30 € a pagar a
  // outro não são "devem-te 20 €" — são dois valores que não se cancelam.
  const positions = positionsFromBalances(list.map((f) => f.balance))

  return (
    <div className="space-y-8">
      <PageHeader title={t('nav.friends')} trailing={addButton} />

      {error && <ErrorNotice message={error} onRetry={load} />}

      <IncomingRequests onChanged={load} />

      <PendingEntriesStrip entries={pending} friends={list} />

      {list.length > 0 && (
        <section aria-label={t('fr.summary')} className="grid grid-cols-2 gap-3">
          <Position label={t('fr.receivable')} value={positions.receivable} tone="text-positive" />
          <Position label={t('fr.payable')} value={positions.payable} tone="text-negative" />
        </section>
      )}

      {list.length === 0 ? (
        <EmptyState
          title={t('fr.empty')}
          description={t('fr.emptyBody')}
          actionLabel={t('fr.add')}
          onAction={() => setShowForm(true)}
        />
      ) : (
        // 4rem = margem (16) + avatar (36) + espaço (12): o separador começa
        // onde começa o nome, não por baixo da fotografia.
        <Group list inset="4rem">
          {list.map((friend) => {
            const { state, amount } = describeBalance(friend.balance)
            const style = STATE_STYLES[state]
            const link = friendStateLabel(friend, null)
            return (
              <Row
                key={friend.id}
                as={Link}
                to={`/dividas/${friend.id}`}
                leading={<FriendAvatar name={friend.name} avatarPath={friend.avatarPath} />}
                title={friend.name}
                subtitle={link !== 'Local' ? link : undefined}
                value={state === 'even' ? t('fr.even') : <Money value={amount} />}
                valueNote={state !== 'even' ? t(style.labelKey) : undefined}
                valueClassName={`${style.text} ${state === 'even' ? '' : 'font-semibold'}`}
                chevron
              />
            )
          })}
        </Group>
      )}

      <Modal open={showForm} onClose={() => setShowForm(false)} label={t('fr.new')}>
        <FriendForm
          onSaved={() => {
            setShowForm(false)
            load()
          }}
        />
      </Modal>
    </div>
  )
}

function Position({ label, value, tone }) {
  return (
    <div className="min-w-0 rounded-group bg-surface p-4">
      <p className="text-xs text-label-2">{label}</p>
      <p className={`amount display mt-1 truncate text-2xl leading-tight font-bold tracking-tight ${value > 0 ? tone : 'text-label-2'}`}>
        <Money value={value} />
      </p>
    </div>
  )
}
