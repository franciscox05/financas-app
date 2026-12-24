import { t } from '../i18n'
import { ReceiptText, Trash2 } from 'lucide-react'
import Money from './Money'
import PendingEntryActions from './PendingEntryActions'
import ReleaseButton from './ReleaseButton'
import { ReceiptButton } from './receipt/ReceiptSheet'
import { entryCounts, entryLabel } from '../lib/ledgerMath'
import { canRequestCancel, entryStatusText, noteForMe } from '../lib/linkedLogic'
import { entryReceipt } from '../lib/receipt'
import { useMoneyText } from '../context/privacyContext'
import { shortDate } from '../lib/format'
import { focusRing } from './ui/styles'

const trashClass = `pressable flex size-11 items-center justify-center rounded-full text-label-3 ${focusRing}`

const KIND_TITLES = {
  repaid_to_me: 'ledger.repaidToMe',
  repaid_to_them: 'ledger.repaidToThem',
}

// Para onde vai o teu dinheiro em cada tipo de movimento (+1 entra, -1 sai).
const FLOW = {
  paid_for_them: -1,
  repaid_to_them: -1,
  repaid_to_me: 1,
  paid_for_me: 0,
}

const TONE_CLASS = {
  waiting: 'text-label-2',
  action: 'font-medium text-warning',
  danger: 'text-negative',
  muted: 'text-label-2',
}

// Uma linha do conta-corrente: título (nota ou tipo), data + tipo, valor com
// sinal (verde = ele deve-me mais; vermelho = eu devo-lhe mais) e apagar.
// Movimentos partilhados (mirror_id) não se apagam: já confirmados, o mesmo ícone pede a
// anulação ao amigo; antes disso têm ações próprias (PendingEntryActions), quando `friend` e
// `viewerId` são dados. Arquivados não têm nada a fazer.
export default function LedgerEntryRow({ entry, friend, viewerId, state, categories, onSetCategory, onDelete, onChanged, onResend }) {
  const money = useMoneyText()
  // Sinal e cor pelo que se passa com o TEU dinheiro, como no extrato do banco:
  // o que te entra é verde (+), o que sai de ti é vermelho (−). O saldo no topo
  // da ficha é que diz quem deve a quem. "Ele pagou por mim" não mexe no teu
  // dinheiro, por isso fica neutro, sem sinal.
  // Perdão e compensação não mexem em dinheiro nenhum: neutros, sem sinal.
  // Dinheiro emprestado por um amigo entra numa conta tua (verde, +), ao contrário de uma compra
  // que ele pagou por ti.
  const flow = entry.is_forgiveness || entry.settlement === 'offset' ? 0 : entry.is_loan ? 1 : (FLOW[entry.kind] ?? 0)
  const title =
    noteForMe(entry, viewerId, friend?.name) ||
    (entry.is_loan ? t('sheet.borrowed') : KIND_TITLES[entry.kind] ? t(KIND_TITLES[entry.kind]) : t('kind.expense'))
  const value = money(Math.abs(Number(entry.amount)))
  const formatted = flow > 0 ? `+${value}` : flow < 0 ? `−${value}` : value
  const status = friend && viewerId ? entryStatusText(entry, viewerId, friend.name) : { text: '', tone: 'none' }
  const dimmed = !entryCounts(entry)
  const canDelete = Boolean(onDelete) && !entry.mirror_id && entry.status !== 'archived'
  const linked = friend?.status === 'connected' && Boolean(viewerId)
  // O saldo anterior não se anula.
  const canAnnul = linked && canRequestCancel(entry) && !entry.is_opening
  const amountColor = dimmed
    ? 'text-label-2'
    : flow > 0
      ? 'text-positive'
      : flow < 0
        ? 'text-negative'
        : 'text-label'
  const hasReceipt = Boolean(friend && viewerId) && !dimmed
  const info = (
    <>
      <span className={`block truncate font-medium ${dimmed ? 'text-label-2' : 'text-label'}`}>{title}</span>
      <span className="flex items-center gap-1.5 text-xs text-label-2">
        <span className="truncate">
          {shortDate(entry.occurred_on)} · {entryLabel(entry)}
        </span>
        {hasReceipt && <ReceiptText size={14} aria-hidden="true" className="shrink-0 text-accent" />}
      </span>
      {status.text && <span className={`block text-xs ${TONE_CLASS[status.tone] ?? ''}`}>{status.text}</span>}
      {state && !dimmed && (
        <span className={`block text-xs font-medium ${state.settled ? 'text-positive' : 'text-warning'}`}>
          {state.settled
            ? state.forgiven >= state.total ? t('ledger.statusForgiven') : state.paidOn ? t('ledger.statusPaidOn', { date: shortDate(state.paidOn) }) : t('ledger.statusPaid')
            : state.paid > 0
              ? t('ledger.statusPartial', { value: money(state.left), paid: money(state.paid) })
              : t('ledger.statusOpen', { value: money(state.left) })}
        </span>
      )}
    </>
  )

  return (
    <li id={`entry-${entry.id}`} className="scroll-mt-20 space-y-2 py-2 pr-2 pl-4">
      <div className="flex min-h-14 items-center justify-between gap-3">
        {hasReceipt ? (
          <ReceiptButton
            make={() => entryReceipt({ entry, friend, viewerId, money })}
            className={`pressable min-h-14 min-w-0 flex-1 rounded-control text-left ${focusRing}`}
          >
            {info}
            <span className="sr-only">{t('tal.see')}</span>
          </ReceiptButton>
        ) : (
          <div className="min-w-0">{info}</div>
        )}
        <div className="flex shrink-0 items-center gap-1">
          <span className={`amount text-base font-semibold ${amountColor} ${canDelete || canAnnul ? '' : 'pr-2'}`}>
            <Money>{formatted}</Money>
          </span>
          {canDelete && (
            <button type="button" onClick={() => onDelete(entry)} aria-label={t('ledger.deleteEntry', { title })} className={trashClass}>
              <Trash2 size={17} aria-hidden="true" />
            </button>
          )}
          {canAnnul && (
            <ReleaseButton
              action="request"
              entry={entry}
              friend={friend}
              onChanged={onChanged}
              label={t('ledger.annulEntry', { title })}
              className={trashClass}
            >
              <Trash2 size={17} aria-hidden="true" />
            </ReleaseButton>
          )}
        </div>
      </div>
      {entry.kind === 'paid_for_me' && !entry.is_loan && !dimmed && categories && onSetCategory && (
        <label data-autosave className="flex items-center gap-2 text-xs text-label-2">
          <span className="shrink-0">{t('owed.categoryLabel')}</span>
          <select
            value={entry.category_id ?? ''}
            onChange={(e) => onSetCategory(entry, e.target.value || null)}
            aria-label={t('owed.categoryLabel')}
            className={`min-h-9 min-w-0 flex-1 rounded-control border-0 bg-fill px-2 text-xs focus:ring-2 focus:ring-accent ${entry.category_id ? 'text-label' : 'text-warning'}`}
          >
            <option value="">{t('owed.noCategoryRow')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {linked && (
        <PendingEntryActions
          entry={entry}
          friend={friend}
          viewerId={viewerId}
          onChanged={onChanged}
          onResend={onResend}
        />
      )}
    </li>
  )
}
