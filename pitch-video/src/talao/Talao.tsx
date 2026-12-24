import { Audio, interpolate, staticFile, useCurrentFrame } from 'remotion'
import rita from '../duas/marks.json'
import { Mascot } from '../Mascot'
import { Paper, Ring, Titles, clamp, rise } from './Paper'
import { BEZEL, ROW } from './textures'
import marks from './marks.json'
import * as T from './timeline'
import { cameraAt, createWorld, layoutOf, type Captures, type Layout } from './world'

const CAPTURES: Record<keyof Captures, string> = {
  pending: 'duas-rita-antes-lista',
  accepted: 'duas-rita-lista',
  pays: 'talao-devolveu',
  list: 'amigos-quites',
  balance: 'talao-balanco',
}
export const Talao = ({ vertical, sound = true }: { vertical: boolean; sound?: boolean }) => {
  const L = layoutOf(vertical)
  return (
    <Paper captures={CAPTURES} vertical={vertical} create={createWorld}>
      <Tap L={L} />
      <Highlight L={L} vertical={vertical} />
      <End L={L} vertical={vertical} />
      <Titles titles={T.TITLES} vertical={vertical} />
      {sound && <Audio src={staticFile('music/talao.wav')} />}
    </Paper>
  )
}

const screenPoint = (frame: number, L: Layout, x: number, y: number) => {
  const cam = cameraAt(frame, L)
  return { x: (x - cam.x) * cam.zoom + L.W / 2, y: (y - cam.y) * cam.zoom + L.H / 2 }
}

// Toque no "Aceitar".
const Tap = ({ L }: { L: Layout }) => {
  const frame = useCurrentFrame()
  const { k, top, x } = L.phone
  const box = rita['rita-antes-lista']
  const s = L.stations[1]
  const p = screenPoint(frame, L, s.x + x + (box.x - 195) * k, s.y + top + (BEZEL + box.y) * k)
  return <Ring at={T.TAP} x={p.x} y={p.y} w={box.width * k} h={box.height * k} radius={12 * k} />
}

// Contorno azul que aponta o resultado: o sushi aceite e, depois, o Miguel quites.
const Highlight = ({ L, vertical }: { L: Layout; vertical: boolean }) => {
  const frame = useCurrentFrame()
  const accepted = T.TAP + 22
  if (frame >= accepted && frame <= T.TO_MIGUEL.to) {
    const { k, top, x } = L.phone
    const s = L.stations[1]
    const p = screenPoint(frame, L, s.x + x + (ROW.x - 195) * k, s.y + top + (BEZEL + ROW.y) * k)
    return <Outline x={p.x - 8} y={p.y - 6} w={ROW.w * k + 16} h={rita['rita-linha'].height * k + 6} from={accepted} />
  }
  const from = T.LIST + 30
  if (frame < from || frame > T.TO_MONTH.to) return null
  const w = vertical ? 860 : 720
  const k = w / marks.amigos.width
  const h = marks.amigos.height * k
  const s = L.stations[2]
  const p = screenPoint(frame, L, s.x + (vertical ? 540 : 1390) - w / 2, s.y + (vertical ? 1240 : 765) - h / 2 + (marks.quites.y - marks.amigos.y) * k)
  return <Outline x={p.x - 12} y={p.y - 2} w={w + 24} h={marks.quites.height * k + 4} from={from} />
}

const Outline = ({ x, y, w, h, from }: { x: number; y: number; w: number; h: number; from: number }) => {
  const t = interpolate(useCurrentFrame(), [from, from + 20], [0, 1], { ...clamp, easing: rise })
  return <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, boxSizing: 'border-box', border: '5px solid #2f6bff', borderRadius: 28, opacity: t, transform: `scale(${1.05 - 0.05 * t})` }} />
}

const End = ({ L, vertical }: { L: Layout; vertical: boolean }) => {
  const frame = useCurrentFrame()
  if (frame < T.TO_END.from) return null
  const size = vertical ? 700 : 640
  const s = L.stations[4]
  const p = screenPoint(frame, L, s.x + (vertical ? 540 : 440) - size / 2, s.y + (vertical ? 560 : 540) - size / 2)
  return (
    <div style={{ position: 'absolute', left: p.x, top: p.y }}>
      <Mascot size={size} frame={(frame - T.TO_END.from) / 2} cheerAt={(T.UNROLL.to - T.TO_END.from) / 2} />
    </div>
  )
}
