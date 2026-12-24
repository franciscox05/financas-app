// Peças comuns aos vídeos planos ("Duas versões", série "Tens um amigo assim"): cores, curvas, texto, telemóvel e fecho.
import { useEffect, useState } from 'react'
import { Easing, Img, cancelRender, continueRender, delayRender, interpolate, spring, staticFile, useCurrentFrame } from 'remotion'
import { Mascot } from './Mascot'

export const NAVY = '#001260'
export const BLUE = '#2f6bff'
const FONT = 'Stingy Display'
export const BEZEL = 10 // px CSS
export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
export const rise = Easing.bezier(0.16, 1, 0.3, 1)
export const inOut = Easing.bezier(0.77, 0, 0.175, 1)
export const lerp = (a: number, z: number, t: number) => a + (z - a) * t
export const push = (f: number, at: number, damping = 13, stiffness = 130) => spring({ frame: f - at, fps: 60, config: { damping, stiffness, mass: 0.8 } })
export const ease = (f: number, from: number, to: number, easing = rise) => interpolate(f, [from, to], [0, 1], { ...clamp, easing })
// Pulo curto quando a palavra é dita.
export const hop = (f: number, at: number, len = 26) => (f < at || f > at + len ? 0 : Math.sin((Math.PI * (f - at)) / len) * (1 - (f - at) / len / 2))

export const page: React.CSSProperties = { background: NAVY, color: '#fff', fontFamily: `"${FONT}"`, fontWeight: 700, letterSpacing: '-0.035em', overflow: 'hidden' }
export const useDisplayFont = () => {
  const [handle] = useState(() => delayRender('fonte'))
  useEffect(() => {
    new FontFace(FONT, `url(${staticFile('fonts/BricolageGrotesque-Bold.ttf')})`, { weight: '700' })
      .load()
      .then((font) => {
        document.fonts.add(font)
        continueRender(handle)
      })
      .catch(cancelRender)
  }, [handle])
}

// Linha de texto que sobe por trás de uma máscara.
export const Rise = ({ at, out, size, children }: { at: number; out?: number; size: number; children: string }) => {
  const f = useCurrentFrame()
  const gone = out === undefined ? 0 : ease(f, out, out + 14, Easing.in(Easing.quad))
  return (
    <div style={{ fontSize: size, lineHeight: 1.06, whiteSpace: 'nowrap', opacity: 1 - gone }}>
      {children.split(' ').map((word, i, all) => (
        // Margens negativas: a máscara tem de deixar passar acentos e descendentes.
        <span key={i} style={{ display: 'inline-block', overflow: 'hidden', whiteSpace: 'pre', padding: '0.14em 0.04em 0.24em', margin: '-0.14em -0.04em -0.24em' }}>
          <span style={{ display: 'inline-block', visibility: f > at + i * 4 ? 'visible' : 'hidden', transform: `translateY(${(1 - ease(f, at + i * 4, at + i * 4 + 26)) * 125}%)` }}>{word + (i < all.length - 1 ? ' ' : '')}</span>
        </span>
      ))}
    </div>
  )
}

// --- Telemóvel (medidas em px CSS da app: 390 x 844) ---------------------------------------------------------
export const Screen = ({ name }: { name: string }) => <Img src={staticFile(`captures/${name}.png`)} style={{ position: 'absolute', left: 0, top: 0, width: 390, height: 844 }} />

export const Phone = ({ x, y, k, children }: { x: number; y: number; k: number; children: React.ReactNode }) => (
  <div style={{ position: 'absolute', left: x, top: y, width: 390 + BEZEL * 2, height: 844 + BEZEL * 2, transform: `scale(${k})`, transformOrigin: '0 0', borderRadius: 58, background: '#05060c', boxShadow: '0 0 0 2px #2b3352' }}>
    <div style={{ position: 'absolute', inset: BEZEL, borderRadius: 48, overflow: 'hidden', letterSpacing: 0 }}>
      {children}
      <div style={{ position: 'absolute', left: 34, top: 9, fontSize: 15, color: '#fff' }}>9:41</div>
      <div style={{ position: 'absolute', left: 330, top: 13, width: 24, height: 12, borderRadius: 3.5, background: '#fff' }} />
    </div>
  </div>
)

// Toque num botão: o anel aperta-se à volta dele e solta-se.
export const Tap = ({ at, box }: { at: number; box: { x: number; y: number; width: number; height: number } }) => {
  const tap = useCurrentFrame() - at
  const press = interpolate(tap, [-3, 1, 9], [0, 1, 0], clamp)
  const pad = tap < 0 ? interpolate(tap, [-26, 0], [13, 4], { ...clamp, easing: rise }) : interpolate(tap, [0, 22], [4, 17], { ...clamp, easing: rise })
  const ring = tap < 0 ? interpolate(tap, [-26, -14], [0, 1], clamp) : interpolate(tap, [3, 13], [1, 0], clamp)
  return (
    <>
      <div style={{ position: 'absolute', left: box.x, top: box.y, width: box.width, height: box.height, borderRadius: 12, background: `rgba(255,255,255,${0.28 * press})` }} />
      <div style={{ position: 'absolute', left: box.x - pad, top: box.y - pad, width: box.width + pad * 2, height: box.height + pad * 2, boxSizing: 'border-box', borderRadius: 12 + pad, border: '2.4px solid #fff', opacity: ring }} />
    </>
  )
}

// --- Fecho com a marca ----------------------------------------------------------------------------------------
export const End = ({ at, tagline, vertical }: { at: number; tagline: number; vertical: boolean }) => {
  const f = useCurrentFrame()
  const size = vertical ? 660 : 620
  const pop = push(f, at + 6, 14, 110)
  return (
    <>
      <div style={{ position: 'absolute', ...(vertical ? { left: (1080 - size) / 2, top: 330 } : { left: 130, top: 230 }), transform: `translateY(${(1 - pop) * 160}px) scale(${lerp(0.8, 1, pop)})` }}>
        <Mascot size={size} frame={(f - at) / 2} cheerAt={(tagline - at) / 2} />
      </div>
      <div style={{ position: 'absolute', ...(vertical ? { left: 0, right: 0, top: 990, textAlign: 'center' } : { left: 830, top: 330 }) }}>
        <Rise at={at + 12} size={vertical ? 270 : 260}>
          Stingy
        </Rise>
        <div style={{ height: vertical ? 34 : 26 }} />
        <Rise at={tagline - 8} size={vertical ? 68 : 70}>
          Contas certas entre amigos.
        </Rise>
        <div style={{ height: 30 }} />
        <div style={{ letterSpacing: '-0.01em' }}>
          <Rise at={tagline + 34} size={vertical ? 46 : 44}>
            Instala pelo browser, sem App Store
          </Rise>
        </div>
      </div>
    </>
  )
}
