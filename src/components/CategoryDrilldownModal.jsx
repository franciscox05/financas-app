import { Tag } from 'lucide-react'
import { useId } from 'react'
import { t } from '../i18n'
import { eur, listDate } from '../lib/format'
import Modal from './Modal'
import Money from './Money'
import MovementButton from './MovementButton'
import SheetTitle from './ui/SheetTitle'

// Movimentos de uma categoria num mês (barras do Balanço), do mais recente para o mais antigo, com o
// total em cima. Tocar num abre-o.
export default function CategoryDrilldownModal({ category, color, onOpen, onClose }) {
  const titleId = useId()
  return (
    <Modal open={category !== null} onClose={onClose} labelledBy={titleId}>
      {category && (
        <>
          <div className="mb-3">
            <SheetTitle id={titleId} className="flex min-w-0 items-center gap-2">
              <Tag size={18} className="shrink-0" style={{ color }} aria-hidden="true" />
              <span className="truncate">{category.name}</span>
            </SheetTitle>
            <p className="amount mt-0.5 text-sm text-label-2">
              <Money value={category.amount} /> · {t(category.txs.length === 1 ? 'list.count1' : 'list.countN', { n: category.txs.length })}
            </p>
          </div>

          <ul className="divide-y divide-separator">
            {category.txs.map((tx) => (
              <li key={tx.id}>
                <MovementButton
                  title={tx.note || t('common.noNote')}
                  meta={[listDate(tx.occurred_on, tx.occurred_time), tx.accounts?.name]}
                  amount={eur(tx.amount)}
                  onClick={() => onOpen(tx)}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  )
}
