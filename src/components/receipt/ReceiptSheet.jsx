import { Download, Share } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { t } from '../../i18n'
import { receiptText } from '../../lib/receipt'
import { useShareImage } from '../../lib/useShareImage'
import Modal from '../Modal'
import { primaryButton } from '../ui/styles'
import SheetTitle from '../ui/SheetTitle'
import { drawPaper, drawStamp, measure, receiptFile } from './draw'
import './receipt.css'

const FEED = 'cubic-bezier(0.77, 0, 0.175, 1)'

// O papel sai linha a linha, com um arranque e uma paragem em cada uma, como numa impressora térmica.
function feed(paper, height) {
  const steps = Math.round(height / 60)
  const frames = Array.from({ length: steps + 1 }, (_, i) => ({ transform: `translateY(${(i / steps - 1) * 100}%)`, easing: FEED }))
  return paper.animate(frames, { duration: Math.min(2200, 600 + steps * 65), delay: 200, fill: 'backwards' })
}

function Receipt({ receipt, fileName }) {
  const canvas = useRef(null)
  const stampCanvas = useRef(null)
  const paper = useRef(null)
  const printing = useRef(null)
  const [printed, setPrinted] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const size = useMemo(() => measure(receipt), [receipt])
  const { image, canShare, send } = useShareImage(useCallback(() => receiptFile(receipt, fileName), [receipt, fileName]))

  useLayoutEffect(() => {
    drawPaper(canvas.current, receipt)
    if (receipt.stamp) drawStamp(stampCanvas.current, receipt.stamp)
  }, [receipt])

  useEffect(() => {
    if (printed) return // menos movimento: já está cá fora
    const animation = feed(paper.current, size.height)
    printing.current = animation
    animation.onfinish = () => setPrinted(true)
    return () => animation.cancel()
  }, [printed, size])

  const Icon = canShare ? Share : Download
  return (
    <>
      <SheetTitle>{t('tal.title')}</SheetTitle>
      {/* Tocar no papel acaba logo de o imprimir. */}
      <div className={`rc-desk mt-4 ${printed ? 'rc-printed' : ''}`} onClick={() => printing.current?.finish()}>
        <div className="rc-printer" />
        <div className="rc-window" role="img" aria-label={receiptText(receipt)}>
          <div ref={paper} className="rc-paper">
            <canvas ref={canvas} />
            {receipt.stamp && (
              <div className="rc-stamp" style={size.stamp}>
                <canvas ref={stampCanvas} />
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="rc-actions">
        {image?.failed ? (
          <p className="text-sm text-label-2">{t('yr.note.failed')}</p>
        ) : (
          <button type="button" onClick={send} disabled={!image} className={`${primaryButton} flex w-full items-center justify-center gap-2`}>
            <Icon size={18} aria-hidden="true" /> {t(canShare ? 'yr.note.share' : 'yr.note.save')}
          </button>
        )}
      </div>
    </>
  )
}

// `receipt` de lib/receipt.js, feito quando se toca no botão; null = fechado.
export default function ReceiptSheet({ receipt, fileName, onClose }) {
  return (
    <Modal open={receipt !== null} onClose={onClose} label={t('tal.title')}>
      <Receipt receipt={receipt} fileName={fileName} />
    </Modal>
  )
}
