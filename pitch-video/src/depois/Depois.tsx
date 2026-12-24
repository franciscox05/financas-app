// Episódio 1 de "Tens um amigo assim": a conversa enche-se de "depois", até a app mandar o lembrete.
// Só vertical (TikTok): nada importante nos 370 px de baixo nem na coluna da direita.
import { AbsoluteFill, Audio, Img, interpolate, staticFile, useCurrentFrame } from 'remotion'
import { BEZEL, BLUE, End, NAVY, Phone, Rise, Screen, Tap, clamp, ease, hop, inOut, lerp, page, push, useDisplayFont } from '../partes'
import * as T from './timeline'

const FLOOR = 1500 // onde assenta a última mensagem
const GAP = 26
const SIZE = 96
const LINE = 1.08

type Item = { at: number; height: number; mine?: boolean; day?: boolean; size?: number; text: string; until?: number }
const bubble = (at: number, text: string, size = SIZE, extra: Partial<Item> = {}): Item => ({ at, text, size, height: text.split('\n').length * size * LINE + size * 0.72, ...extra })
const day = (at: number, text: string): Item => ({ at, text, height: 74, day: true })

// O texto do lembrete é o que a app escreve (src/lib/contactMessage.js), com os dados da conta de demonstração.
const REMINDER = 'Olá Miguel! Ficou\npendente 27,50 € (Sushi\ncom a malta). Podes enviar\nquando puderes? Obrigado!'
const ITEMS: Item[] = [
  day(-60, 'Sexta'),
  bubble(-60, '...', SIZE, { until: T.LATERS[0] - 12 }),
  bubble(T.LATERS[0], 'Depois dou-te.'),
  bubble(T.LATERS[1], 'Depois do jantar.'),
  day(T.LATERS[2] - 14, 'Sábado'),
  bubble(T.LATERS[2], 'Depois do fim\nde semana.'),
  day(T.LATERS[3] - 14, 'Agosto'),
  bubble(T.LATERS[3], 'Depois das férias.'),
  bubble(T.TYPING, '...', SIZE, { until: T.APP + 20 }),
  bubble(T.REPLY, REMINDER, 64, { mine: true }),
  bubble(T.PAID, 'Já te enviei!'),
]

const Chat = () => {
  const f = useCurrentFrame()
  const shown = (item: Item) => push(f, item.at, 15, 150) * (item.until ? 1 - ease(f, item.until, item.until + 14) : 1)
  let y = FLOOR
  const rows = ITEMS.map((item) => ({ item, t: shown(item) }))
    .reverse()
    .map(({ item, t }) => {
      y -= (item.height + GAP) * t
      return { item, t, y }
    })
  return (
    <>
      {rows.map(({ item, t, y: top }) => {
        if (t < 0.01 || top < -item.height - 60) return null
        if (item.day)
          return (
            <div key={item.text} style={{ position: 'absolute', left: 84, top, height: item.height, lineHeight: `${item.height}px`, fontSize: 50, letterSpacing: '-0.02em', opacity: Math.min(1, t) }}>
              {item.text}
            </div>
          )
        return (
          <div
            key={item.at}
            style={{ position: 'absolute', top, height: item.height, ...(item.mine ? { right: 84 } : { left: 84 }), boxSizing: 'border-box', padding: `${item.size! * 0.36}px ${item.size! * 0.5}px`, borderRadius: 56, [item.mine ? 'borderBottomRightRadius' : 'borderBottomLeftRadius']: 12, background: item.mine ? NAVY : '#fff', color: item.mine ? '#fff' : NAVY, fontSize: item.size, lineHeight: LINE, whiteSpace: 'pre', transform: `scale(${lerp(0.5, 1, t)})`, transformOrigin: item.mine ? '100% 100%' : '0 100%', opacity: Math.min(1, t * 2.5) }}
          >
            {item.until ? <Dots /> : item.text}
          </div>
        )
      })}
    </>
  )
}

const Dots = () => {
  const f = useCurrentFrame()
  return (
    <div style={{ display: 'flex', gap: 20, alignItems: 'center', height: SIZE * LINE }}>
      {[0, 1, 2].map((i) => (
        <div key={i} style={{ width: 28, height: 28, borderRadius: 14, background: NAVY, transform: `translateY(${-13 * Math.max(0, Math.sin((f - i * 8) / 6.5))}px)` }} />
      ))}
    </div>
  )
}

// Ficha do Miguel na app: primeiro o saldo, depois o botão de lembrar.
const BALANCE = { x: 16, y: 425, width: 358, height: 200 }
const REMIND = { x: 16, y: 733, width: 288, height: 44 }
const App = () => {
  const f = useCurrentFrame()
  const k = 2.2
  const enter = push(f, T.APP, 17, 85)
  const leave = ease(f, T.BACK, T.BACK + 26, inOut)
  const scroll = ease(f, T.TO_BUTTON.from, T.TO_BUTTON.to, inOut)
  const y = lerp(60, -620, scroll) + (1 - enter) * 1900 + leave * 2700
  const pop = hop(f, T.AMOUNT, 40)
  return (
    <Phone x={(1080 - (390 + BEZEL * 2) * k) / 2} y={y} k={k}>
      <Screen name="miguel" />
      {/* O cartão do saldo salta quando se diz "quanto falta". */}
      <div style={{ position: 'absolute', left: BALANCE.x, top: BALANCE.y, width: BALANCE.width, height: BALANCE.height, borderRadius: 22, overflow: 'hidden', transform: `scale(${1 + 0.08 * pop})` }}>
        <Img src={staticFile('captures/miguel.png')} style={{ position: 'absolute', width: 390, height: 844, left: -BALANCE.x, top: -BALANCE.y }} />
      </div>
      <Tap at={T.TAP} box={REMIND} />
    </Phone>
  )
}

export const Depois = ({ sound = true }: { sound?: boolean }) => {
  useDisplayFont()
  const f = useCurrentFrame()
  const title = 1 - ease(f, T.LATERS[1] - 10, T.LATERS[1] + 8)
  const wipe = ease(f, T.END, T.END + 34, inOut)
  return (
    <AbsoluteFill style={{ ...page, background: BLUE }}>
      <AbsoluteFill style={{ opacity: 1 - ease(f, T.APP + 6, T.APP + 24) + ease(f, T.BACK, T.BACK + 14) }}>
        <Chat />
      </AbsoluteFill>
      <div style={{ position: 'absolute', left: 84, top: 300, opacity: title, transform: `translateY(${(1 - title) * -120}px)` }}>
        <Rise at={-40} size={138}>
          Tens um
        </Rise>
        <Rise at={-40} size={138}>
          amigo assim?
        </Rise>
      </div>
      {f >= T.APP && f < T.BACK + 28 && <App />}
      {f >= T.END && (
        <AbsoluteFill style={{ background: NAVY, transform: `translateY(${interpolate(wipe, [0, 1], [100, 0], clamp)}%)` }}>
          <End at={T.END + 8} tagline={T.TAGLINE} vertical />
        </AbsoluteFill>
      )}
      {sound && <Audio src={staticFile('music/depois.wav')} />}
    </AbsoluteFill>
  )
}
