import { X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useT } from '../i18n'
import { markYearSeen } from '../lib/yearInvite'
import Mascot from './Mascot'
import Engraving from './year/Engraving'
import { INKS } from './year/inks'
import { drawWaves, drawYearRosette } from './year/rosette'
import { focusRing } from './ui/styles'

const { ink, line, pale } = INKS.navy
const FACE = 78 // do centro do guaxinim à margem direita

// A roseta do ano por trás do guaxinim, a desvanecer para o lado do texto. Aqui ainda não se leram os
// meses, por isso os gomos são iguais.
function drawBack(ctx, w, h) {
  const x = w - FACE
  drawYearRosette(ctx, Array(12).fill(1), { x, y: h / 2, radius: 112, colors: [line, pale, line, line], width: 0.7 })
  const fade = ctx.createLinearGradient(x - 112, 0, x - 40, 0)
  fade.addColorStop(0, 'black')
  fade.addColorStop(1, 'transparent')
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'source-over'
  drawWaves(ctx, w, h, { color: line, alpha: 0.3 })
  ctx.fillStyle = ink
  ctx.beginPath()
  ctx.arc(x, h / 2, 42, 0, Math.PI * 2)
  ctx.fill()
}

// Convite para ver o ano, no topo do Registo. Quando aparece decide-se em lib/yearInvite.js; sai ao abrir
// ou ao fechar.
export default function YearCard({ year }) {
  const t = useT()
  const [closed, setClosed] = useState(false)
  if (closed) return null

  function dismiss() {
    markYearSeen(year)
    setClosed(true)
  }

  const running = year === new Date().getFullYear()
  return (
    <aside className="relative overflow-hidden rounded-group text-white" style={{ background: ink }}>
      <Engraving draw={drawBack} still className="absolute inset-0 size-full" />
      <Link to={`/ano/${year}`} className={`pressable relative flex min-h-24 items-center rounded-group py-3 pl-4 ${focusRing}`}>
        <span className="min-w-0 flex-1 pr-2">
          <span className="display block text-2xl leading-tight font-bold tracking-tight">{t('yr.title', { year })}</span>
          <span className="mt-0.5 block text-sm leading-snug text-white/85">{t(running ? 'yr.card.running' : 'yr.card.done')}</span>
        </span>
        <span className="grid shrink-0 place-items-center" style={{ width: FACE * 2 }}>
          <Mascot size={64} motion="idle" />
        </span>
      </Link>
      <button
        type="button"
        onClick={dismiss}
        aria-label={t('yr.card.dismiss')}
        className={`pressable absolute top-0 right-0 flex size-11 items-center justify-center rounded-full ${focusRing}`}
      >
        <span className="grid size-7 place-items-center rounded-full" style={{ background: ink }}>
          <X size={17} aria-hidden="true" />
        </span>
      </button>
    </aside>
  )
}
