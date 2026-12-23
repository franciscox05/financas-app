import { Link } from 'react-router-dom'
import { t } from '../i18n'
import { signedCents } from '../lib/ledgerMath'
import Money from './Money'
import Group, { Row } from './ui/Group'

const KIND_TITLES = {
  repaid_to_me: 'ledger.repaidToMe',
  repaid_to_them: 'ledger.repaidToThem',
}

// "A confirmar" nos Amigos: movimentos que esperam uma resposta minha.
// `entries` vem de listPendingForMe; `friends` dá o nome de cada contacto.
export default function PendingEntriesStrip({ entries, friends }) {
  if (entries.length === 0) return null
  const names = new Map(friends.map((f) => [f.id, f.name]))

  return (
    <Group list header={t('strip.title', { n: entries.length })}>
      {entries.map((entry) => {
        const name = names.get(entry.friend_id) ?? t('strip.friend')
        const title = entry.note || (entry.is_loan ? t('sheet.borrowed') : KIND_TITLES[entry.kind] ? t(KIND_TITLES[entry.kind]) : t('kind.expense'))
        return (
          <Row
            key={entry.id}
            as={Link}
            to={`/dividas/${entry.friend_id}`}
            title={`${name} · ${title}`}
            subtitle={
              <span className="text-warning">{entry.status === 'cancel_requested' ? t('strip.wantsCancel') : t('strip.toConfirm')}</span>
            }
            value={<Money value={Math.abs(signedCents(entry.kind, entry.amount)) / 100} />}
            valueClassName="text-label font-semibold"
            chevron
          />
        )
      })}
    </Group>
  )
}
