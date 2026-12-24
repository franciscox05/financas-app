// Vídeo demonstrativo: o percurso real da app, passo a passo, com legendas por capítulo. O telemóvel é maior do
// que o quadro e desliza para o toque seguinte ficar sempre à vista (rever com npm run check:demo).
// Os ecrãs e os toques vêm de capture-demo.mjs (demo-steps.json).
import { AbsoluteFill, Audio, Easing, Img, interpolate, staticFile, useCurrentFrame } from 'remotion'
import { Mascot } from './Mascot'
import { CROP, StatusBar } from './Phone'
import { TAP_LEAD, TapMark } from './Tap'
import steps from './demo-steps.json'
import { Rise, ease, inOut, lerp, page, push, useDisplayFont } from './partes'
import { BLUE, NAVY, SOFT, clamp, easeOut } from './theme'

const FPS_ = 30 // os tempos contam-se a 30 por segundo; a composição corre a 60 (`f` anda de meio em meio)
const INTRO = 3 * FPS_
const OUTRO = 4 * FPS_

const CHAPTERS = {
  registar: ['Regista o gasto', 'Valor, nota, categoria, conta e dia'],
  dividir: ['Divide com amigos', 'Escolhe quem foi e divide por igual'],
  confirmar: ['A Rita confirma', 'O pedido chega ao telemóvel dela'],
  receber: ['Quando devolvem', 'A app mostra o que fica pago'],
  reembolso: ['Reembolsos', 'Desce o gasto, não conta como ganho'],
  balanco: ['Vê o teu mês', 'Ganhos, gastos e categorias'],
  patrimonio: ['O teu património', 'Um toque esconde todos os valores'],
} as const
const ORDER = Object.keys(CHAPTERS) as (keyof typeof CHAPTERS)[]

let at = INTRO
const TIMED = steps.map((step) => {
  const from = at
  at += Math.round(step.hold * FPS_)
  return { ...step, from, to: at }
})
const END = at
export const DEMO_DURATION = (END + OUTRO) * 2
// Instante do toque (com o som): pouco antes de o ecrã seguinte entrar.
const tapAt = (s: { to: number }) => s.to - 4
const STARTS = ORDER.map((id) => TIMED.find((s) => s.chapter === id)!.from)

// --- Passagens entre ecrãs, por número do passo que entra (os outros aparecem em fundido) ------------------------
// `x`: a página entra pela direita (1) ou pela esquerda (-1). `y`: a página rola, em px da captura.
const CONTENT = [92, 793] // entre o cabeçalho e os separadores da app
const MOVES: Record<number, { x?: number; y?: number; sheet?: 'abre' | 'fecha' }> = {
  29: { y: 701 },
  31: { x: 1 },
  36: { x: 1 },
  37: { sheet: 'abre' },
  39: { sheet: 'fecha' },
  41: { x: -1 },
  65: { x: 1 },
  66: { y: 520 },
  67: { x: 1 },
}
const MOVE_T = 15
const drawer = Easing.bezier(0.32, 0.72, 0, 1)

// --- Enquadramento ------------------------------------------------------------------------------------------------
// Para onde olhar enquanto não há toque (px da captura); nos passos com toque, manda o toque.
const LOOK: Record<number, number> = { 26: 400, 28: 690, 29: 360, 30: 300, 32: 380, 34: 430, 37: 300, 39: 360, 40: 360, 62: 540, 64: 690, 65: 330, 66: 640, 67: 300, 68: 300 }
const people = TIMED.flatMap((s, i) => (i === 0 || s.who !== TIMED[i - 1].who ? [i] : [])) // cada um tem o seu telemóvel
const PAN_T = 20

export const frameOf = (vertical: boolean) => {
  const k = vertical ? 2.12 : 1.75
  const bezel = 390 * k * 0.032
  const height = (928 - CROP) * k + bezel * 2
  const [H, top, bottom] = vertical ? [1920, 440, 1700] : [1080, 90, 990]
  return { k, bezel, height, H, top, max: height + top - bottom, comfort: vertical ? [840, 1330] : [330, 760], left: vertical ? 540 - 195 * k - bezel : 1110, width: 390 * k + bezel * 2 }
}
type Frame = ReturnType<typeof frameOf>
// Altura no quadro de um ponto da captura.
const yOf = (y: number, pan: number, l: Frame) => l.top + l.bezel + (50 - CROP + y) * l.k - pan

// O telemóvel só anda quando o ponto a ver sai da zona de conforto, e só o preciso para lá voltar.
const keysOf = (person: number, l: Frame) => {
  const [first, last] = [people[person], (people[person + 1] ?? TIMED.length) - 1]
  let pan = 0
  const keys: { at: number; pan: number }[] = []
  const see = (when: number, y: number) => {
    const now = yOf(y, pan, l)
    const next = Math.min(l.max, Math.max(0, pan + Math.max(0, now - l.comfort[1]) - Math.max(0, l.comfort[0] - now)))
    if (keys.length === 0 || Math.abs(next - pan) > 24) keys.push({ at: when, pan: (pan = next) })
  }
  for (let i = first; i <= last; i++) {
    const s = TIMED[i]
    if (LOOK[i] !== undefined) see(s.from, LOOK[i])
    if (s.tap) see(Math.max(s.from, tapAt(s) - PAN_T - TAP_LEAD), s.tap.y)
  }
  return keys
}
const panAt = (f: number, person: number, l: Frame) => {
  const keys = keysOf(person, l)
  return keys.slice(1).reduce((sum, key, i) => sum + (key.pan - keys[i].pan) * ease(f, key.at, key.at + PAN_T, inOut), keys[0].pan)
}
// Toques fora do quadro ou por baixo da legenda, para o check-demo.ts.
export const hiddenTaps = (vertical: boolean) => {
  const l = frameOf(vertical)
  return TIMED.flatMap((s, i) => {
    if (!s.tap) return []
    const pan = panAt(tapAt(s) - 2, people.findLastIndex((p) => i >= p), l)
    const [y0, y1] = [yOf(s.tap.y - s.tap.h / 2, pan, l), yOf(s.tap.y + s.tap.h / 2, pan, l)]
    return y0 < (vertical ? 480 : 30) || y1 > l.H - (vertical ? 300 : 30) ? [`passo ${i}: ${Math.round(y0)}-${Math.round(y1)}`] : []
  })
}

const full: React.CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%' }
const Shot = ({ src, style }: { src: string; style?: React.CSSProperties }) => <Img src={staticFile(src)} style={{ ...full, ...style }} />
// Uma faixa da captura que se mexe dentro da sua janela.
const Band = ({ src, from, to, x = 0, y = 0, k }: { src: string; from: number; to: number; x?: number; y?: number; k: number }) => (
  <div style={{ position: 'absolute', left: 0, right: 0, top: from * k, height: (to - from) * k, overflow: 'hidden' }}>
    <Img src={staticFile(src)} style={{ position: 'absolute', left: 0, top: -from * k, width: 390 * k, height: 844 * k, transform: `translate(${x * k}px, ${y * k}px)`, clipPath: `inset(${from * k}px 0 ${(844 - to) * k}px 0)` }} />
  </div>
)

const Screens = ({ index, f, k }: { index: number; f: number; k: number }) => {
  const step = TIMED[index]
  const before = people.includes(index) ? undefined : TIMED[index - 1]
  const move = MOVES[index]
  const p = move ? ease(f, step.from, step.from + MOVE_T, drawer) : step.fade ? ease(f, step.from, step.from + 7, easeOut) : 1
  if (!before || p >= 1) return <Shot src={step.src} />
  const [top, bottom] = CONTENT
  if (move?.sheet) {
    const [page_, sheet, open] = move.sheet === 'abre' ? [before.src, step.src, p] : [step.src, before.src, 1 - p]
    return (
      <>
        <Shot src={page_} />
        <div style={{ ...full, background: '#000', opacity: 0.55 * open }} />
        <div style={{ ...full, transform: `translateY(${(1 - open) * 100}%)`, clipPath: `inset(${100 * k}px 0 0 0 round ${14 * k}px)` }}>
          <Shot src={sheet} />
        </div>
      </>
    )
  }
  if (move) {
    const [dx, dy] = [(move.x ?? 0) * 390, move.y ?? 0]
    return (
      <>
        <Shot src={step.src} />
        <div style={{ position: 'absolute', left: 0, right: 0, top: top * k, height: (bottom - top) * k, background: '#000' }} />
        <Band src={before.src} from={top} to={bottom} x={-dx * p} y={-dy * p} k={k} />
        <Band src={step.src} from={top} to={bottom} x={dx * (1 - p)} y={dy * (1 - p)} k={k} />
      </>
    )
  }
  return (
    <>
      <Shot src={before.src} />
      <Shot src={step.src} style={{ opacity: p }} />
    </>
  )
}

const Phone = ({ person, f, l, shift, vertical }: { person: number; f: number; l: Frame; shift: number; vertical: boolean }) => {
  const last = (people[person + 1] ?? TIMED.length) - 1
  const index = Math.min(last, Math.max(people[person], TIMED.findLastIndex((s) => f >= s.from)))
  const { k, bezel } = l
  const w = 390 * k
  const pan = panAt(Math.min(f, TIMED[last].to), person, l)
  return (
    <div
      style={{
        position: 'absolute',
        left: l.left,
        top: l.top,
        padding: bezel,
        borderRadius: w * 0.16,
        background: '#05060c',
        boxShadow: `0 0 0 ${1.5 * k}px #2b3352`,
        transform: `translate(${vertical ? shift * 1080 : 0}px, ${(vertical ? 0 : shift * 2000) - pan}px)`,
      }}
    >
      <div style={{ position: 'relative', width: w, height: (928 - CROP) * k, borderRadius: w * 0.13, overflow: 'hidden', background: '#121214', letterSpacing: 0 }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: (50 - CROP) * k, height: 844 * k, overflow: 'hidden' }}>
          <Screens index={index} f={f} k={k} />
          {/* O toque acaba de abrir já no ecrã seguinte, como o dedo a sair. */}
          {TIMED.map((s, i) => s.tap && i >= people[person] && i <= last && <TapMark key={i} t={f - tapAt(s)} target={s.tap} k={k} lead={Math.min(TAP_LEAD, tapAt(s) - s.from)} />)}
        </div>
        <StatusBar k={k} color="#121214" ink="#fff" />
        <div style={{ position: 'absolute', bottom: 8 * k, left: '50%', width: 134 * k, height: 5 * k, marginLeft: -67 * k, borderRadius: 99, background: '#fff' }} />
        <div style={{ position: 'absolute', top: w * 0.026, left: '50%', width: w * 0.3, height: w * 0.086, marginLeft: -w * 0.15, borderRadius: 99, background: '#000' }} />
      </div>
    </div>
  )
}

const Walkthrough = ({ vertical }: { vertical: boolean }) => {
  const f = useCurrentFrame() / 2
  const l = frameOf(vertical)
  if (f < INTRO - 12 || f > END + 14) return null
  // Sobe na abertura e volta a descer no fecho.
  const rise = 1 - push(f, INTRO - 10, 22, 60) + ease(f, END - 16, END + 3, Easing.in(Easing.cubic))
  return (
    <>
      <AbsoluteFill style={vertical ? { maskImage: 'linear-gradient(transparent 400px, #000 440px)' } : undefined}>
        <div style={{ position: 'absolute', inset: 0, transform: `translateY(${rise * 1550}px)` }}>
          {people.map((first, person) => {
            const from = TIMED[first].from
            const next = people[person + 1] === undefined ? 99999 : TIMED[people[person + 1]].from
            if (f < from - (person ? 0 : 99) || f > next + 20) return null
            // A Rita entra por um lado e a Sofia volta pelo mesmo sítio por onde saiu.
            const enter = person === 0 ? 0 : (1 - ease(f, from, from + 20, inOut)) * (person === 1 ? 1 : -1)
            const leave = ease(f, next, next + 20, inOut) * (person === 0 ? -1 : 1)
            return <Phone key={person} person={person} f={f} l={l} shift={enter + leave} vertical={vertical} />
          })}
        </div>
      </AbsoluteFill>
      {ORDER.map((id, i) => {
        const out = STARTS[i + 1] ?? END - 4
        if (f < STARTS[i] - 2 || f > out + 2) return null
        const line = { at: STARTS[i] * 2, out: out * 2 - 14 }
        return (
          <div key={id} style={{ position: 'absolute', display: 'flex', flexDirection: 'column', ...(vertical ? { left: 0, right: 0, top: 120, alignItems: 'center' } : { left: 110, top: 400 }) }}>
            <Rise {...line} size={vertical ? 102 : 104}>
              {CHAPTERS[id][0]}
            </Rise>
            <div style={{ height: vertical ? 16 : 22 }} />
            <div style={{ color: SOFT }}>
              <Rise {...line} at={line.at + 8} size={vertical ? 46 : 44}>
                {CHAPTERS[id][1]}
              </Rise>
            </div>
          </div>
        )
      })}
      <div style={{ position: 'absolute', display: 'flex', gap: 12, opacity: ease(f, INTRO, INTRO + 12) * (1 - ease(f, END - 12, END)), ...(vertical ? { left: 0, right: 0, top: 348, justifyContent: 'center' } : { left: 114, top: 634 }) }}>
        {ORDER.map((id, i) => {
          const fill = interpolate(f, [STARTS[i], STARTS[i + 1] ?? END], [0, 1], clamp)
          return (
            <div key={id} style={{ width: 72, height: 8, borderRadius: 9, background: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
              <div style={{ width: '100%', height: '100%', borderRadius: 9, background: BLUE, transform: `translateX(${(fill - 1) * 100}%)` }} />
            </div>
          )
        })}
      </div>
    </>
  )
}

// Abertura e fecho: o guaxinim com o título ao lado (16:9) ou por baixo (9:16).
const Card = ({ vertical, from, to, lines }: { vertical: boolean; from: number; to?: number; lines: [string, number, number][] }) => {
  const frame = useCurrentFrame()
  if (frame < from || (to !== undefined && frame > to + 24)) return null
  const enter = from ? push(frame, from, 15, 110) : 1
  const leave = to === undefined ? 0 : ease(frame, to, to + 24, Easing.in(Easing.cubic))
  const size = vertical ? 1000 : 860
  return (
    <AbsoluteFill style={{ transform: `translateY(${-leave * 100}%)` }}>
      <div style={{ position: 'absolute', left: vertical ? 40 : 10, top: vertical ? 170 : 120, transform: `translateY(${(1 - enter) * lerp(300, 0, enter)}px)`, opacity: Math.min(1, enter * 2) }}>
        <Mascot size={size} frame={(frame - from) / 2} cheerAt={18} />
      </div>
      <div style={{ position: 'absolute', display: 'flex', flexDirection: 'column', gap: 26, ...(vertical ? { left: 0, right: 0, top: 1060, alignItems: 'center' } : { left: 850, top: 0, bottom: 0, justifyContent: 'center' }) }}>
        {lines.map(([text, fontSize, delay]) => (
          <Rise key={text} at={from + delay} size={fontSize}>
            {text}
          </Rise>
        ))}
      </div>
    </AbsoluteFill>
  )
}

export const Demo = ({ vertical }: { vertical: boolean }) => {
  useDisplayFont()
  return (
    <AbsoluteFill style={{ ...page, background: NAVY, color: '#fff', overflow: 'hidden' }}>
      <Card vertical={vertical} from={0} to={INTRO * 2 - 24} lines={[['Como funciona', vertical ? 138 : 126, -30], ['a Stingy', vertical ? 138 : 126, -30]]} />
      <Walkthrough vertical={vertical} />
      <Card vertical={vertical} from={END * 2 + 4} lines={[['Stingy', vertical ? 270 : 260, 8], ['Instala pelo browser,', vertical ? 72 : 70, 76], ['sem App Store', vertical ? 72 : 70, 88]]} />
      {/* As duas faixas saem de demo-audio.mjs. */}
      <Audio src={staticFile('music/demo-musica.wav')} />
      <Audio src={staticFile('music/demo-efeitos.wav')} />
    </AbsoluteFill>
  )
}
