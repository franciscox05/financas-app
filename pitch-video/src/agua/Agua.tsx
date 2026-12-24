// Episódio 3: a conta em quatro barras. "Por igual" põe a água a 18 €; em partes, cada barra volta ao que se pediu.
import { interpolate, useCurrentFrame } from 'remotion'
import { Episode } from '../episodio'
import { BEZEL, NAVY, Phone, Rise, Screen, Tap, clamp, ease, hop, inOut, lerp, push } from '../partes'
import marks from '../serie-marks.json'
import * as T from './timeline'

const FLOOR = 1420
const EURO = 27 // px por euro
const WIDTH = 204
const SOFT = '#bcd0ff'

// Função e não constante: o Remotion só tem o React pronto depois de carregar os módulos.
const dishes = () => ({
  sushi: (
    <>
      <rect x="14" y="62" width="112" height="46" rx="23" fill="#fff" />
      <path d="M10 66 C20 30 118 26 132 62 C120 74 24 78 10 66 z" fill={NAVY} />
      <path d="M46 42 l10 28 M78 36 l10 30" stroke={SOFT} strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  vinho: (
    <>
      <path d="M36 8 h68 c6 44 -8 68 -34 68 s-40 -24 -34 -68 z" fill="#fff" />
      <path d="M38 34 h64 c0 24 -12 36 -32 36 s-32 -12 -32 -36 z" fill={NAVY} />
      <path d="M70 74 v36 M44 114 h52" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
    </>
  ),
  sobremesa: (
    <>
      <path d="M12 58 L120 28 a10 10 0 0 1 10 10 v20 z" fill="#fff" />
      <rect x="12" y="62" width="118" height="46" rx="8" fill="#fff" />
      <rect x="12" y="78" width="118" height="12" fill={NAVY} />
      <circle cx="98" cy="22" r="13" fill={NAVY} />
    </>
  ),
  agua: (
    <>
      <path d="M32 10 h76 l-9 100 a8 8 0 0 1 -8 7 h-42 a8 8 0 0 1 -8 -7 z" fill="#fff" />
      <path d="M39 44 q15 -9 31 0 t31 0 l-6 60 h-50 z" fill={SOFT} />
    </>
  ),
})

const Bars = () => {
  const f = useCurrentFrame()
  const equal = push(f, T.EQUAL - 4, 11, 150)
  const fair = push(f, T.WATER - 6, 13, 130)
  const bill = ease(f, T.BILL - 6, T.BILL + 18)
  return (
    <>
      <div style={{ position: 'absolute', left: 84, right: 84, top: 230, opacity: bill }}>
        <Rise at={T.BILL - 6} size={150}>
          Conta: 72 €
        </Rise>
      </div>
      {T.GUESTS.map((guest, i) => {
        const t = push(f, guest.at, 13, 140)
        if (t < 0.01) return null
        const his = guest.dish === 'agua'
        const value = lerp(lerp(guest.amount, T.SHARE, equal), guest.amount, fair)
        // O número não acompanha o ressalto da barra: nunca mostra um valor que não existe.
        const shown = lerp(lerp(guest.amount, T.SHARE, Math.min(1, equal)), guest.amount, f < T.WATER + 6 ? Math.min(1, fair) : 1)
        // A barra dele tem 2 € e quase não se vê: a altura mínima deixa-a existir.
        const height = Math.max(20, value * EURO) * Math.min(1.04, t)
        const shake = his ? hop(f, T.EQUAL + 4, 40) * Math.sin(f * 1.3) * 9 : 0
        const cheer = his ? hop(f, T.WATER, 36) : 0
        return (
          <div key={guest.name} style={{ position: 'absolute', left: 84 + i * (WIDTH + 32), top: 0, width: WIDTH, transform: `translateX(${shake}px)`, textAlign: 'center' }}>
            <div style={{ position: 'absolute', left: 0, top: FLOOR - height, width: WIDTH, height, borderRadius: 24, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, background: his ? '#fff' : NAVY }} />
            <div style={{ position: 'absolute', left: -20, right: -20, top: FLOOR - height - 100, fontSize: 84, lineHeight: 1, fontVariantNumeric: 'tabular-nums', opacity: Math.min(1, t * 2), transform: `scale(${1 + 0.25 * cheer})`, transformOrigin: '50% 100%' }}>{Math.round(shown)} €</div>
            <svg width={150} height={129} viewBox="0 0 140 120" style={{ position: 'absolute', left: (WIDTH - 150) / 2, top: FLOOR - height - 240, transform: `scale(${t}) rotate(${(1 - t) * -20}deg)` }}>
              {dishes()[guest.dish]}
            </svg>
            <div style={{ position: 'absolute', left: -20, right: -20, top: FLOOR + 24, fontSize: 64, lineHeight: 1, opacity: Math.min(1, t * 2) }}>{guest.name}</div>
          </div>
        )
      })}
      <div style={{ position: 'absolute', left: 60, right: 60, top: FLOOR, height: 10, borderRadius: 5, background: '#fff' }} />
    </>
  )
}

const App = () => {
  const f = useCurrentFrame()
  const k = 2.2
  const enter = push(f, T.APP, 17, 85)
  const leave = ease(f, T.BACK - 4, T.BACK + 24, inOut)
  const parts = interpolate(f, [T.PARTS, T.PARTS + 10], [0, 1], clamp)
  return (
    <Phone x={(1080 - (390 + BEZEL * 2) * k) / 2} y={-60 + (1 - enter) * 2000 + leave * 2100} k={k}>
      <Screen name="agua-igual" />
      <div style={{ position: 'absolute', inset: 0, opacity: parts }}>
        <Screen name="agua-partes" />
      </div>
      <Tap at={T.PARTS + 4} box={marks['agua-partes-ultima']} />
    </Phone>
  )
}

export const Agua = ({ sound = true }: { sound?: boolean }) => {
  const f = useCurrentFrame()
  const hidden = ease(f, T.APP + 8, T.APP + 28) - ease(f, T.BACK, T.BACK + 14)
  return (
    <Episode name="agua" titleOut={T.OTHERS} end={T.END} tagline={T.TAGLINE} sound={sound}>
      <div style={{ position: 'absolute', inset: 0, opacity: 1 - hidden }}>
        <Bars />
      </div>
      {f >= T.APP && f < T.BACK + 28 && <App />}
    </Episode>
  )
}
