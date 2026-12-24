import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AbsoluteFill, Audio, Easing, cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from 'remotion'
import marks from '../marks.json'
import { Mascot } from '../Mascot'
import { BEZEL, DISPLAY, MONO, ROW } from './textures'
import * as T from './timeline'
import { NAVY, cameraAt, createWorld, layoutOf, type Captures, type Layout } from './world'

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
const rise = Easing.bezier(0.16, 1, 0.3, 1)

const FONTS: [string, string, string][] = [
  [DISPLAY, 'BricolageGrotesque-Bold.ttf', '700'],
  [MONO, 'JetBrainsMono-Regular.ttf', '400'],
  [MONO, 'JetBrainsMono-Bold.ttf', '700'],
]
const CAPTURES: Record<keyof Captures, string> = {
  pending: 'rita-sofia',
  accepted: 'rita-sofia-aceite',
  pays: 'devolveu',
  list: 'amigos-quites',
  balance: 'balanco',
}
const loadAll = async () => {
  await Promise.all(
    FONTS.map(async ([family, file, weight]) => {
      document.fonts.add(await new FontFace(family, `url(${staticFile(`fonts/${file}`)})`, { weight }).load())
    }),
  )
  const entries = await Promise.all(
    Object.entries(CAPTURES).map(async ([key, name]) => {
      const img = new Image()
      img.src = staticFile(`captures/${name}.png`)
      await img.decode()
      return [key, img] as const
    }),
  )
  return Object.fromEntries(entries) as Captures
}

export const Talao = ({ vertical, sound = true }: { vertical: boolean; sound?: boolean }) => {
  const frame = useCurrentFrame()
  const L = layoutOf(vertical)
  const canvas = useRef<HTMLCanvasElement>(null)
  const world = useRef<ReturnType<typeof createWorld> | null>(null)
  const [ready, setReady] = useState(false)
  const [handle] = useState(() => delayRender('fontes e capturas', { timeoutInMilliseconds: 60000 }))

  useEffect(() => {
    let live = true
    loadAll()
      .then((shots) => {
        if (!live || !canvas.current) return
        world.current = createWorld(canvas.current, vertical, shots)
        setReady(true)
      })
      .catch(cancelRender)
    return () => {
      live = false
      world.current?.dispose()
    }
  }, [vertical])

  useLayoutEffect(() => {
    if (!ready) return
    world.current?.render(frame)
    continueRender(handle)
  }, [frame, ready, handle])

  return (
    <AbsoluteFill style={{ background: NAVY, color: '#fff', fontFamily: `"${DISPLAY}"` }}>
      <canvas ref={canvas} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
      <Tap L={L} />
      <Highlight L={L} vertical={vertical} />
      <End L={L} vertical={vertical} />
      <Titles vertical={vertical} />
      {sound && <Audio src={staticFile('music/talao.wav')} />}
    </AbsoluteFill>
  )
}

const Titles = ({ vertical }: { vertical: boolean }) => {
  const frame = useCurrentFrame()
  return (
    <>
      {T.TITLES.map((title, n) => {
        if (frame < title.lines[0].at - 1 || frame > title.out + 14) return null
        const gone = interpolate(frame, [title.out, title.out + 14], [0, 1], { ...clamp, easing: Easing.in(Easing.quad) })
        // Em 16:9 o segundo título fica por cima do talão, que ocupa a largura toda; os outros, à esquerda.
        const box: React.CSSProperties = vertical ? { left: 84, right: 84, top: 190 } : n === 1 ? { left: 100, top: 110 } : { left: 110, top: 0, bottom: 0, maxWidth: 860, display: 'flex', flexDirection: 'column', justifyContent: 'center' }
        return (
          <div key={title.out} style={{ position: 'absolute', ...box, fontWeight: 700, fontSize: title.big ? 136 : 104, lineHeight: 1.06, letterSpacing: '-0.035em', opacity: 1 - gone, transform: `translateY(${-26 * gone}px)` }}>
            {title.lines.map((line) => (
              <div key={line.text}>
                {line.text.split(' ').map((word, i, all) => {
                  const t = interpolate(frame, [line.at + i * 4, line.at + i * 4 + 26], [0, 1], { ...clamp, easing: rise })
                  return (
                    // Margens negativas: a máscara tem de deixar passar acentos e descendentes.
                    <span key={i} style={{ display: 'inline-block', overflow: 'hidden', padding: '0.14em 0.04em 0.24em', margin: '-0.14em -0.04em -0.24em', whiteSpace: 'pre' }}>
                      <span style={{ display: 'inline-block', transform: `translateY(${(1 - t) * 125}%)` }}>{word + (i < all.length - 1 ? ' ' : '')}</span>
                    </span>
                  )
                })}
              </div>
            ))}
          </div>
        )
      })}
    </>
  )
}

const screenPoint = (frame: number, L: Layout, x: number, y: number) => {
  const cam = cameraAt(frame, L)
  return { x: (x - cam.x) * cam.zoom + L.W / 2, y: (y - cam.y) * cam.zoom + L.H / 2 }
}

// Toque no "Aceitar": contorno fino à volta do botão, sem o tapar.
const Tap = ({ L }: { L: Layout }) => {
  const frame = useCurrentFrame()
  const t = frame - T.TAP
  if (t < -30 || t > 22) return null
  const { k, top, x } = L.phone
  const box = marks['rita-sofia'].accept
  const s = L.stations[1]
  const p = screenPoint(frame, L, s.x + x + (box.x - 195) * k, s.y + top + (BEZEL + box.y) * k)
  const pad = t < 0 ? interpolate(t, [-30, 0], [26, 7], { ...clamp, easing: rise }) : interpolate(t, [0, 22], [7, 34], { ...clamp, easing: rise })
  const opacity = t < 0 ? interpolate(t, [-30, -16], [0, 1], clamp) : interpolate(t, [3, 13], [1, 0], clamp)
  const press = interpolate(t, [-3, 1, 9], [0, 1, 0], clamp)
  const ring = (inset: number): React.CSSProperties => ({ position: 'absolute', left: p.x - inset, top: p.y - inset, width: box.width * k + inset * 2, height: box.height * k + inset * 2, borderRadius: 12 * k + inset })
  return (
    <>
      <div style={{ ...ring(0), background: `rgba(255,255,255,${0.28 * press})` }} />
      <div style={{ ...ring(pad), boxSizing: 'border-box', border: '5px solid #fff', opacity }} />
    </>
  )
}

// Contorno azul que aponta o resultado: o sushi aceite e, depois, o Miguel quites.
const Highlight = ({ L, vertical }: { L: Layout; vertical: boolean }) => {
  const frame = useCurrentFrame()
  const accepted = T.TAP + 22
  if (frame >= accepted && frame <= T.TO_MIGUEL.to) {
    const { k, top, x } = L.phone
    const s = L.stations[1]
    const p = screenPoint(frame, L, s.x + x + (ROW.x - 195) * k, s.y + top + (BEZEL + ROW.y) * k)
    return <Outline x={p.x - 8} y={p.y - 6} w={ROW.w * k + 16} h={176 * k + 6} from={accepted} />
  }
  const from = T.LIST + 30
  if (frame < from || frame > T.TO_MONTH.to) return null
  const w = vertical ? 860 : 720
  const k = w / 1074
  const h = 703 * k
  const s = L.stations[2]
  const p = screenPoint(frame, L, s.x + (vertical ? 540 : 1390) - w / 2, s.y + (vertical ? 1240 : 765) - h / 2 + 354 * k)
  return <Outline x={p.x - 12} y={p.y - 2} w={w + 24} h={168 * k + 4} from={from} />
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
