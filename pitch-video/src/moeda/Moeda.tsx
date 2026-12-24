// "Segue a moeda": um só plano, sem cortes. A moeda foge ao guaxinim e atravessa a app; cada ecrã é uma casa
// de um mapa (STOPS) e a câmara vai atrás dela. Os cartões são recortes das capturas, sem telemóvel à volta.
import { AbsoluteFill, Audio, Easing, Img, interpolate, staticFile, useCurrentFrame } from 'remotion'
// @ts-expect-error ficheiro JS da app, sem tipos
import { MASCOT_PATHS } from '../../../src/components/mascotPaths'
import { Mascot } from '../Mascot'
import { eur } from '../ordenado/mes'
import { BLUE, NAVY, Rise, clamp, ease, hop, inOut, lerp, page, push, useDisplayFont } from '../partes'
import * as T from './timeline'

type P = { x: number; y: number }
type Stop = 'inicio' | 'registo' | 'jantar' | 'limite' | 'mes' | 'tudo' | 'tema' | 'fim'
const STOPS: Record<Stop, { col: number; row: number; ground: string; ink: string }> = {
  inicio: { col: 0, row: 0, ground: NAVY, ink: '#fff' },
  registo: { col: 0, row: 1, ground: BLUE, ink: '#fff' },
  jantar: { col: 1, row: 1, ground: NAVY, ink: '#fff' },
  limite: { col: 1, row: 2, ground: '#fff', ink: NAVY },
  mes: { col: 1, row: 3, ground: BLUE, ink: '#fff' },
  tudo: { col: 2, row: 3, ground: NAVY, ink: '#fff' },
  tema: { col: 3, row: 3, ground: '#05060c', ink: '#fff' },
  fim: { col: 3, row: 4, ground: NAVY, ink: '#fff' },
}
// Recorte de cada cartão, em px CSS da captura.
const BOX = {
  registo: { x: 16, y: 180.5, w: 358, h: 423 },
  jantar: { x: 40, y: 0, w: 310, h: 108 * 4 + 14 * 3 },
  limite: { x: 16, y: 278, w: 358, h: 452 },
  mes: { x: 16, y: 196, w: 358, h: 410 },
  tudo: { x: 4, y: 174, w: 382, h: 506 },
  tema: { x: 16, y: 365, w: 358, h: 208 },
}
type CardId = keyof typeof BOX
const ROWS = [93, 223, 396, 570] // topo de cada parte em "dividir"
const BARS = [[242, 181.7], [303, 117.7], [364, 80.7], [425, 48.7], [486, 44.7], [547, 43.7]] // barras do mês: altura e fim
const TRACK = '#313135'
const CARD = '#1c1c1e'

export const layoutOf = (vertical: boolean) => {
  const [W, H] = vertical ? [1080, 1920] : [1920, 1080]
  const k: Record<CardId, number> = vertical ? { registo: 2.5, jantar: 2.45, limite: 2.5, mes: 2.5, tudo: 2.32, tema: 2.5 } : { registo: 2.1, jantar: 1.98, limite: 1.85, mes: 2.15, tudo: 1.66, tema: 2.1 }
  const origin = (stop: Stop): P => ({ x: STOPS[stop].col * W, y: STOPS[stop].row * H })
  const card = (id: CardId) => {
    const w = BOX[id].w * k[id]
    const h = BOX[id].h * k[id]
    const top = vertical ? (id === 'tema' ? 1080 : 620) : id === 'tema' ? 500 : (H - h) / 2
    return { x: (vertical ? W / 2 : 1330) - w / 2, y: top, w, h, k: k[id] }
  }
  // Ponto da captura -> ponto do mundo.
  const at = (id: CardId, x: number, y: number): P => {
    const c = card(id)
    const o = origin(id)
    return { x: o.x + c.x + (x - BOX[id].x) * c.k, y: o.y + c.y + (y - BOX[id].y) * c.k }
  }
  const mascot = vertical ? { size: 1300, x: -110, y: 640 } : { size: 1000, x: -30, y: 62 }
  const paws = vertical ? { size: 1040, x: 20, y: 150 } : { size: 900, x: 0, y: 110 }
  // A moeda dentro do desenho do guaxinim: centro e raio, em frações do tamanho.
  const held = (stop: Stop, m: typeof mascot) => ({ x: origin(stop).x + m.x + m.size * 0.5815, y: origin(stop).y + m.y + m.size * 0.665 })
  const pill = vertical ? { x: 540, y: 850, w: 560, h: 270 } : { x: 1330, y: 280, w: 500, h: 240 }
  return { W, H, r: vertical ? 60 : 50, origin, card, at, mascot, paws, held, pill }
}
type Layout = ReturnType<typeof layoutOf>

// --- O caminho da moeda -----------------------------------------------------------------------------------
// Cada passo diz onde ela está em `at` e como lá chegou: a saltar (parábola com `h` px de altura) ou a rolar.
type Step = P & { at: number; h?: number; roll?: boolean; r?: number; easing?: (t: number) => number }
const HOLD: Partial<Step> = { roll: true }

export const pathOf = (l: Layout): Step[] => {
  const { r } = l
  const wide = l.W > l.H // ecrã baixo: arcos mais rasos, senão a moeda sai por cima
  const big = l.H * (wide ? 0.3 : 0.2) // a passar por cima do Património
  const on = (id: CardId, x: number, y: number): P => ({ ...l.at(id, x, y), y: l.at(id, x, y).y - r }) // pousada numa aresta
  const c = l.card('tudo')
  const o = l.origin('tudo')
  const mid = o.y + c.y + c.h * 0.42
  const tema = l.origin('tema')
  const knob = l.pill.w / 2 - l.pill.h / 2
  const heldR = (m: { size: number }) => m.size * 0.118
  const start = l.held('inicio', l.mascot)
  const end = l.held('fim', l.paws)
  const fields: [number, number][] = [[110, 252], [236, 350], [96, 430], [292, 430], [70, 486], [195, 542]]
  const split = { ...l.at('jantar', 195, 0), y: l.at('jantar', 0, 0).y - 10 }
  const share = l.at('jantar', 322, 29)
  const bar = (x: number) => ({ ...l.at('limite', x, 335), y: l.at('limite', x, 335).y - r * 0.75, r: r * 0.75 })
  return [
    { at: 0, ...start, r: heldR(l.mascot) },
    { at: T.SLIP, ...start, r: heldR(l.mascot), ...HOLD },
    { at: T.HITS[0], ...on('registo', ...fields[0]), h: l.H * 0.32 },
    ...fields.slice(1).map((p, i) => ({ at: T.HITS[i + 1], ...on('registo', ...p), h: [150, 130, 95, 120, 170][i] })),
    { at: T.REBOUND, ...on('registo', 195, 542), h: 210 },
    { at: T.SPLIT, ...split, h: l.H * 0.26 },
    { at: T.SHARES[0], ...share, h: 60, r: r * 0.82 },
    { at: T.LEAVE, ...share, r: r * 0.82, ...HOLD },
    { at: T.LIMIT, ...on('limite', 312, 286), h: l.H * (wide ? 0.03 : 0.2) },
    { at: T.LIMIT + 14, ...on('limite', 312, 286), ...HOLD },
    { at: T.FILL[0] - 8, ...bar(38), h: wide ? 60 : 170 },
    { at: T.FILL[0], ...bar(38), ...HOLD },
    { at: T.FILL[1], ...bar(279.7), roll: true, easing: inOut },
    { at: T.POUR, ...bar(279.7), ...HOLD },
    { at: T.CATS[0], ...l.at('mes', 36, BARS[0][0]), h: l.H * (wide ? 0.04 : 0.18), r: r * 0.62 },
    { at: T.CATS[0] + T.CAT_ROLL, ...l.at('mes', BARS[0][1], BARS[0][0]), roll: true, r: r * 0.62, easing: Easing.out(Easing.cubic) },
    { at: T.LIFT, ...l.at('mes', BARS[0][1], BARS[0][0]), r: r * 0.62, ...HOLD },
    { at: T.TOTAL, ...l.at('tudo', 268, 236), h: l.H * (wide ? 0.05 : 0.2) },
    { at: T.HIDE[0] - 44, ...l.at('tudo', 268, 236), ...HOLD },
    { at: T.HIDE[0], x: o.x + c.x - big * 0.35, y: mid, h: 120, r: big },
    { at: T.HIDE[1], x: o.x + c.x + c.w + big * 0.3, y: mid, roll: true, r: big, easing: inOut },
    { at: T.DOCK, x: tema.x + l.pill.x + knob, y: tema.y + l.pill.y, h: l.H * 0.16, r: l.pill.h * 0.41 },
    { at: T.DAY - 10, x: tema.x + l.pill.x + knob, y: tema.y + l.pill.y, r: l.pill.h * 0.41, ...HOLD },
    { at: T.DAY + 14, x: tema.x + l.pill.x - knob, y: tema.y + l.pill.y, roll: true, r: l.pill.h * 0.41, easing: inOut },
    { at: T.NIGHT - 10, x: tema.x + l.pill.x - knob, y: tema.y + l.pill.y, r: l.pill.h * 0.41, ...HOLD },
    { at: T.NIGHT + 14, x: tema.x + l.pill.x + knob, y: tema.y + l.pill.y, roll: true, r: l.pill.h * 0.41, easing: inOut },
    { at: T.DROP, x: tema.x + l.pill.x + knob, y: tema.y + l.pill.y, r: l.pill.h * 0.41, ...HOLD },
    { at: T.HOME, ...end, h: l.H * 0.16, r: heldR(l.paws) },
  ]
}

export const coinAt = (f: number, steps: Step[], base: number) => {
  const i = steps.findIndex((step) => step.at > f)
  const last = steps[steps.length - 1]
  if (i <= 0) return { x: last.x, y: last.y, r: last.r ?? base, turn: 0, flip: 1, squash: 0 }
  const [a, z] = [steps[i - 1], steps[i]]
  const raw = (f - a.at) / (z.at - a.at)
  const [r0, r1] = [a.r ?? base, z.r ?? base]
  const still = a.x === z.x && a.y === z.y && !z.h
  const u = z.roll ? (z.easing ?? ((t) => t))(raw) : raw
  const x = lerp(a.x, z.x, u)
  // Amassa ao pousar, só depois de um salto.
  const squash = a.h ? 0.2 * Math.exp(-(f - a.at) / 5) * Math.cos((f - a.at) / 3) : 0
  if (z.roll) {
    const r = lerp(r0, r1, u)
    return { x, y: lerp(a.y, z.y, u), r, turn: still ? 0 : (x - z.x) / r, flip: 1, squash }
  }
  const h = z.h ?? 0
  const flips = Math.max(1, Math.round((z.at - a.at) / 38)) // voltas inteiras: aterra sempre de frente
  return { x, y: lerp(a.y, z.y, u) - 4 * h * u * (1 - u), r: lerp(r0, r1, inOut(raw)), turn: 0, flip: Math.cos(Math.PI * 2 * flips * raw), squash: 0 }
}

// Moeda com o € do guaxinim; o aro branco separa-a de qualquer fundo.
const Coin = ({ x, y, r, turn = 0, flip = 1, squash = 0, opacity = 1 }: P & { r: number; turn?: number; flip?: number; squash?: number; opacity?: number }) => (
  <svg viewBox="-100 -100 200 200" style={{ position: 'absolute', left: x - r, top: y - r, width: r * 2, height: r * 2, overflow: 'visible', opacity, transformOrigin: '50% 100%', transform: `scale(${1 + squash}, ${1 - squash})` }}>
    <g transform={`rotate(${(turn * 180) / Math.PI}) scale(${Math.sign(flip || 1) * Math.max(0.12, Math.abs(flip))} 1)`}>
      <circle r={100} fill="#fff" />
      <circle r={91} fill={BLUE} />
      <g transform={`scale(${flip < 0 ? -0.4 : 0.4} 0.4) translate(-1412.5 -1572.8)`}>
        <path d={MASCOT_PATHS.euro} fill="#fff" fillRule="evenodd" />
      </g>
    </g>
  </svg>
)

// --- Peças ----------------------------------------------------------------------------------------------------
const Crop = ({ name, x, y, w, h, style }: { name: string; x: number; y: number; w: number; h: number; style?: React.CSSProperties }) => (
  <div style={{ position: 'absolute', width: w, height: h, overflow: 'hidden', ...style }}>
    <Img src={staticFile(`captures/${name}.png`)} style={{ position: 'absolute', left: -x, top: -y, width: 390, height: 844 }} />
  </div>
)
const Card = ({ l, id, dip = 0, background = CARD, radius = 16, height, children }: { l: Layout; id: CardId; dip?: number; background?: string; radius?: number; height?: number; children: React.ReactNode }) => {
  const c = l.card(id)
  return (
    <div style={{ position: 'absolute', left: c.x, top: c.y, width: BOX[id].w, height: height ?? BOX[id].h, transform: `translateY(${dip}px) scale(${c.k})`, transformOrigin: '0 0', borderRadius: radius, overflow: 'hidden', background, letterSpacing: 0 }}>
      {children}
    </div>
  )
}
type Line = { at: number; text: string; size?: number }
const Title = ({ l, lines, out, size, color }: { l: Layout; lines: Line[]; out?: number; size?: number; color?: string }) => {
  const vertical = l.H > l.W
  return (
    <div style={{ position: 'absolute', color, ...(vertical ? { left: 0, right: 0, top: 160, height: 400, alignItems: 'center' } : { left: 110, top: 0, height: l.H, alignItems: 'flex-start' }), display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      {lines.map((line) => (
        <Rise key={line.text} at={line.at} out={out} size={line.size ?? size ?? (vertical ? 128 : 116)}>
          {line.text}
        </Rise>
      ))}
    </div>
  )
}
const dipAt = (f: number, hits: number[], depth = 9) => hits.reduce((sum, at) => (f < at ? sum : sum + depth * Math.exp(-(f - at) / 7) * Math.cos((f - at) / 5)), 0)

// --- As casas do mapa ----------------------------------------------------------------------------------------
const Inicio = ({ l }: { l: Layout }) => {
  const f = useCurrentFrame()
  const vertical = l.H > l.W
  const m = l.mascot
  const pop = push(f, T.say(1.5), 9, 200)
  return (
    <>
      <div style={{ position: 'absolute', left: m.x, top: m.y, transformOrigin: '58% 66%', transform: `scale(${1 + 0.05 * Math.sin(Math.min(1, pop) * Math.PI)})` }}>
        <Mascot size={m.size} frame={f / 2} cheerAt={T.say(1.5) / 2} coin={f < T.SLIP} />
      </div>
      <div style={{ position: 'absolute', ...(vertical ? { left: 0, right: 0, top: 270, display: 'flex', flexDirection: 'column', alignItems: 'center' } : { left: 940, top: 320 }) }}>
        <Rise at={-30} size={vertical ? 226 : 216}>
          Forreta?
        </Rise>
        <Rise at={T.say(1.5) - 6} size={vertical ? 140 : 134}>
          Com orgulho
        </Rise>
      </div>
    </>
  )
}

const FIELDS: [number, number, number, number][] = [[16, 240, 358, 80], [16, 320, 358, 80], [16, 400, 178, 80], [194, 400, 180, 80], [16, 480, 358, 56]] // valor, nota, categoria, conta, dia
const Registo = ({ l }: { l: Layout }) => {
  const f = useCurrentFrame()
  const down = interpolate(f, [T.PRESS - 1, T.PRESS + 3, T.PRESS + 14, T.REBOUND - 1, T.REBOUND + 3, T.REBOUND + 16], [0, 1, 0, 0, 1, 0], clamp)
  const { x, y } = BOX.registo
  const c = l.card('registo')
  const toast = push(f, T.PRESS + 8, 16, 170)
  const piece = (name: string, [px, py, w, h]: number[], style?: React.CSSProperties) => <Crop name={name} x={px} y={py} w={w} h={h} style={{ left: px - x, top: py - y, ...style }} />
  return (
    <>
      <Title l={l} size={l.H > l.W ? 122 : 112} lines={[{ at: T.say(4.36) - 4, text: 'Um café?' }, { at: T.say(5.36) - 4, text: 'Registas' }, { at: T.say(5.8) - 4, text: 'num instante' }]} />
      <Card l={l} id="registo" dip={dipAt(f, T.HITS)}>
        {piece('ordenado-registo-vazio', [x, y, 358, 423])}
        {f >= T.HITS[0] && piece('ordenado-registo-cheio', [16, 181, 358, 59])}
        {FIELDS.map((box, i) => f >= T.HITS[i] && <div key={i}>{piece('ordenado-registo-cheio', box, { opacity: interpolate(f, [T.HITS[i], T.HITS[i] + 5], [0, 1], clamp) })}</div>)}
        <div style={{ position: 'absolute', left: 16, top: 542 - y, width: 326, height: 46, borderRadius: 10, background: `rgba(0,8,50,${0.34 * down})` }} />
      </Card>
      {/* A confirmação da app, a subir por cima do fim do cartão. */}
      <div style={{ position: 'absolute', left: c.x, top: c.y + c.h - 40, width: 358, height: 50, transform: `translateY(${(1 - toast) * 90}px) scale(${c.k})`, transformOrigin: '0 0', opacity: Math.min(1, toast * 1.6), borderRadius: 14, background: '#2a2a2e', boxShadow: '0 0 0 1px rgba(255,255,255,0.12)', overflow: 'hidden' }}>
        <Crop name="ordenado-registado" x={18} y={726} w={354} h={46} style={{ left: 2, top: 2 }} />
      </div>
    </>
  )
}

const Jantar = ({ l }: { l: Layout }) => {
  const f = useCurrentFrame()
  const c = l.card('jantar')
  const v = l.H > l.W
  return (
    <>
      <Title l={l} size={v ? 128 : 108} lines={[{ at: T.say(7.02) - 4, text: 'Um jantar' }, { at: T.say(7.3) - 4, text: 'a quatro?' }]} out={T.SHARES[0] - 20} />
      <Title l={l} size={v ? 128 : 108} lines={[{ at: T.SHARES[0] - 4, text: 'Cada um,' }, { at: T.say(9), text: 'a sua parte' }]} />
      {ROWS.map((y, i) => {
        const hit = T.SHARES[i]
        return (
          <div key={y} style={{ position: 'absolute', left: c.x, top: c.y + i * 122 * c.k, width: 310, height: 108, borderRadius: 14, overflow: 'hidden', background: CARD, transform: `translateY(${dipAt(f, [hit], 12)}px) scale(${c.k})`, transformOrigin: '0 0' }}>
            <Crop name="dividir" x={40} y={y} w={310} h={108} />
            <Crop name="dividir-igual" x={40} y={y} w={310} h={108} style={{ clipPath: `circle(${ease(f, hit, hit + 26) * 330}px at 282px 29px)` }} />
          </div>
        )
      })}
    </>
  )
}

const Limite = ({ l, coin }: { l: Layout; coin: P }) => {
  const f = useCurrentFrame()
  const set = ease(f, T.LIMIT, T.LIMIT + 22)
  const c = l.card('limite')
  const o = l.origin('limite')
  const x = f < T.FILL[0] ? 32 : f >= T.FILL[1] ? 280.2 : Math.max(32, 16 + (coin.x - o.x - c.x) / c.k)
  const spent = 113.95 * Math.min(1, Math.max(0, (x - 38) / 241.7))
  const v = l.H > l.W
  const count = ease(f, T.FILL[0] - 16, T.FILL[0] + 8)
  return (
    <>
      <div style={{ position: 'absolute', color: NAVY, ...(v ? { left: 0, right: 0, top: 200, display: 'flex', flexDirection: 'column', alignItems: 'center' } : { left: 110, top: 360 }) }}>
        <Rise at={T.say(10.06) - 4} size={v ? 128 : 104}>
          Pões um limite
        </Rise>
        <div style={{ marginTop: 24, fontSize: v ? 104 : 96, color: BLUE, fontVariantNumeric: 'tabular-nums', opacity: count, transform: `translateY(${(1 - count) * 40}px)` }}>
          {eur(spent)}
          <span style={{ color: NAVY, fontSize: '0.56em' }}> de 150 €</span>
        </div>
      </div>
      <Card l={l} id="limite" dip={dipAt(f, [T.LIMIT, T.FILL[0] - 8])} height={438 + 14 * set}>
        <Crop name="ordenado-sem-limite" x={16} y={278} w={358} h={59} />
        <Crop name="ordenado-limite" x={16} y={278} w={358} h={73} style={{ opacity: interpolate(f, [T.LIMIT, T.LIMIT + 6], [0, 1], clamp) }} />
        {/* A barra só está cheia até onde a moeda já rolou. */}
        <div style={{ position: 'absolute', left: x - 16, top: 56.6, width: Math.max(0, 281 - x), height: 6.8, background: TRACK, opacity: f >= T.LIMIT ? 1 : 0 }} />
        <Crop name="ordenado-sem-limite" x={16} y={337} w={358} h={380} style={{ top: 59 + 14 * set }} />
      </Card>
    </>
  )
}

const fillAt = (f: number, i: number) => ease(f, T.CATS[i], T.CATS[i] + T.CAT_ROLL, Easing.out(Easing.cubic))
const Mes = ({ l }: { l: Layout }) => {
  const f = useCurrentFrame()
  const v = l.H > l.W
  return (
    <>
      <Title l={l} size={v ? 128 : 112} lines={[{ at: T.say(13.2) - 4, text: 'Fim do mês:' }, { at: T.say(14.26) - 4, text: 'para onde' }, { at: T.say(14.86) - 4, text: 'foi tudo' }]} />
      <Card l={l} id="mes" dip={dipAt(f, T.CATS, 5)}>
        <Crop name="ordenado-categorias" x={16} y={196} w={358} h={410} />
        {BARS.map(([y, end], i) => {
          const x = lerp(32, end, fillAt(f, i))
          return <div key={y} style={{ position: 'absolute', left: x - 16, top: y - 3.6 - 196, width: end + 1 - x, height: 7.2, background: TRACK }} />
        })}
      </Card>
    </>
  )
}

const BLOCKS = [[174, 124], [312, 150], [490, 190]] // total, liquidez, investimento: topo e altura
const Eyes = ({ l }: { l: Layout }) => {
  const f = useCurrentFrame()
  const c = l.card('tudo')
  const up = push(f, T.PEEK, 14, 120) * (1 - ease(f, T.HIDE[0] + 4, T.HIDE[0] + 16, Easing.in(Easing.quad)))
  const k = l.H > l.W ? 1 : 0.62
  const look = ease(f, T.PEEK + 26, T.PEEK + 44, inOut)
  const blink = interpolate(f, [T.PEEK + 56, T.PEEK + 60, T.PEEK + 64], [1, 0.08, 1], clamp)
  return (
    <div style={{ position: 'absolute', left: c.x + c.w * 0.7, top: c.y, transform: `translateY(${-118 * k * up}px) scale(${k})`, transformOrigin: '0 0', opacity: up > 0.01 ? 1 : 0 }}>
      {[0, 104].map((x) => (
        <div key={x} style={{ position: 'absolute', left: x, top: 0, width: 88, height: 128, borderRadius: '50%', background: '#fff', transform: `scaleY(${blink})`, overflow: 'hidden' }}>
          <div style={{ position: 'absolute', left: lerp(30, 8, look), top: lerp(38, 56, look), width: 44, height: 54, borderRadius: '50%', background: NAVY }} />
        </div>
      ))}
    </div>
  )
}
const Tudo = ({ l, coin }: { l: Layout; coin: P }) => {
  const f = useCurrentFrame()
  const c = l.card('tudo')
  const v = l.H > l.W
  const wipe = f < T.HIDE[0] ? 0 : f >= T.HIDE[1] ? 382 : Math.min(382, Math.max(0, (coin.x - l.origin('tudo').x - c.x) / c.k))
  const { x, y, w, h } = BOX.tudo
  return (
    <>
      <Title l={l} lines={[{ at: T.say(15.76) - 4, text: 'E vês tudo' }, { at: T.say(16.72) - 4, text: 'o que tens' }]} out={T.PEEK - 18} />
      <Title l={l} size={v ? 118 : 108} lines={[{ at: T.PEEK - 4, text: 'Alguém' }, { at: T.say(18.1) - 4, text: 'a espreitar?' }]} out={T.HIDE[0] - 6} />
      <Title l={l} size={v ? 190 : 150} lines={[{ at: T.HIDE[0] + 4, text: 'Escondes' }]} />
      <Eyes l={l} />
      <Card l={l} id="tudo" background="#000" radius={24} dip={dipAt(f, [T.TOTAL])}>
        {BLOCKS.map(([top, height], i) => {
          const p = push(f, T.MOVES.tudo[0] + 30 + i * 9, 17, 120)
          return <Crop key={top} name="patrimonio" x={x} y={top} w={w} h={height} style={{ top: top - y, transform: `translateY(${(1 - p) * 70}px)`, opacity: Math.min(1, p * 1.3) }} />
        })}
        <Crop name="patrimonio-privado" x={x} y={y} w={w} h={h} style={{ background: '#000', clipPath: `inset(0 ${w - wipe}px 0 0)` }} />
      </Card>
    </>
  )
}

const Tema = ({ l, coin }: { l: Layout; coin: P }) => {
  const f = useCurrentFrame()
  const o = l.origin('tema')
  const v = l.H > l.W
  const reach = Math.hypot(l.W, l.H)
  const open = f < T.NIGHT - 4 ? ease(f, T.DAY - 2, T.DAY + 26, inOut) : 1 - ease(f, T.NIGHT - 2, T.NIGHT + 26, inOut)
  const side = (light: boolean) => (
    <>
      <div style={{ position: 'absolute', left: l.pill.x - l.pill.w / 2, top: l.pill.y - l.pill.h / 2, width: l.pill.w, height: l.pill.h, borderRadius: l.pill.h, background: light ? '#d9dae2' : '#34c759' }} />
      <Card l={l} id="tema">
        <Crop name={light ? 'tema-claro' : 'tema-escuro'} x={16} y={365} w={358} h={208} />
      </Card>
      <Title l={l} size={v ? 150 : 130} color={light ? NAVY : '#fff'} lines={light ? [{ at: T.say(19.84) - 4, text: 'De dia,' }, { at: T.DAY - 4, text: 'claro' }] : [{ at: T.say(21) - 4, text: 'À noite,' }, { at: T.DARK - 4, text: 'escuro' }]} />
      {!light && f < T.NIGHT - 10 && <Title l={l} size={v ? 150 : 130} lines={[{ at: T.say(19.84) - 4, text: 'De dia,' }, { at: 99999, text: 'claro' }]} />}
    </>
  )
  return (
    <>
      {side(false)}
      {open > 0 && <div style={{ position: 'absolute', inset: 0, background: '#f2f2f7', clipPath: `circle(${open * reach}px at ${coin.x - o.x}px ${coin.y - o.y}px)` }}>{side(true)}</div>}
    </>
  )
}

const Fim = ({ l }: { l: Layout }) => {
  const f = useCurrentFrame()
  const v = l.H > l.W
  const m = l.paws
  return (
    <>
      <div style={{ position: 'absolute', left: m.x, top: m.y + 26 * hop(f, T.HOME, 20) }}>
        <Mascot size={m.size} frame={f / 2} cheerAt={f > T.LAST_WORD - 4 ? T.LAST_WORD / 2 : undefined} coin={f >= T.HOME} />
      </div>
      <div style={{ position: 'absolute', ...(v ? { left: 0, right: 0, top: 1030, display: 'flex', flexDirection: 'column', alignItems: 'center' } : { left: 850, top: 330 }) }}>
        <Rise at={T.HOME - 4} size={v ? 270 : 260}>
          Stingy
        </Rise>
        <div style={{ height: v ? 34 : 26 }} />
        <Rise at={T.TAGLINE - 4} size={v ? 72 : 70}>
          As tuas contas, ao cêntimo
        </Rise>
        <div style={{ height: 30 }} />
        <Rise at={T.LAST_WORD + 24} size={v ? 46 : 44}>
          Instala pelo browser, sem App Store
        </Rise>
      </div>
    </>
  )
}

// --- Montagem --------------------------------------------------------------------------------------------------
export const cameraAt = (f: number, l: Layout): P => {
  let at = l.origin('inicio')
  for (const [stop, [from, to]] of Object.entries(T.MOVES) as [Stop, readonly [number, number]][]) {
    const t = ease(f, from, to, inOut)
    const next = l.origin(stop)
    at = { x: lerp(at.x, next.x, t), y: lerp(at.y, next.y, t) }
  }
  return at
}

export const Moeda = ({ vertical }: { vertical: boolean }) => {
  useDisplayFont()
  const f = useCurrentFrame()
  const l = layoutOf(vertical)
  const steps = pathOf(l)
  const cam = cameraAt(f, l)
  const coin = coinAt(f, steps, l.r)
  // As outras moedas: as três partes dos amigos e as cinco categorias a seguir à Casa.
  const from = steps.find((step) => step.at === T.SPLIT)!
  const friends = [1, 2, 3].map((i) => {
    const y = BOX.jantar.y + i * 122 + 29
    return [{ at: T.SPLIT, x: from.x, y: from.y }, { at: T.SHARES[i], ...l.at('jantar', 322, y), h: 60, r: l.r * 0.82 }, { at: 99999, ...l.at('jantar', 322, y), r: l.r * 0.82, ...HOLD }] as Step[]
  })
  const edge = steps.find((step) => step.at === T.POUR)!
  const cats = BARS.slice(1).map(([y, end], i) => {
    const land = T.CATS[i + 1]
    const r = l.r * 0.62
    return [{ at: T.POUR + (i + 1) * 6, x: edge.x, y: edge.y }, { at: land, ...l.at('mes', 36, y), h: l.H * (l.W > l.H ? 0.04 : 0.18), r }, { at: land + T.CAT_ROLL, ...l.at('mes', end, y), roll: true, r, easing: Easing.out(Easing.cubic) }, { at: 99999, ...l.at('mes', end, y), r, ...HOLD }] as Step[]
  })
  const SCENES = { inicio: <Inicio l={l} />, registo: <Registo l={l} />, jantar: <Jantar l={l} />, limite: <Limite l={l} coin={coin} />, mes: <Mes l={l} />, tudo: <Tudo l={l} coin={coin} />, tema: <Tema l={l} coin={coin} />, fim: <Fim l={l} /> }
  return (
    <AbsoluteFill style={{ ...page }}>
      <div style={{ position: 'absolute', transform: `translate(${-cam.x}px, ${-cam.y}px)` }}>
        {(Object.keys(STOPS) as Stop[]).map((stop) => {
          const o = l.origin(stop)
          if (Math.abs(o.x - cam.x) >= l.W || Math.abs(o.y - cam.y) >= l.H) return null
          return (
            <div key={stop} style={{ position: 'absolute', left: o.x, top: o.y, width: l.W, height: l.H, overflow: 'hidden', background: STOPS[stop].ground, color: STOPS[stop].ink }}>
              {SCENES[stop]}
            </div>
          )
        })}
        {[...friends, ...cats].map((path, i) => f >= path[0].at && f < T.MOVES.tudo[1] && <Coin key={i} {...coinAt(f, path, l.r)} />)}
        {f >= T.SLIP && f < T.HOME && <Coin {...coin} />}
      </div>
      <Audio src={staticFile('music/moeda.wav')} />
    </AbsoluteFill>
  )
}
