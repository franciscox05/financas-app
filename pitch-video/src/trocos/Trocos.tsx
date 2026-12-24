// Episódio 2: as chávenas empilham-se do teu lado e do dele não aparece nenhuma. A app soma os cafés.
import { Img, interpolate, staticFile, useCurrentFrame } from 'remotion'
import { Episode } from '../episodio'
import { BEZEL, NAVY, Phone, Screen, clamp, ease, hop, inOut, lerp, push } from '../partes'
import marks from '../serie-marks.json'
import * as T from './timeline'

const FLOOR = 1400
const CUP = { width: 250, height: 136 }

const Cup = () => (
  <svg width={CUP.width} height={CUP.height} viewBox="0 0 250 136" style={{ display: 'block', overflow: 'visible' }}>
    <path d="M186 34 h22 a30 30 0 0 1 0 60 h-32" fill="none" stroke="#fff" strokeWidth="16" />
    <path d="M12 8 h184 a6 6 0 0 1 6 6 c0 70 -26 116 -62 116 h-72 c-36 0 -62 -46 -62 -116 a6 6 0 0 1 6 -6 z" fill="#fff" />
    <text x="104" y="82" textAnchor="middle" fill={NAVY} fontSize="56">
      1 €
    </text>
  </svg>
)

// Placar: quem pagou os cafés.
const Score = () => {
  const f = useCurrentFrame()
  const enter = push(f, -30, 16, 120)
  const paid = T.CUPS.filter((at) => f >= at).length
  // A torre abana a cada chávena, mais quanto mais alta.
  const sway = T.CUPS.reduce((sum, at, i) => sum + (f < at ? 0 : Math.sin((f - at) / 4.2) * Math.exp(-(f - at) / 16) * i * 0.9), 0)
  const side = (x: number, name: string, count: number, bump: number) => (
    <div style={{ position: 'absolute', left: x, top: FLOOR, width: 420 }}>
      <div style={{ height: 12, borderRadius: 6, background: '#fff', transform: `scaleX(${enter})` }} />
      <div style={{ marginTop: 26, display: 'flex', justifyContent: 'space-between', fontSize: 100, lineHeight: 1 }}>
        <span>{name}</span>
        <span style={{ fontVariantNumeric: 'tabular-nums', transform: `scale(${1 + 0.22 * bump})` }}>{count}</span>
      </div>
    </div>
  )
  return (
    <>
      {side(84, 'Tu', paid, Math.max(...T.CUPS.map((at) => hop(f, at, 16))))}
      {side(576, 'Ele', 0, hop(f, T.CUPS[4] + 22, 24))}
      <div style={{ position: 'absolute', left: 84, top: 0, width: 420, height: FLOOR, transform: `rotate(${sway}deg)`, transformOrigin: '50% 100%' }}>
        {T.CUPS.map((at, i) => {
          if (f < at - 12) return null
          const fall = interpolate(f, [at - 12, at], [0, 1], { ...clamp, easing: (t) => t * t })
          const squash = hop(f, at, 14)
          return (
            <div key={at} style={{ position: 'absolute', left: (420 - CUP.width) / 2 + 20 + (i % 2 ? 9 : -7) * (i > 0 ? 1 : 0), top: lerp(-300, FLOOR - (i + 1) * (CUP.height - 8), fall), transform: `scale(${1 + 0.1 * squash}, ${1 - 0.14 * squash})`, transformOrigin: '50% 100%' }}>
              <Cup />
            </div>
          )
        })}
      </div>
    </>
  )
}

const Bubble = ({ at, out, top, children }: { at: number; out: number; top: number; children: string }) => {
  const f = useCurrentFrame()
  const t = push(f, at, 15, 150) * (1 - ease(f, out, out + 12))
  if (t < 0.01) return null
  return <div style={{ position: 'absolute', right: 84, top, padding: '34px 50px', borderRadius: 56, borderBottomRightRadius: 12, background: '#fff', color: NAVY, fontSize: 96, lineHeight: 1.08, whiteSpace: 'pre', transform: `scale(${lerp(0.5, 1, t)})`, transformOrigin: '100% 100%', opacity: Math.min(1, t * 2.5) }}>{children}</div>
}

const FIRST = marks['trocos-lista-primeiro']
const LIST = { x: FIRST.x, y: FIRST.y, width: FIRST.width, row: FIRST.height }
const BARS = { top: 83, bottom: 50 } // cabeçalho e separadores da app, que não correm com a página
const PAGE = 844 - BARS.top - BARS.bottom
const CARD = marks['trocos-5-saldo']
const App = () => {
  const f = useCurrentFrame()
  const k = 2.2
  const enter = push(f, T.APP, 17, 85)
  const up = ease(f, T.TO_BALANCE, T.TO_BALANCE + 26, inOut) // da lista para o saldo, como quem sobe a página
  const count = Math.round(interpolate(f, [T.COUNT.from, T.COUNT.to], [1, 5], clamp))
  const pop = hop(f, T.COUNT.to, 40)
  const crop = (name: string, box: { x: number; y: number; width: number; height: number }) => (
    <Img src={staticFile(`captures/${name}.png`)} style={{ position: 'absolute', width: 390, height: 844, left: -box.x, top: -box.y }} />
  )
  return (
    <Phone x={(1080 - (390 + BEZEL * 2) * k) / 2} y={-120 + (1 - enter) * 2060} k={k}>
      <div style={{ position: 'absolute', inset: 0, clipPath: `inset(${BARS.top}px 0 ${BARS.bottom}px)`, transform: `translateY(${up * PAGE}px)` }}>
        <Screen name="trocos-lista" />
        {T.ROWS.map((at, i) => {
          // A lista vem do mais recente para o mais antigo: apontam-se de baixo para cima.
          const box = { x: LIST.x, y: LIST.y + (4 - i) * LIST.row, width: LIST.width, height: LIST.row }
          const t = hop(f, at, 22)
          return (
            <div key={at} style={{ position: 'absolute', left: box.x, top: box.y, width: box.width, height: box.height, overflow: 'hidden', borderRadius: 14 * Math.min(1, t * 4), transform: `scale(${1 + 0.07 * t})`, zIndex: t > 0 ? 1 : 0 }}>
              {crop('trocos-lista', box)}
              <div style={{ position: 'absolute', inset: 0, background: `rgba(47,107,255,${0.45 * t})` }} />
            </div>
          )
        })}
      </div>
      <div style={{ position: 'absolute', inset: 0, clipPath: `inset(${BARS.top}px 0 ${BARS.bottom}px)`, transform: `translateY(${(up - 1) * PAGE}px)` }}>
        <Screen name={`trocos-${count}`} />
        <div style={{ position: 'absolute', left: CARD.x, top: CARD.y, width: CARD.width, height: CARD.height, borderRadius: 22, overflow: 'hidden', transform: `scale(${1 + 0.08 * pop})` }}>{crop(`trocos-${count}`, CARD)}</div>
      </div>
      {/* O cabeçalho e a barra de baixo ficam no sítio enquanto a página corre. */}
      {[{ x: 0, y: 0, width: 390, height: BARS.top }, { x: 0, y: 844 - BARS.bottom, width: 390, height: BARS.bottom }].map((box) => (
        <div key={box.y} style={{ position: 'absolute', left: 0, top: box.y, width: box.width, height: box.height, overflow: 'hidden' }}>
          {crop('trocos-lista', box)}
        </div>
      ))}
    </Phone>
  )
}

export const Trocos = ({ sound = true }: { sound?: boolean }) => {
  const f = useCurrentFrame()
  const hide = 1 - ease(f, T.APP + 8, T.APP + 28)
  return (
    <Episode name="trocos" titleOut={T.ASK} end={T.END} tagline={T.TAGLINE} sound={sound}>
      <div style={{ position: 'absolute', inset: 0, opacity: hide }}>
        <Score />
        <Bubble at={T.ASK} out={T.AGAIN - 14} top={250}>
          Paga tu este café.
        </Bubble>
        <Bubble at={T.PROMISE} out={T.AGAIN - 14} top={450}>
          {'O próximo\npago eu!'}
        </Bubble>
        <Bubble at={T.AGAIN} out={T.APP + 20} top={350}>
          {'O próximo é\nque pago eu!'}
        </Bubble>
      </div>
      {f >= T.APP && <App />}
    </Episode>
  )
}
