import { AbsoluteFill, Audio, Sequence, cancelRender, continueRender, delayRender, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { Mascot } from './Mascot'
import { Phone, pose } from './Phone'
import { BEAT_FRAMES, CAPTIONS, MUSIC_DROP, SCENES, SCREENS, SFX, TAPS, s } from './timeline'
import { BLUE, NAVY, SOFT, clamp, easeInOut, easeOut } from './theme'

// Inter local (public/fonts): o render não depende da rede.
const fontFamily = 'Inter'
const FONT_FILES = [
  { file: 'inter-latin.woff2', unicodeRange: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' },
  { file: 'inter-latin-ext.woff2', unicodeRange: 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF' },
]
const fontHandle = delayRender('Inter local')
Promise.all(
  FONT_FILES.map(({ file, unicodeRange }) =>
    new FontFace(fontFamily, `url(${staticFile(`fonts/${file}`)}) format('woff2')`, { weight: '100 900', unicodeRange })
      .load()
      .then((face) => document.fonts.add(face)),
  ),
).then(() => continueRender(fontHandle), (err) => cancelRender(err))

export const pitchSchemaDefaults = { vertical: false, music: 'music/groove.wav' }
type Props = typeof pitchSchemaDefaults

export const Pitch = ({ vertical, music }: Props) => (
  <AbsoluteFill style={{ backgroundColor: NAVY, fontFamily, color: '#fff', overflow: 'hidden' }}>
    <Backdrop vertical={vertical} />
    <Sequence durationInFrames={SCENES.hook.to + 2}>
      <Hook vertical={vertical} />
    </Sequence>
    <Phone vertical={vertical} />
    <Captions vertical={vertical} />
    <Sequence from={SCENES.cta.from}>
      <Cta vertical={vertical} />
    </Sequence>
    <CoinWipe at={SCENES.split.from} vertical={vertical} />
    <CoinWipe at={SCENES.cta.from} vertical={vertical} />
    <SoundDesign music={music} />
  </AbsoluteFill>
)

// Azul-marinho com uma luz da cor da moeda que pulsa com o bombo, e anéis grandes
// (bordo de moeda) a rodar devagar para o fundo nunca ficar parado.
const Backdrop = ({ vertical }: { vertical: boolean }) => {
  const frame = useCurrentFrame()
  const { width, height } = useVideoConfig()
  const onBeat = frame >= MUSIC_DROP && frame < SCENES.cta.from
  const pulse = onBeat ? Math.exp(-(((frame - MUSIC_DROP) % BEAT_FRAMES) / BEAT_FRAMES) * 5) : 0
  const x = 50 + Math.sin(frame / 90) * 18
  const y = vertical ? 62 : 50
  const ring = Math.max(width, height)
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: `radial-gradient(circle at ${x}% ${y}%, rgba(47,107,255,${0.5 + pulse * 0.16}) 0%, rgba(47,107,255,0) 55%)` }} />
      <AbsoluteFill style={{ background: 'radial-gradient(circle at 50% 50%, transparent 45%, rgba(0,4,30,0.65) 100%)' }} />
      {[0.78, 1.18].map((size, i) => (
        <div
          key={size}
          style={{
            position: 'absolute',
            left: width / 2 - (ring * size) / 2,
            top: (height * y) / 100 - (ring * size) / 2,
            width: ring * size,
            height: ring * size,
            borderRadius: '50%',
            border: `2px dashed rgba(150,175,255,${0.12 - i * 0.04})`,
            transform: `rotate(${frame * (i ? -0.07 : 0.1)}deg) scale(${1 + pulse * 0.012})`,
          }}
        />
      ))}
    </AbsoluteFill>
  )
}

// Moeda em 3D (disco com €) usada no arranque e no fecho.
const Coin = ({ size, turn }: { size: number; turn: number }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: '50%',
      background: 'linear-gradient(140deg, #6f97ff, #2f6bff 50%, #1a45c4)',
      boxShadow: `inset 0 0 0 ${size * 0.07}px rgba(255,255,255,0.22), 0 ${size * 0.12}px ${size * 0.25}px rgba(0,4,30,0.45)`,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: size * 0.56,
      fontWeight: 800,
      transform: `rotate(${Math.sin(turn / 40) * 14}deg) scaleX(${0.3 + 0.7 * Math.abs(Math.cos(turn / 28))})`,
    }}
  >
    €
  </div>
)

// Moedas a saltar de um ponto (frações do ecrã), com gravidade.
const CoinBurst = ({ at, x, y }: { at: number; x: number; y: number }) => {
  const frame = useCurrentFrame()
  const { width, height } = useVideoConfig()
  const t = frame - at
  if (t < 0 || t > 55) return null
  return (
    <>
      {Array.from({ length: 12 }, (_, i) => {
        const angle = -Math.PI / 2 + ((i / 11) - 0.5) * 2.7
        const speed = 24 + ((i * 7) % 5) * 5
        const px = x * width + Math.cos(angle) * speed * t
        const py = y * height + Math.sin(angle) * speed * t + 0.75 * t * t
        const size = 46 + ((i * 11) % 4) * 18
        return (
          <div key={i} style={{ position: 'absolute', left: px - size / 2, top: py - size / 2, opacity: interpolate(t, [0, 3, 40, 55], [0, 1, 1, 0], clamp) }}>
            <Coin size={size} turn={t * 9 + i * 40} />
          </div>
        )
      })}
    </>
  )
}

const Rise = ({ children, delay, style }: { children: React.ReactNode; delay: number; style: React.CSSProperties }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const p = spring({ frame: frame - delay, fps, config: { damping: 18, stiffness: 140 } })
  return (
    <div style={{ opacity: Math.min(1, p * 1.5), transform: `translateY(${(1 - p) * 46}px)`, filter: `blur(${Math.max(0, 1 - p) * 8}px)`, textWrap: 'balance', ...style }}>
      {children}
    </div>
  )
}

const title = (size: number): React.CSSProperties => ({ fontSize: size, fontWeight: 800, lineHeight: 1.04, letterSpacing: '-0.042em' })

// --- Arranque: o mascote agarrado à moeda --------------------------------------
const Hook = ({ vertical }: { vertical: boolean }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  // Já está em cena no primeiro frame (é a miniatura no TikTok).
  const enter = spring({ frame: frame + 7, fps, config: { damping: 11, stiffness: 120 } })
  const punch = spring({ frame: frame - s(1.5), fps, config: { damping: 9, stiffness: 200 } })
  const bump = frame >= s(1.5) ? Math.sin(Math.min(1, punch) * Math.PI) * 0.06 : 0
  const zoom = interpolate(frame, [s(3.2), s(4)], [1, 1.22], { ...clamp, easing: easeInOut })
  return (
    <AbsoluteFill style={{ transform: `scale(${zoom})` }}>
      <div style={{ position: 'absolute', ...(vertical ? { left: 70, right: 70, top: 370, textAlign: 'center' } : { left: 960, right: 90, top: 330 }) }}>
        <Rise delay={-4} style={title(vertical ? 190 : 176)}>
          Forreta?
        </Rise>
        <Rise delay={s(1.5)} style={{ ...title(vertical ? 112 : 108), color: '#7ea2ff', marginTop: 18 }}>
          Com orgulho
        </Rise>
        <Rise delay={s(2.3)} style={{ fontSize: vertical ? 48 : 44, fontWeight: 500, color: SOFT, marginTop: 34, lineHeight: 1.35 }}>
          Contas certas, até ao último cêntimo
        </Rise>
      </div>
      <div
        style={{
          position: 'absolute',
          ...(vertical ? { left: 540 - 480, top: 770 } : { left: 90, top: 150 }),
          transform: `scale(${0.7 + enter * 0.3 + bump})`,
        }}
      >
        <Mascot size={vertical ? 960 : 790} frame={frame} cheerAt={s(1.5)} />
      </div>
      <CoinBurst at={s(1.55)} x={vertical ? 0.5 : 0.27} y={vertical ? 0.67 : 0.66} />
    </AbsoluteFill>
  )
}

// --- Legendas -------------------------------------------------------------------
const Captions = ({ vertical }: { vertical: boolean }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  if (frame < SCENES.split.from || frame >= SCENES.cta.from) return null
  // Em vertical o telemóvel passa por trás do texto quando há zoom: a sombra cresce com o
  // zoom para a legenda (até duas linhas de título) nunca ficar por cima de texto da app.
  const zoomed = vertical ? interpolate(pose(frame, fps, true).zoomKey, [1.02, 1.25], [0, 1], clamp) : 0
  const shade = 640 + zoomed * 90
  return (
    <>
      {vertical && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            height: shade,
            background: `linear-gradient(${NAVY} ${62 + zoomed * 14}%, rgba(0,18,96,0.92) ${74 + zoomed * 10}%, rgba(0,18,96,0))`,
          }}
        />
      )}
      {CAPTIONS.filter((c) => frame >= c.from && frame < c.to).map((c) => (
        <Sequence key={c.from} from={c.from} durationInFrames={c.to - c.from} layout="none">
          <Caption vertical={vertical} side={c.side} heading={c.title} sub={c.sub} />
          {c.from === SCENES.confirm.from && <Owner vertical={vertical} />}
        </Sequence>
      ))}
    </>
  )
}

const Caption = ({ vertical, side, heading, sub }: { vertical: boolean; side: number; heading: string; sub: string }) => {
  const frame = useCurrentFrame()
  const { durationInFrames } = useVideoConfig()
  const out = interpolate(frame, [durationInFrames - 6, durationInFrames], [1, 0], clamp)
  const words = heading.split(' ')
  const layout: React.CSSProperties = vertical
    ? { left: 80, right: 80, top: 150, height: 360, display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center' }
    : { [side > 0 ? 'left' : 'right']: 110, width: 780, top: 0, bottom: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }
  return (
    <div style={{ position: 'absolute', ...layout, opacity: out }}>
      <div style={{ ...title(vertical ? 94 : 100), textWrap: 'balance' }}>
        {words.map((w, i) => (
          <Rise key={i} delay={2 + i * 3} style={{ display: 'inline-block', marginRight: i < words.length - 1 ? '0.24em' : 0 }}>
            {w}
          </Rise>
        ))}
      </div>
      <Rise delay={11} style={{ fontSize: vertical ? 44 : 42, fontWeight: 500, color: SOFT, lineHeight: 1.35, marginTop: 28 }}>
        {sub}
      </Rise>
    </div>
  )
}

// De quem é o telemóvel na cena dos amigos ligados.
const Owner = ({ vertical }: { vertical: boolean }) => {
  const frame = useCurrentFrame()
  const switchAt = SCREENS.find((sc) => sc.src.startsWith('rita-'))!.from - SCENES.confirm.from
  const rita = frame >= switchAt
  const { fps } = useVideoConfig()
  const pop = spring({ frame: frame - (rita ? switchAt : 6), fps, config: { damping: 12, stiffness: 170 } })
  return (
    <div style={{ position: 'absolute', ...(vertical ? { left: 0, right: 0, top: 452, textAlign: 'center' } : { right: 110, width: 780, top: 760 }) }}>
      <span
        style={{
          display: 'inline-block',
          padding: '12px 26px',
          borderRadius: 999,
          background: rita ? BLUE : '#12257a',
          border: '2px solid rgba(255,255,255,0.35)',
          boxShadow: '0 16px 40px rgba(0,4,30,0.5)',
          fontSize: 32,
          fontWeight: 700,
          opacity: Math.min(1, pop * 1.4),
          transform: `scale(${0.85 + pop * 0.15})`,
        }}
      >
        {rita ? 'Telemóvel da Rita' : 'Telemóvel da Sofia'}
      </span>
    </div>
  )
}

// --- Fecho ------------------------------------------------------------------------
const Cta = ({ vertical }: { vertical: boolean }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const enter = spring({ frame: frame - 2, fps, config: { damping: 11, stiffness: 120 } })
  return (
    <AbsoluteFill>
      <CoinBurst at={18} x={0.5} y={vertical ? 0.36 : 0.34} />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', paddingBottom: vertical ? 120 : 0 }}>
        <div style={{ transform: `scale(${0.6 + enter * 0.4})`, marginBottom: vertical ? -20 : -50 }}>
          <Mascot size={vertical ? 720 : 500} frame={frame} cheerAt={18} />
        </div>
        <Rise delay={10} style={title(vertical ? 210 : 150)}>
          Stingy
        </Rise>
        <Rise delay={30} style={{ fontSize: vertical ? 56 : 52, fontWeight: 700, marginTop: 20, letterSpacing: '-0.02em' }}>
          As tuas contas, ao cêntimo
        </Rise>
        <Rise delay={52} style={{ marginTop: vertical ? 56 : 36 }}>
          <span style={{ display: 'inline-block', background: '#fff', color: NAVY, fontSize: vertical ? 40 : 34, fontWeight: 700, padding: '22px 44px', borderRadius: 999 }}>
            Instala pelo browser, sem App Store
          </span>
        </Rise>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

// Transição: uma moeda cresce até tapar o ecrã no tempo do bombo e abre em anel.
const CoinWipe = ({ at, vertical }: { at: number; vertical: boolean }) => {
  const frame = useCurrentFrame()
  const { width, height } = useVideoConfig()
  const t = frame - at
  if (t < -7 || t > 11) return null
  const full = Math.hypot(width, height)
  const grow = interpolate(t, [-7, 0], [0, 1], { ...clamp, easing: easeInOut })
  const hole = interpolate(t, [1, 11], [0, 1.05], { ...clamp, easing: easeOut })
  const cy = vertical ? 0.62 : 0.5
  return (
    <AbsoluteFill
      style={{
        background: BLUE,
        clipPath: `circle(${grow * full}px at 50% ${cy * 100}%)`,
        WebkitMaskImage: `radial-gradient(circle at 50% ${cy * 100}%, transparent ${hole * full}px, #000 ${hole * full + 2}px)`,
      }}
    />
  )
}

// --- Som ---------------------------------------------------------------------------
const DUCKS = SFX.filter((fx) => ['coin', 'success', 'notify'].includes(fx.src)).map((fx) => fx.at)

const SoundDesign = ({ music }: { music: string }) => {
  const { durationInFrames } = useVideoConfig()
  const musicVolume = (f: number) => {
    const fade = interpolate(f, [0, 1, durationInFrames - 36, durationInFrames], [0.7, 1, 1, 0], clamp)
    const duck = DUCKS.reduce((v, at) => Math.min(v, interpolate(f, [at - 3, at, at + 16, at + 28], [1, 0.55, 0.55, 1], clamp)), 1)
    return 0.5 * fade * duck
  }
  return (
    <>
      {music && <Audio src={staticFile(music)} volume={musicVolume} />}
      {SFX.map((fx) => (
        <Sequence key={`fx${fx.at}${fx.src}`} from={fx.at} durationInFrames={60}>
          <Audio src={staticFile(`sfx/${fx.src}.wav`)} volume={fx.volume} />
        </Sequence>
      ))}
      {TAPS.map((tap) => (
        <Sequence key={`t${tap.at}`} from={tap.at} durationInFrames={6}>
          <Audio src={staticFile('sfx/tap.wav')} volume={0.65} />
        </Sequence>
      ))}
    </>
  )
}
