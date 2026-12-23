import { Check, Link2 } from 'lucide-react'
import { t } from '../i18n'
import { eur } from '../lib/format'

// Quem te deve (ou a quem deves) por causa deste registo, e se já foi pago.
// Uma linha por pessoa: "Avó deve-te 6,20 €" a âmbar, "Avó já pagou" a verde.
// `debts` vem de getDebtStatesForTransactions (friendsDb).
export default function DebtChips({ debts, className = '' }) {
  if (!debts || debts.length === 0) return null
  return (
    <div className={`space-y-0.5 ${className}`}>
      {debts.map((d) => {
        if (d.covers) {
          // Pagamento: "Avó pagou: Pia do cão (6,20 €), Resto (0,70 €)".
          const what = d.covers.map((c) => `${c.note || t('debt.aDebt')} (${eur(c.amount)})`).join(', ')
          return (
            <p key={`${d.friendId}-${d.kind}-pay`} className="flex items-center gap-1 text-xs font-medium text-positive">
              <Check size={11} aria-hidden="true" className="shrink-0" />
              <span className="truncate">{t(d.kind === 'repaid_to_me' ? 'debt.paysIn' : 'debt.paysOut', { name: d.friendName, what })}</span>
            </p>
          )
        }
        const mine = d.kind === 'paid_for_them'
        const name = d.friendName
        let text
        if (d.settled && d.forgiven >= d.amount) text = t('debt.forgiven', { name })
        else if (d.settled) text = mine ? t('debt.paid', { name }) : t('debt.youPaid', { name })
        else if (mine && d.left < d.amount) text = t('debt.owesPartial', { name, value: eur(d.left), paid: eur(d.amount - d.left) })
        else text = mine ? t('debt.owes', { name, value: eur(d.left) }) : t('debt.youOwe', { name, value: eur(d.left) })
        const tone = d.settled ? 'text-positive' : 'text-warning'
        const Icon = d.settled ? Check : Link2
        return (
          <p key={`${d.friendId}-${d.kind}`} className={`flex items-center gap-1 text-xs font-medium ${tone}`}>
            <Icon size={11} aria-hidden="true" className="shrink-0" />
            <span className="truncate">{text}</span>
          </p>
        )
      })}
    </div>
  )
}
