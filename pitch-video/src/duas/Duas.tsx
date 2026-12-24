// "Duas versões": o ecrã partido em dois, uma metade para cada amiga. A linha do meio é a protagonista:
// é puxada enquanto discordam, abre para a app e fecha quando os dois lados dizem o mesmo.
import { AbsoluteFill, Audio, Easing, Img, interpolate, staticFile, useCurrentFrame } from 'remotion'
import { BEZEL, BLUE, End, NAVY, Phone, Rise, Screen, Tap, clamp, ease, hop, inOut, lerp, page, push, useDisplayFont } from '../partes'
import * as T from './timeline'
import marks from './marks.json'

type Who = 'sofia' | 'rita'
const SIDES: Record<Who, { name: string; big: string; at: number; amount: number; strike: number; ground: string; ink: string; mark: string }> = {
  sofia: { name: 'Sofia', big: '45 €', at: T.SOFIA, amount: T.HERS, strike: T.STRIKES[0], ground: BLUE, ink: '#fff', mark: NAVY },
  rita: { name: 'Rita', big: '15 €', at: T.RITA, amount: T.THEIRS, strike: T.STRIKES[1], ground: '#fff', ink: NAVY, mark: BLUE },
}

// Posição da linha do meio (0 a 1, no eixo que se parte) e quanto as metades estão abertas (0 = juntas).
const lineAt = (f: number) => {
  const tug = ease(f, T.TUG - 4, T.TUG + 24) * (1 - ease(f, T.STRIKES[0] - 16, T.STRIKES[0]))
  const t = (f - T.TUG) / T.FPS
  return 1 - 0.5 * push(f, T.SPLIT - 5) + 0.1 * push(f, T.SOFIA - 6) - 0.2 * push(f, T.RITA - 6) + 0.1 * push(f, T.TUG - 10) + tug * (0.085 * Math.sin(t * 11) + 0.012 * Math.sin(t * 47))
}
const gapAt = (f: number) => {
  const shut = f < T.CLOSE ? ease(f, T.CLOSE - 24, T.CLOSE, Easing.in(Easing.cubic)) : 1
  const recoil = f >= T.CLOSE ? 0.012 * Math.exp(-(f - T.CLOSE) / 7) * Math.abs(Math.sin((f - T.CLOSE) / 3.2)) : 0
  if (f >= T.END) return 0.56 * ease(f, T.END, T.END + 40, inOut)
  return f < T.CLOSE - 24 ? 0.56 * ease(f, T.OPEN, T.OPEN + 44, inOut) : 0.56 * (1 - shut) + recoil
}

export const Duas = ({ vertical, sound = true }: { vertical: boolean; sound?: boolean }) => {
  useDisplayFont()
  const f = useCurrentFrame()
  return (
    <AbsoluteFill style={page}>
      {f >= T.OPEN - 2 && f <= T.CLOSE && <App vertical={vertical} />}
      {f >= T.END && <End at={T.END} tagline={T.TAGLINE} vertical={vertical} />}
      {(f <= T.OPEN + 46 || f >= T.CLOSE - 26) && (['sofia', 'rita'] as const).map((who) => <Half key={who} who={who} vertical={vertical} />)}
      {sound && <Audio src={staticFile('music/duas.wav')} />}
    </AbsoluteFill>
  )
}

// --- Metades ------------------------------------------------------------------------------------------
const Half = ({ who, vertical }: { who: Who; vertical: boolean }) => {
  const f = useCurrentFrame()
  const [W, H] = vertical ? [1080, 1920] : [1920, 1080]
  const axis = vertical ? H : W
  const side = SIDES[who]
  const first = who === 'sofia'
  const after = f >= T.CLOSE - 26 // segunda vez que as metades aparecem: com o saldo da app
  const line = after ? 0.5 : lineAt(f)
  const slide = (first ? -1 : 1) * gapAt(f) * axis
  const cut = line * 100
  const inset = vertical ? (first ? `0 0 ${100 - cut}% 0` : `${cut}% 0 0 0`) : first ? `0 ${100 - cut}% 0 0` : `0 0 0 ${cut}%`
  const drift = ((line - 0.5) / 2) * axis // o conteúdo acompanha o centro da sua metade
  const move = (v: number) => (vertical ? `translateY(${v}px)` : `translateX(${v}px)`)
  return (
    <div style={{ position: 'absolute', inset: 0, transform: move(slide) }}>
      <div style={{ position: 'absolute', inset: 0, background: side.ground, color: side.ink, clipPath: `inset(${inset})` }}>
        {after ? (
          <Balance who={who} vertical={vertical} />
        ) : (
          <>
            <Opening who={who} vertical={vertical} line={line} />
            <div style={{ position: 'absolute', inset: 0, transform: move(f >= T.SHRINK ? 0 : drift) }}>
              <Claim who={who} vertical={vertical} line={line} />
              <Items who={who} vertical={vertical} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}

const Opening = ({ who, vertical, line }: { who: Who; vertical: boolean; line: number }) => {
  const f = useCurrentFrame()
  const out = T.SOFIA - 22
  if (f > out + 16) return null
  const first = who === 'sofia'
  // Em 9:16 "duas versões." sobe com a metade branca; em 16:9 entra com ela pela direita.
  const lag = (line - 0.5) * 2
  const box: React.CSSProperties = vertical ? { left: 84, top: first ? 400 : 1360 } : { top: 460, left: first ? 84 : 1044 }
  return (
    <div style={{ position: 'absolute', ...box, transform: first ? undefined : vertical ? `translateY(${lag * 900}px)` : `translateX(${lag * 900}px)` }}>
      <Rise at={first ? -40 : T.SPLIT - 60} out={out} size={vertical ? 124 : 104}>
        {first ? 'A mesma conta,' : 'duas versões.'}
      </Rise>
    </div>
  )
}

const boxOf = (who: Who, vertical: boolean) => {
  const first = who === 'sofia'
  return vertical ? { x: 84, w: 912, top: first ? 170 : 1040, height: 700 } : { x: first ? 84 : 1044, w: 792, top: 150, height: 800 }
}

const Claim = ({ who, vertical, line }: { who: Who; vertical: boolean; line: number }) => {
  const f = useCurrentFrame()
  const side = SIDES[who]
  const { x, w, top } = boxOf(who, vertical)
  const small = push(f, T.SHRINK, 18, 110)
  const share = who === 'sofia' ? line : 1 - line
  const breath = interpolate(share, [0.36, 0.5, 0.64], [0.68, 1, 1.16], clamp)
  const landed = push(f, side.amount - 5, 11, 170)
  const size = vertical ? 400 : 360
  const drift = ((line - 0.5) / 2) * 1920
  const hold = who === 'sofia' ? -drift : drift
  const strike = ease(f, side.strike, side.strike + 13, Easing.out(Easing.cubic))
  const middle = { x: x + w / 2, y: top + (vertical ? 348 : 390) }
  const corner = { x: x + w - size * 0.33, y: top + 62 }
  const scale = lerp(breath, 0.3, small) * lerp(1.5, 1, landed)
  return (
    <>
      {/* O nome fica preso à margem (Sofia) ou à linha (Rita), para nunca sair do ecrã quando a outra empurra. */}
      <div style={{ position: 'absolute', left: x, top, transform: vertical ? `translateY(${hold}px)` : `translateX(${hold}px)` }}>
        <Rise at={side.at - 6} size={112}>
          {side.name}
        </Rise>
      </div>
      {f >= side.amount - 5 && (
        <div style={{ position: 'absolute', left: lerp(middle.x, corner.x, small), top: lerp(middle.y, corner.y, small), transform: `translate(-50%, -50%) scale(${scale})`, fontSize: size, lineHeight: 1, whiteSpace: 'nowrap', letterSpacing: '-0.05em', opacity: Math.min(1, landed * 3) }}>
          {side.big}
          <div style={{ position: 'absolute', left: '-4%', top: '50%', width: '108%', height: lerp(34, 46, small), background: side.mark, borderRadius: 8, transform: `rotate(${who === 'sofia' ? -5 : 4}deg) scaleX(${strike})`, transformOrigin: '0 50%' }} />
        </div>
      )}
    </>
  )
}

// --- Contas de cabeça ------------------------------------------------------------------------------------
const ROW = 150
const STEP = 172
const rowTop = (who: Who, vertical: boolean, i: number) => boxOf(who, vertical).top + 176 + i * STEP

const Items = ({ who, vertical }: { who: Who; vertical: boolean }) => {
  const f = useCurrentFrame()
  if (f < T.SHRINK) return null
  const other: Who = who === 'sofia' ? 'rita' : 'sofia'
  const side = SIDES[who]
  const { x, w } = boxOf(who, vertical)
  const block = (key: string, i: number, at: { x: number; y: number }, scale = 1, rotate = 0, opacity = 1) => (
    <div key={key} style={{ position: 'absolute', left: at.x, top: at.y, width: w, height: ROW, boxSizing: 'border-box', padding: '0 40px', borderRadius: 30, background: side.ink, color: who === 'sofia' ? NAVY : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 68, transform: `scale(${scale}) rotate(${rotate}deg)`, opacity }}>
      <span>{T.ITEMS[i][0]}</span>
      <span style={{ fontVariantNumeric: 'tabular-nums' }}>{T.ITEMS[i][1]}</span>
    </div>
  )
  const mine = T.FORGOT[who]
  const theirs = T.FORGOT[other]
  const hole = ease(f, who === 'sofia' ? T.HOLES[0] : T.HOLES[1], (who === 'sofia' ? T.HOLES[0] : T.HOLES[1]) + 20)
  const called = hop(f, who === 'sofia' ? T.HOPS[0] : T.HOPS[1], 34) // a palavra diz a peça que falta aqui
  // As peças que trocam de lado são desenhadas nas duas metades, cada uma com as suas cores: ao passar a linha, mudam.
  const flight = (from: Who, i: number, late: number) => {
    const to: Who = from === 'sofia' ? 'rita' : 'sofia'
    const t = interpolate(f, [T.SWAP + late, T.SWAP + late + T.SWAP_LEN - 8], [0, 1], { ...clamp, easing: inOut })
    if (f < T.SWAP + late) return null
    const arc = Math.sin(Math.PI * t) * (from === 'sofia' ? 1 : -1)
    const land = hop(f, T.SWAP + late + T.SWAP_LEN - 8, 16)
    return block(
      `voo-${i}`,
      i,
      { x: lerp(boxOf(from, vertical).x, boxOf(to, vertical).x, t) + (vertical ? arc * 90 : 0), y: lerp(rowTop(from, vertical, i), rowTop(to, vertical, i), t) - (vertical ? 0 : arc * 130) },
      1 + 0.05 * Math.sin(Math.PI * t) + 0.03 * land,
      arc * 4,
    )
  }
  return (
    <>
      <div style={{ position: 'absolute', left: x, top: rowTop(who, vertical, mine), width: w, height: ROW, boxSizing: 'border-box', borderRadius: 30, border: `6px dashed ${side.ink}`, opacity: hole * (0.55 + 0.45 * called), transform: `scale(${1 + 0.035 * called})` }} />
      {T.ITEMS.map((_, i) => {
        if (i === mine) return null
        const t = push(f, T.SHRINK + 6 + i * 6, 16, 130)
        // A peça de que a outra se esqueceu salta quando é dita.
        const jump = i === theirs ? hop(f, who === 'rita' ? T.HOPS[0] : T.HOPS[1], 34) : 0
        return block(`${i}`, i, { x: x + (1 - t) * (who === 'sofia' ? -w * 1.3 : w * 1.3), y: rowTop(who, vertical, i) - jump * 18 }, 1 + jump * 0.07, jump * -1.5)
      })}
      {flight('rita', T.FORGOT.sofia, 0)}
      {flight('sofia', T.FORGOT.rita, 4)}
    </>
  )
}

// --- App ---------------------------------------------------------------------------------------------
const App = ({ vertical }: { vertical: boolean }) => {
  const f = useCurrentFrame()
  const [W, H] = vertical ? [1080, 1920] : [1920, 1080]
  const k = vertical ? 1.18 : 1.06
  const width = (390 + BEZEL * 2) * k
  const phones = vertical ? { sofia: 36, rita: 1080 - 36 - width, y: 640 } : { sofia: 930, rita: 1920 - 90 - width, y: 190 }
  const accept = marks['rita-antes-lista']
  // A câmara chega-se ao telemóvel da Rita.
  const t = ease(f, T.TO_RITA.from, T.TO_RITA.to, inOut)
  const zoom = lerp(1, vertical ? 1.98 : 1.75, t)
  const focus = { x: phones.rita + width / 2, y: phones.y + (BEZEL + accept.y + (vertical ? 40 : -20)) * k }
  const c = { x: lerp(W / 2, focus.x, t), y: lerp(H / 2, focus.y, t) }
  const tap = f - T.TAP
  const done = interpolate(tap, [7, 17], [0, 1], clamp)
  const lift = (late: number) => (1 - push(f, T.OPEN + late, 17, 90)) * 260
  const label = (name: string, x: number) => <div style={{ position: 'absolute', left: x, width, textAlign: 'center', top: phones.y - 92, fontSize: 60, lineHeight: 1 }}>{name}</div>
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, transformOrigin: '0 0', transform: `translate(${W / 2 - c.x * zoom}px, ${H / 2 - c.y * zoom}px) scale(${zoom})` }}>
        <div style={{ position: 'absolute', inset: 0, transform: `translateY(${lift(2)}px)` }}>
          {label('Sofia', phones.sofia)}
          <Phone x={phones.sofia} y={phones.y} k={k}>
            <Screen name="duas-sofia-antes-lista" />
          </Phone>
        </div>
        <div style={{ position: 'absolute', inset: 0, transform: `translateY(${lift(8)}px)` }}>
          {label('Rita', phones.rita)}
          <Phone x={phones.rita} y={phones.y} k={k}>
            <Screen name="duas-rita-antes-lista" />
            <Tap at={T.TAP} box={accept} />
            <div style={{ position: 'absolute', inset: 0, opacity: done }}>
              <Screen name="duas-rita-lista" />
            </div>
          </Phone>
        </div>
      </div>
      <div style={{ position: 'absolute', ...(vertical ? { left: 84, top: 190 } : { left: 110, top: 430 }), opacity: 1 - ease(f, T.TO_RITA.from - 4, T.TO_RITA.from + 14) }}>
        <Rise at={T.OPEN + 4} size={vertical ? 124 : 112}>
          As duas veem
        </Rise>
        <Rise at={T.OPEN + 12} size={vertical ? 124 : 112}>
          o mesmo.
        </Rise>
      </div>
    </>
  )
}

// Cartão do saldo recortado da ficha de cada uma.
const Balance = ({ who, vertical }: { who: Who; vertical: boolean }) => {
  const f = useCurrentFrame()
  const box = marks[`${who}-saldo`]
  const k = vertical ? 2.5 : 2.3
  const w = box.width * k
  const h = box.height * k
  const first = who === 'sofia'
  const nudge = hop(f, first ? T.NUDGES[0] : T.NUDGES[1], 24)
  const [left, top] = vertical ? [(1080 - w) / 2, first ? 960 - 50 - h : 960 + 190] : [(first ? 480 : 1440) - w / 2, 400]
  return (
    <div style={{ position: 'absolute', left, top, width: w, height: h, transform: `scale(${1 + 0.045 * nudge})` }}>
      <div style={{ position: 'absolute', left: 4, top: -140, fontSize: 112, lineHeight: 1 }}>{SIDES[who].name}</div>
      <div style={{ position: 'absolute', inset: 0, borderRadius: 22 * k, overflow: 'hidden' }}>
        <Img src={staticFile(`captures/duas-${who}-saldo.png`)} style={{ position: 'absolute', width: 390 * k, height: 844 * k, left: -box.x * k, top: -box.y * k }} />
      </div>
    </div>
  )
}
