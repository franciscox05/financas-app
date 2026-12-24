import { Download, ReceiptText, Share, Volume2, VolumeX } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { t } from '../../i18n'
import { receiptText } from '../../lib/receipt'
import { useShareImage } from '../../lib/useShareImage'
import Modal from '../Modal'
import IconButton from '../ui/IconButton'
import { primaryButton, textButton } from '../ui/styles'
import SheetTitle from '../ui/SheetTitle'
import { drawPaper, drawStamp, measure, receiptFile } from './draw'
import { isSoundOn, playPrinter, setSoundOn } from './sound'
import './receipt.css'

const FEED = 'cubic-bezier(0.77, 0, 0.175, 1)'

// O papel sai linha a linha, com um arranque e uma paragem em cada uma, como numa impressora térmica.
// Devolve a animação e a função que cala o som.
function feed(paper, height) {
  const steps = Math.round(height / 60)
  const frames = Array.from({ length: steps + 1 }, (_, i) => ({ transform: `translateY(${(i / steps - 1) * 100}%)`, easing: FEED }))
  const timing = { duration: Math.min(2200, 600 + steps * 65), delay: 200 }
  const animation = paper.animate(frames, { ...timing, fill: 'backwards' })
  return { animation, hush: isSoundOn() ? playPrinter(timing) : () => {} }
}

function Receipt({ receipt, fileName }) {
  const canvas = useRef(null)
  const stampCanvas = useRef(null)
  const paper = useRef(null)
  const printing = useRef(null)
  const [still] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches) // menos movimento: já está cá fora
  const [printed, setPrinted] = useState(still)
  const [prints, setPrints] = useState(1)
  const [sound, setSound] = useState(isSoundOn)
  const size = useMemo(() => measure(receipt), [receipt])
  const { image, canShare, send } = useShareImage(useCallback(() => receiptFile(receipt, fileName), [receipt, fileName]))

  useLayoutEffect(() => {
    drawPaper(canvas.current, receipt)
    if (receipt.stamp) drawStamp(stampCanvas.current, receipt.stamp)
  }, [receipt])

  useEffect(() => {
    if (printed) return
    const { animation, hush } = feed(paper.current, size.height)
    printing.current = { animation, hush }
    animation.onfinish = () => setPrinted(true)
    return () => {
      hush()
      animation.cancel()
    }
  }, [printed, prints, size])

  // Ligar o som volta a imprimir, para se ouvir logo.
  function toggleSound() {
    setSoundOn(!sound)
    setSound(!sound)
    if (sound) return printing.current?.hush()
    setPrinted(false)
    setPrints((n) => n + 1)
  }

  const Icon = canShare ? Share : Download
  return (
    <>
      <div className="relative">
        <SheetTitle>{t('tal.title')}</SheetTitle>
        {!still && (
          <IconButton label={t('tal.sound')} aria-pressed={sound} tone={sound ? 'accent' : 'neutral'} onClick={toggleSound} className="absolute -top-1.5 right-9">
            {sound ? <Volume2 size={20} aria-hidden="true" /> : <VolumeX size={20} aria-hidden="true" />}
          </IconButton>
        )}
      </div>
      {/* Tocar no papel acaba logo de o imprimir. */}
      <div className={`rc-desk mt-4 ${printed ? 'rc-printed' : ''}`} onClick={() => printing.current?.animation.finish()}>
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

// Botão com a sua folha. `make` faz o talão ao tocar; se der null não há botão. Sem `children` é "Ver talão".
export function ReceiptButton({ make, className = `${textButton} inline-flex items-center gap-1.5`, children }) {
  const [receipt, setReceipt] = useState(null)
  if (!make()) return null
  return (
    <>
      <button type="button" onClick={() => setReceipt(make())} className={className}>
        {children ?? (
          <>
            <ReceiptText size={18} aria-hidden="true" /> {t('tal.see')}
          </>
        )}
      </button>
      <ReceiptSheet receipt={receipt} fileName="stingy-talao.png" onClose={() => setReceipt(null)} />
    </>
  )
}
