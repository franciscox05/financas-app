import { Copy, HeartHandshake, MessageCircle, MessageSquare, Pencil, Trash2, Unlink, UserPlus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useToast } from '../context/toastContext'
import { t } from '../i18n'
import { ledgerSummaryText, normalizePhone, openDebtsText, reminderText, smsUrl, whatsappUrl } from '../lib/contactMessage'
import { getMyMbwayPhone } from '../lib/friendsDb'
import { hasOpenBalance } from '../lib/friendsLogic'
import FriendRequestPanel from './FriendRequestPanel'
import Group, { Row } from './ui/Group'
import SheetTitle from './ui/SheetTitle'

const icon = (Icon, tone = 'text-accent') => <Icon size={20} strokeWidth={1.9} aria-hidden="true" className={`shrink-0 ${tone}`} />
const outside = { as: 'a', target: '_blank', rel: 'noopener' }

// "Mais opções" da ficha do amigo: o que se usa menos, por extenso, para a ficha ficar só com as duas
// ações principais. Cada `on…` fecha a folha e trata do resto na página.
export default function FriendMoreSheet({ friend, balance, entries, onEdit, onForgive, onUnlink, onDelete, onChanged }) {
  const toast = useToast()
  const [mbwayPhone, setMbwayPhone] = useState(null)
  const owesMe = balance > 0
  const connected = friend.status === 'connected'
  const canDelete = friend.status === 'local' && !hasOpenBalance(balance)

  useEffect(() => {
    let cancelled = false
    getMyMbwayPhone()
      .then((phone) => !cancelled && setMbwayPhone(phone))
      .catch(() => {}) // sem o número, a mensagem sai sem ele
    return () => {
      cancelled = true
    }
  }, [])

  const phone = normalizePhone(friend.phone)
  // Só o que falta mesmo pagar: a dívida mais recente podia já estar paga.
  const reminder = useMemo(
    () => reminderText({ friendName: friend.name, amount: balance, note: openDebtsText(entries), mbwayPhone }),
    [friend.name, balance, entries, mbwayPhone],
  )
  const summary = useMemo(() => ledgerSummaryText({ friendName: friend.name, entries, balance }), [friend.name, entries, balance])

  async function copySummary() {
    try {
      await navigator.clipboard.writeText(summary)
      toast.success(t('rep.copied'))
    } catch {
      toast.error(t('rep.copyFailed'))
    }
  }

  return (
    <div className="space-y-6">
      <SheetTitle>{friend.name}</SheetTitle>

      {owesMe && (
        <Group list inset="3.25rem" header={t('more.remind')} className="[&_ul]:bg-fill">
          <Row {...outside} href={whatsappUrl(phone, reminder)} leading={icon(MessageCircle)} title={t('more.whatsapp')} />
          <Row as="a" href={smsUrl(phone, reminder)} leading={icon(MessageSquare)} title={t('more.sms')} />
        </Group>
      )}

      {entries.length > 0 && (
        <Group list inset="3.25rem" header={t('more.summary')} footer={t('more.summaryHint')} className="[&_ul]:bg-fill">
          <Row {...outside} href={whatsappUrl(phone, summary)} leading={icon(MessageCircle)} title={t('more.whatsapp')} />
          <Row as="button" onClick={copySummary} leading={icon(Copy)} title={t('more.copy')} />
        </Group>
      )}

      {!connected && (
        <section className="space-y-3">
          <FriendRequestPanel friend={friend} showAsk onChanged={onChanged} />
          <Group list inset="3.25rem" className="[&_ul]:bg-fill">
            <Row
              {...outside}
              href={whatsappUrl(phone, t('invite.text', { name: friend.name, url: window.location.origin }))}
              leading={icon(UserPlus)}
              title={t('invite.button')}
            />
          </Group>
        </section>
      )}

      <Group
        list
        inset="3.25rem"
        className="[&_ul]:bg-fill"
        footer={connected ? t('unlink.hint') : canDelete ? undefined : friend.status === 'invited' ? t('fl.cancelInviteFirst') : t('fl.onlyWhenEven')}
      >
        <Row as="button" onClick={onEdit} leading={icon(Pencil)} title={t('fl.editDetails')} />
        {hasOpenBalance(balance) && (
          <Row as="button" onClick={onForgive} leading={icon(HeartHandshake)} title={t(owesMe ? 'forgive.button' : 'forgive.buttonOwed')} />
        )}
        {connected && (
          <Row
            as="button"
            onClick={onUnlink}
            leading={icon(Unlink, 'text-negative')}
            title={<span className="text-negative">{t('unlink.button')}</span>}
          />
        )}
        {canDelete && (
          <Row
            as="button"
            onClick={onDelete}
            leading={icon(Trash2, 'text-negative')}
            title={<span className="text-negative">{t('fl.deleteFriend')}</span>}
          />
        )}
      </Group>
    </div>
  )
}
