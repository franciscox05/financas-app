import { Check, Link2 } from 'lucide-react'
import { useMoneyText } from '../context/privacyContext'
import { t } from '../i18n'

// Quem te deve (ou a quem deves) por causa deste registo, e se já foi pago.
// Uma linha por pessoa: "Avó deve-te 6,20 €" a âmbar, "Avó já pagou" a verde.
// `debts` vem de debtsByTransaction (lib/ledgerViews.js).
export default function DebtChips({ debts, className = '' }) {
  const money = useMoneyText()
  if (!debts || debts.length === 0) return null

  function describe(d) {
    const name = d.friendName
    if (d.covers) {
      // Pagamento: "Avó pagou: Pia do cão (6,20 €), Resto (0,70 €)".
      const what = d.covers.map((c) => `${c.note || t('debt.aDebt')} (${money(c.amount)})`).join(', ')
      return t(d.kind === 'repaid_to_me' ? 'debt.paysIn' : 'debt.paysOut', { name, what })
    }
    const mine = d.kind === 'paid_for_them'
    if (d.settled && d.forgiven >= d.amount) return t('debt.forgiven', { name })
    if (d.settled) return t(mine ? 'debt.paid' : 'debt.youPaid', { name })
    if (mine && d.left < d.amount) return t('debt.owesPartial', { name, value: money(d.left), paid: money(d.amount - d.left) })
    return t(mine ? 'debt.owes' : 'debt.youOwe', { name, value: money(d.left) })
  }

  return (
    <span className={`block space-y-0.5 ${className}`}>
      {debts.map((d) => {
        const done = Boolean(d.covers) || d.settled
        const Icon = done ? Check : Link2
        return (
          <span
            key={`${d.entryId}-${d.kind}`}
            className={`flex items-center gap-1 text-xs font-medium ${done ? 'text-positive' : 'text-warning'}`}
          >
            <Icon size={12} aria-hidden="true" className="shrink-0" />
            <span className="truncate">{describe(d)}</span>
          </span>
        )
      })}
    </span>
  )
}
