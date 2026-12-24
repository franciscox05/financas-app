// O que os vídeos de papel têm em comum em React: carregar fontes e capturas, desenhar o mundo 3D e os títulos.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AbsoluteFill, Easing, cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from 'remotion'
import { DISPLAY, MONO } from './textures'

export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
export const rise = Easing.bezier(0.16, 1, 0.3, 1)

const FONTS: [string, string, string][] = [
  [DISPLAY, 'BricolageGrotesque-Bold.ttf', '700'],
  [MONO, 'JetBrainsMono-Regular.ttf', '400'],
  [MONO, 'JetBrainsMono-Bold.ttf', '700'],
]
type World = { render: (f: number) => void; dispose: () => void }
const loadAll = async <K extends string>(captures: Record<K, string>) => {
  await Promise.all(
    FONTS.map(async ([family, file, weight]) => {
      document.fonts.add(await new FontFace(family, `url(${staticFile(`fonts/${file}`)})`, { weight }).load())
    }),
  )
  const entries = await Promise.all(
    Object.entries<string>(captures).map(async ([key, name]) => {
      const img = new Image()
      img.src = staticFile(`captures/${name}.png`)
      await img.decode()
      return [key, img] as const
    }),
  )
  return Object.fromEntries(entries) as Record<K, HTMLImageElement>
}

type Props<K extends string> = { captures: Record<K, string>; vertical: boolean; background?: string; create: (canvas: HTMLCanvasElement, vertical: boolean, shots: Record<K, HTMLImageElement>) => World; children: React.ReactNode }
export const Paper = <K extends string>({ captures, vertical, background = '#001260', create, children }: Props<K>) => {
  const frame = useCurrentFrame()
  const canvas = useRef<HTMLCanvasElement>(null)
  const world = useRef<World | null>(null)
  const [ready, setReady] = useState(false)
  const [handle] = useState(() => delayRender('fontes e capturas', { timeoutInMilliseconds: 60000 }))

  useEffect(() => {
    let live = true
    loadAll(captures)
      .then((shots) => {
        if (!live || !canvas.current) return
        world.current = create(canvas.current, vertical, shots)
        setReady(true)
      })
      .catch(cancelRender)
    return () => {
      live = false
      world.current?.dispose()
    }
  }, [captures, create, vertical])

  useLayoutEffect(() => {
    if (!ready) return
    world.current?.render(frame)
    continueRender(handle)
  }, [frame, ready, handle])

  return (
    <AbsoluteFill style={{ background, color: '#fff', fontFamily: `"${DISPLAY}"` }}>
      <canvas ref={canvas} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
      {children}
    </AbsoluteFill>
  )
}

// `above`: em 16:9, o título fica em cima (há uma imagem à largura toda) em vez de à esquerda.
export type Title = { out: number; big?: boolean; above?: boolean; lines: { at: number; text: string }[] }
export const Titles = ({ titles, vertical }: { titles: Title[]; vertical: boolean }) => {
  const frame = useCurrentFrame()
  return (
    <>
      {titles.map((title) => {
        if (frame < title.lines[0].at - 1 || frame > title.out + 14) return null
        const gone = interpolate(frame, [title.out, title.out + 14], [0, 1], { ...clamp, easing: Easing.in(Easing.quad) })
        const box: React.CSSProperties = vertical ? { left: 84, right: 84, top: 190 } : title.above ? { left: 100, top: 110 } : { left: 110, top: 0, bottom: 0, maxWidth: 860, display: 'flex', flexDirection: 'column', justifyContent: 'center' }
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

// Toque num botão: contorno fino que se aperta à volta dele, sem o tapar.
export const Ring = ({ at, x, y, w, h, radius }: { at: number; x: number; y: number; w: number; h: number; radius: number }) => {
  const t = useCurrentFrame() - at
  if (t < -30 || t > 22) return null
  const pad = t < 0 ? interpolate(t, [-30, 0], [26, 7], { ...clamp, easing: rise }) : interpolate(t, [0, 22], [7, 34], { ...clamp, easing: rise })
  const opacity = t < 0 ? interpolate(t, [-30, -16], [0, 1], clamp) : interpolate(t, [3, 13], [1, 0], clamp)
  const press = interpolate(t, [-3, 1, 9], [0, 1, 0], clamp)
  const ring = (inset: number): React.CSSProperties => ({ position: 'absolute', left: x - inset, top: y - inset, width: w + inset * 2, height: h + inset * 2, borderRadius: radius + inset })
  return (
    <>
      <div style={{ ...ring(0), background: `rgba(255,255,255,${0.28 * press})` }} />
      <div style={{ ...ring(pad), boxSizing: 'border-box', border: '5px solid #fff', opacity }} />
    </>
  )
}
