import Money from './Money'
import { focusRing } from './ui/styles'

// Linha de um movimento, igual em todas as listas: nome, detalhes por baixo (`meta`, os vazios saltam)
// e valor já formatado, com `amountNote` por baixo (ex.: saldo da conta). Tocar abre o movimento.
// `children` são avisos por baixo dos detalhes.
export default function MovementButton({ title, meta = [], amount, amountNote, tone = 'text-label', part = false, onClick, expanded, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-control py-2.5 text-left transition-colors duration-150 ease-out hover:bg-fill active:bg-fill ${focusRing}`}
    >
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-sm text-label ${part ? '' : 'font-medium'}`}>{title}</span>
        <span className="block truncate text-xs text-label-2">{meta.filter(Boolean).join(' · ')}</span>
        {children}
      </span>
      <span className="amount shrink-0 text-right">
        <span className={`block text-sm font-semibold ${tone}`}>
          <Money>{amount}</Money>
        </span>
        {amountNote && (
          <span className="block text-xs text-label-2">
            <Money>{amountNote}</Money>
          </span>
        )}
      </span>
    </button>
  )
}
