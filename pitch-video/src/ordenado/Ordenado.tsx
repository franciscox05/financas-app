import { Audio, staticFile, useCurrentFrame } from 'remotion'
import { Mascot } from '../Mascot'
import { Paper, Ring, Titles } from '../talao/Paper'
import { BEZEL } from '../talao/textures'
import marks from './marks.json'
import * as T from './timeline'
import { DUE, PHONE, cameraAt, createWorld, layoutOf, type Captures, type Layout } from './world'

const CAPTURES: Record<keyof Captures, string> = {
  empty: 'ordenado-registo-vazio',
  filled: 'ordenado-registo-cheio',
  saved: 'ordenado-registado',
  due: 'ordenado-recorrente',
  noLimit: 'ordenado-sem-limite',
  limit: 'ordenado-limite',
  search: 'ordenado-pesquisa-vazia',
  typing: 'ordenado-pesquisa-cafe',
  found: 'ordenado-pesquisa',
  categories: 'ordenado-categorias',
}

export const Ordenado = ({ vertical, sound = true }: { vertical: boolean; sound?: boolean }) => {
  const L = layoutOf(vertical)
  return (
    <Paper captures={CAPTURES} vertical={vertical} create={createWorld}>
      <Taps L={L} />
      <End L={L} vertical={vertical} />
      <Titles titles={T.TITLES} vertical={vertical} />
      {sound && <Audio src={staticFile('music/ordenado.wav')} />}
    </Paper>
  )
}

const onScreen = (frame: number, L: Layout, p: { x: number; y: number }) => {
  const cam = cameraAt(frame, L)
  return { x: p.x - cam.x + L.W / 2, y: p.y - cam.y + L.H / 2 }
}

// Toques em "Registar" e em "Lançar".
const Taps = ({ L }: { L: Layout }) => {
  const frame = useCurrentFrame()
  const ring = (at: number, box: { width: number; height: number }, k: number, p: { x: number; y: number }) => {
    const s = onScreen(frame, L, p)
    return <Ring at={at} x={s.x} y={s.y} w={box.width * k * L.q} h={box.height * k * L.q} radius={12 * k * L.q} />
  }
  const card = marks.recorrente
  return (
    <>
      {ring(T.TAP, marks.registar, PHONE.k, L.at(1, (marks.registar.x - 195) * PHONE.k, PHONE.top + (BEZEL + marks.registar.y) * PHONE.k))}
      {ring(T.LAUNCH, marks.lancar, DUE.k, L.at(2, (marks.lancar.x - card.x - card.width / 2) * DUE.k, DUE.y + (marks.lancar.y - card.y - card.height / 2) * DUE.k))}
    </>
  )
}

const End = ({ L, vertical }: { L: Layout; vertical: boolean }) => {
  const frame = useCurrentFrame()
  if (frame < T.TO_END.from) return null
  const size = vertical ? 700 : 640
  const s = L.stations[6]
  const p = onScreen(frame, L, { x: s.x + (vertical ? 540 : 440) - size / 2, y: s.y + (vertical ? 560 : 540) - size / 2 })
  return (
    <div style={{ position: 'absolute', left: p.x, top: p.y }}>
      <Mascot size={size} frame={(frame - T.TO_END.from) / 2} cheerAt={(T.UNROLL.to - T.TO_END.from) / 2} />
    </div>
  )
}
