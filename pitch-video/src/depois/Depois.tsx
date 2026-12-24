// Episódio 1 de "Tens um amigo assim": a conversa enche-se de "depois", até a app mandar o lembrete.
// Só vertical (TikTok): nada importante nos 370 px de baixo nem na coluna da direita.
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from 'remotion'
import { Episode } from '../episodio'
import { BEZEL, NAVY, Phone, Screen, Tap, ease, hop, inOut, lerp, push } from '../partes'
import marks from '../talao/marks.json'
import * as T from './timeline'

const FLOOR = 1500 // onde assenta a última mensagem
const GAP = 26
const SIZE = 96
const LINE = 1.08

type Item = { at: number; height: number; mine?: boolean; day?: boolean; size?: number; text: string; until?: number }
const bubble = (at: number, text: string, size = SIZE, extra: Partial<Item> = {}): Item => ({ at, text, size, height: text.split('\n').length * size * LINE + size * 0.72, ...extra })
const day = (at: number, text: string): Item => ({ at, text, height: 74, day: true })

// O texto do lembrete é o que a app escreve (src/lib/contactMessage.js), com os dados da conta de demonstração.
const REMINDER = 'Olá Miguel! Ficou\npendente 27,50 € (Uber\npara casa, Sushi com a\nmalta). Podes enviar\nquando puderes? Obrigado!'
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

// Ficha do Miguel na app: primeiro o saldo, depois a folha "Mais opções", onde está o lembrete.
const BALANCE = marks.saldo
const SHEET = marks.folha
const App = () => {
  const f = useCurrentFrame()
  const k = 2.2
  const enter = push(f, T.APP, 17, 85)
  const leave = ease(f, T.BACK, T.BACK + 26, inOut)
  const sheet = ease(f, T.TO_BUTTON.from + 4, T.TO_BUTTON.to)
  const y = 60 + (1 - enter) * 1900 + leave * 2700
  const pop = hop(f, T.AMOUNT, 40)
  return (
    <Phone x={(1080 - (390 + BEZEL * 2) * k) / 2} y={y} k={k}>
      <Screen name="miguel-ficha" />
      {/* O cartão do saldo salta quando se diz "quanto falta". */}
      <div style={{ position: 'absolute', left: BALANCE.x, top: BALANCE.y, width: BALANCE.width, height: BALANCE.height, borderRadius: 22, overflow: 'hidden', transform: `scale(${1 + 0.08 * pop})` }}>
        <Img src={staticFile('captures/miguel-ficha.png')} style={{ position: 'absolute', width: 390, height: 844, left: -BALANCE.x, top: -BALANCE.y }} />
      </div>
      <Tap at={T.TO_BUTTON.from} box={marks.mais} />
      {/* A página escurece por trás; a faixa de cima já vem desfocada na captura. */}
      <div style={{ position: 'absolute', inset: 0, background: '#000', opacity: 0.6 * sheet }} />
      <div style={{ position: 'absolute', left: 0, top: 0, width: 390, height: SHEET.y, overflow: 'hidden', opacity: sheet }}>
        <Screen name="miguel-opcoes" />
      </div>
      <div style={{ position: 'absolute', left: 0, top: SHEET.y, width: 390, height: SHEET.height, overflow: 'hidden', borderRadius: '32px 32px 0 0', transform: `translateY(${(1 - sheet) * SHEET.height}px)` }}>
        <Img src={staticFile('captures/miguel-opcoes.png')} style={{ position: 'absolute', width: 390, height: 844, left: 0, top: -SHEET.y }} />
      </div>
      <Tap at={T.TAP} box={marks.whatsapp} />
    </Phone>
  )
}

export const Depois = ({ sound = true }: { sound?: boolean }) => {
  const f = useCurrentFrame()
  return (
    <Episode name="depois" titleOut={T.LATERS[1]} end={T.END} tagline={T.TAGLINE} sound={sound}>
      <AbsoluteFill style={{ opacity: 1 - ease(f, T.APP + 6, T.APP + 24) + ease(f, T.BACK, T.BACK + 14) }}>
        <Chat />
      </AbsoluteFill>
      {f >= T.APP && f < T.BACK + 28 && <App />}
    </Episode>
  )
}
