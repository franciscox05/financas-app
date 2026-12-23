// Telemóvel 3D em CSS: frente (ecrã com as capturas), costas e espessura em camadas.
// A câmara (CAMERA) aproxima um ponto da captura; o ângulo vem de ORBIT e de SPIN.
import { Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { Mascot } from './Mascot'
import { TapMark } from './Tap'
import { CAMERA, CAPTIONS, type Ease, HIGHLIGHTS, NOTIFICATION, ORBIT, SCENES, SCREENS, SPIN, TAPS, s } from './timeline'
import { BLUE, NAVY, clamp, easeInOut, easeOut } from './theme'

// Captura: 390x844 px CSS a 3x. Por cima fica a barra de estado, por baixo o indicador.
const CAPTURE_W = 390
const CAPTURE_H = 844
const STATUS_H = 50
const HOME_H = 34
// A app deixa no topo uma folga para as horas (safe area); aqui a barra de estado já é desenhada,
// por isso a captura sobe e essa folga fica escondida por baixo dela.
export const CROP = 28
const CAPTURE_TOP = STATUS_H - CROP
const TOTAL_H = CAPTURE_TOP + CAPTURE_H + HOME_H
// Cor do cabeçalho de cada captura (medida no PNG) e tinta da barra de estado.
const chrome = (src = '') =>
  src.endsWith('-claro')
    ? { bar: '#f9f9fb', ink: '#0b0b0f' }
    : { bar: src === 'devolveu' ? '#0a0a0c' : '#121214', ink: '#fff' } // 'devolveu': folha aberta escurece o topo
const drawer = Easing.bezier(0.32, 0.72, 0, 1)

// Lado do telemóvel em 16:9, a deslizar entre cenas.
const sideAt = (frame: number) => {
  const keys = CAPTIONS.flatMap((c, i) => {
    if (i === 0) return [{ at: c.from, side: c.side }]
    return [
      { at: c.from - 10, side: CAPTIONS[i - 1].side },
      { at: c.from + 12, side: c.side },
    ]
  })
  return interpolate(frame, keys.map((k) => k.at), keys.map((k) => k.side), { ...clamp, easing: easeInOut })
}

// Curva de cada troço, escolhida na chave de chegada: assim cada movimento tem o seu ritmo
// (avanço lento, chicotada, aproximação que trava) em vez de todos iguais.
const EASES: Record<Ease, (t: number) => number> = {
  inOut: easeInOut,
  out: easeOut,
  in: Easing.bezier(0.55, 0, 0.9, 0.4),
  linear: (t) => t,
  whip: Easing.bezier(0.7, 0, 0.2, 1),
}
function keyed<K extends { at: number; ease?: Ease }>(frame: number, keys: K[], pick: (key: K) => number) {
  const i = keys.findIndex((key) => key.at > frame)
  if (i === -1) return pick(keys[keys.length - 1])
  if (i === 0) return pick(keys[0])
  const [a, b] = [keys[i - 1], keys[i]]
  return interpolate(frame, [a.at, b.at], [pick(a), pick(b)], { ...clamp, easing: EASES[b.ease ?? 'inOut'] })
}

export function pose(frame: number, fps: number, vertical: boolean) {
  const enter = spring({ frame: frame - SCENES.split.from + 2, fps, config: { damping: 17, mass: 1, stiffness: 85 } })
  const track = (pick: (key: (typeof CAMERA)[number]) => number) => keyed(frame, CAMERA, pick)
  const zoomKey = track((key) => key.zoom)
  // Em vertical o telemóvel já é grande: o zoom é ligeiramente mais contido.
  const zoom = vertical ? 1 + (zoomKey - 1) * 0.9 : zoomKey
  const calm = interpolate(zoomKey, [1, 1.3], [1, 0.12], clamp)
  const orbit = (pick: (key: (typeof ORBIT)[number]) => number) => keyed(frame, ORBIT, pick)
  const spin = interpolate(frame, [SPIN.from, SPIN.to], [0, 360], { ...clamp, easing: easeInOut })
  const side = vertical ? 0 : sideAt(frame)
  const lean = vertical ? 0 : (side - sideAt(frame - 1)) * 70
  const rotY = orbit((key) => key.y) * (vertical ? 0.6 : 1) + Math.sin(frame / 34) * 3 * calm + spin + lean + (1 - enter) * -65
  const rotX = orbit((key) => key.x) * (vertical ? 0.6 : 1) + Math.sin(frame / 47 + 1) * 1.6 * calm + (1 - enter) * 24
  return {
    enter,
    zoom,
    zoomKey,
    side,
    rotY,
    rotX,
    rotZ: orbit((key) => key.z ?? 0) + (1 - enter) * -9,
    depth: (1 - enter) * -800,
    focusX: track((key) => key.x),
    focusY: track((key) => key.y),
  }
}

// Onde fica no ecrã do vídeo um ponto da captura (px CSS), sem contar a rotação 3D.
// Usado pelo Phone e por check-camera.ts (os toques têm de estar à vista).
export function placement(frame: number, fps: number, vertical: boolean, width: number, height: number) {
  const p = pose(frame, fps, vertical)
  const screenW = vertical ? 570 : 412
  const k = screenW / CAPTURE_W
  const bodyH = TOTAL_H * k + screenW * 0.064
  const home = { x: width * (0.5 + p.side * 0.22), y: vertical ? 505 + bodyH / 2 : height / 2 }
  const focal = { x: home.x, y: vertical ? 1120 : height / 2 }
  const blend = interpolate(p.zoomKey, [1, 1.35], [0, 1], clamp)
  const dx = (p.focusX - CAPTURE_W / 2) * k
  const dy = (p.focusY + CAPTURE_TOP - TOTAL_H / 2) * k
  const tx = (focal.x - home.x - dx * p.zoom) * blend
  const ty = (focal.y - home.y - dy * p.zoom) * blend
  const toScreen = (x: number, y: number) => ({
    x: home.x + tx + (x - CAPTURE_W / 2) * k * p.zoom,
    y: home.y + ty + (y + CAPTURE_TOP - TOTAL_H / 2) * k * p.zoom,
  })
  return { p, k, screenW, home, tx, ty, toScreen }
}

export const Phone = ({ vertical }: { vertical: boolean }) => {
  const frame = useCurrentFrame()
  const { fps, width, height } = useVideoConfig()
  if (frame < SCENES.split.from - 2 || frame >= SCENES.cta.from + 2) return null

  const { p, k, screenW, home, tx, ty } = placement(frame, fps, vertical, width, height)
  const prev = pose(frame - 1, fps, vertical)
  const speed = Math.hypot(p.rotY - prev.rotY, p.rotX - prev.rotX)

  const screenH = TOTAL_H * k
  const bezel = screenW * 0.032
  const bodyW = screenW + bezel * 2
  const bodyH = screenH + bezel * 2
  const radius = screenW * 0.16
  const thickness = screenW * 0.055

  const facing = (((p.rotY % 360) + 540) % 360) - 180
  const glare = interpolate(speed, [0.4, 1.4, 7], [0, 0.1, 0.24], clamp)
  const face: React.CSSProperties = { position: 'absolute', inset: 0, borderRadius: radius, backfaceVisibility: 'hidden' }

  const current = SCREENS.findLastIndex((sc) => frame >= sc.from)
  const { bar, ink } = chrome(SCREENS[current]?.src)

  return (
    <div
      style={{
        position: 'absolute',
        left: home.x - bodyW / 2,
        top: home.y - bodyH / 2,
        width: bodyW,
        height: bodyH,
        transform: `translate(${tx}px, ${ty}px) scale(${p.zoom})`,
        opacity: Math.min(1, p.enter * 2),
      }}
    >
      <div style={{ perspective: vertical ? 2800 : 1800, perspectiveOrigin: '50% 45%' }}>
        <div
          style={{
            position: 'relative',
            width: bodyW,
            height: bodyH,
            transformStyle: 'preserve-3d',
            transform: `translateZ(${p.depth}px) rotateX(${p.rotX}deg) rotateY(${p.rotY}deg) rotateZ(${p.rotZ}deg)`,
          }}
        >
          {Array.from({ length: 14 }, (_, i) => {
            const light = 0.6 + 0.4 * Math.sin((i / 13) * Math.PI)
            return (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: radius,
                  transform: `translateZ(${-thickness / 2 + (thickness * i) / 13}px)`,
                  background: `linear-gradient(${90 + facing}deg, rgb(${70 * light},${78 * light},${104 * light}), rgb(${150 * light},${162 * light},${196 * light}) 50%, rgb(${52 * light},${58 * light},${82 * light}))`,
                }}
              />
            )
          })}
          <div
            style={{
              ...face,
              transform: `rotateY(180deg) translateZ(${thickness / 2 + 0.5}px)`,
              background: `linear-gradient(160deg, #14307f, ${NAVY} 55%, #000a38)`,
              boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.14)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Mascot size={bodyW * 0.62} frame={frame} />
          </div>
          <div
            style={{
              ...face,
              transform: `translateZ(${thickness / 2 + 0.5}px)`,
              padding: bezel,
              background: `linear-gradient(${145 + facing * 3}deg, #3a3f52, #0d0f18 55%, #22263a)`,
              boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.16)',
            }}
          >
            <div style={{ position: 'relative', width: screenW, height: screenH, borderRadius: screenW * 0.13, overflow: 'hidden', background: bar }}>
              <div style={{ position: 'absolute', left: 0, right: 0, top: CAPTURE_TOP * k, height: CAPTURE_H * k, overflow: 'hidden' }}>
                <Screens />
                <Highlights k={k} />
              </div>
              <StatusBar k={k} color={bar} ink={ink} />
              <Notification k={k} />
              <div style={{ position: 'absolute', left: 0, right: 0, top: CAPTURE_TOP * k, zIndex: 3 }}>
                <Taps k={k} />
              </div>
              <div style={{ position: 'absolute', bottom: 8 * k, left: '50%', width: 134 * k, height: 5 * k, marginLeft: -67 * k, borderRadius: 99, background: ink }} />
              <div style={{ position: 'absolute', top: screenW * 0.026, left: '50%', width: screenW * 0.3, height: screenW * 0.086, marginLeft: -screenW * 0.15, borderRadius: 99, background: '#000' }} />
              <div
                style={{
                  position: 'absolute',
                  top: -screenH * 0.2,
                  height: screenH * 1.4,
                  left: screenW * (0.15 - facing / 25),
                  width: screenW * 0.7,
                  transform: 'skewX(-20deg)',
                  background: `linear-gradient(90deg, transparent, rgba(255,255,255,${glare}) 48%, transparent)`,
                  mixBlendMode: 'screen',
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export const StatusBar = ({ k, color, ink }: { k: number; color: string; ink: string }) => (
  <div
    style={{
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      height: STATUS_H * k,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: `${6 * k}px ${30 * k}px 0`,
      fontSize: 16 * k,
      fontWeight: 700,
      color: ink,
      background: color,
    }}
  >
    <span>9:41</span>
    <svg width={64 * k} height={14 * k} viewBox="0 0 64 14" fill={ink}>
      <rect x="0" y="9" width="3" height="5" rx="1" />
      <rect x="5" y="6" width="3" height="8" rx="1" />
      <rect x="10" y="3" width="3" height="11" rx="1" />
      <rect x="15" y="0" width="3" height="14" rx="1" />
      <rect x="34" y="1" width="25" height="12" rx="3.5" fill="none" stroke={ink} strokeOpacity="0.45" />
      <rect x="36" y="3" width="18" height="8" rx="2" />
      <rect x="60.5" y="5" width="2" height="4" rx="1" fillOpacity="0.45" />
    </svg>
  </div>
)

const Screens = () => {
  const frame = useCurrentFrame()
  const current = SCREENS.findLastIndex((sc) => frame >= sc.from)
  const now = SCREENS[current]
  const before = SCREENS[current - 1]
  const t = frame - now.from
  const p = interpolate(t, [0, now.how === 'fade' ? 7 : 14], [0, 1], { ...clamp, easing: now.how === 'fade' ? easeOut : drawer })
  const full: React.CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%' }
  const shot = (src: string) => staticFile(`captures/${src}.png`)
  const incoming: React.CSSProperties =
    now.how === 'push'
      ? { transform: `translateX(${(1 - p) * 100}%)`, boxShadow: '-12px 0 30px rgba(0,0,0,0.12)' }
      : now.how === 'sheet'
        ? // a folha sobe: só a parte de baixo desliza, o fundo escurece
          { clipPath: `inset(${(1 - p) * 92}% 0 0 0)` }
        : { opacity: p }
  return (
    <>
      {before && p < 1 && (
        <Img src={shot(before.src)} style={{ ...full, transform: now.how === 'push' ? `translateX(${-p * 28}%)` : undefined }} />
      )}
      <Img key={now.src} src={shot(now.src)} style={{ ...full, ...incoming }} />
    </>
  )
}

const Highlights = ({ k }: { k: number }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  return (
    <>
      {HIGHLIGHTS.filter((h) => frame >= h.from && frame < h.to + 8).map((h) => {
        const pop = spring({ frame: frame - h.from, fps, config: { damping: 15, stiffness: 150 } })
        const out = interpolate(frame, [h.to, h.to + 8], [1, 0], clamp)
        const pad = 7 + (1 - pop) * 16
        return (
          <div
            key={h.from}
            style={{
              position: 'absolute',
              left: (h.box.x - pad) * k,
              top: (h.box.y - pad) * k,
              width: (h.box.width + pad * 2) * k,
              height: (h.box.height + pad * 2) * k,
              borderRadius: 16 * k,
              border: `${3 * k}px solid ${BLUE}`,
              boxShadow: `0 0 ${22 * k}px rgba(47,107,255,0.55), 0 0 0 ${1000 * k}px rgba(0,0,0,${0.42 * Math.min(1, pop)})`,
              opacity: Math.min(1, pop * 1.5) * out,
            }}
          />
        )
      })}
    </>
  )
}

const Taps = ({ k }: { k: number }) => {
  const frame = useCurrentFrame()
  return (
    <>
      {TAPS.map((tap) => (
        <TapMark key={tap.at} t={frame - tap.at} target={tap} k={k} />
      ))}
    </>
  )
}

const Notification = ({ k }: { k: number }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  if (frame < NOTIFICATION.from || frame > NOTIFICATION.to + s(0.4)) return null
  const drop = spring({ frame: frame - NOTIFICATION.from, fps, config: { damping: 15, stiffness: 150 } })
  const lift = interpolate(frame, [NOTIFICATION.to, NOTIFICATION.to + 9], [0, 1], { ...clamp, easing: easeInOut })
  return (
    <div
      style={{
        position: 'absolute',
        left: 9 * k,
        right: 9 * k,
        top: 8 * k,
        display: 'flex',
        gap: 10 * k,
        padding: `${12 * k}px ${13 * k}px`,
        borderRadius: 24 * k,
        background: '#2c2c2e',
        boxShadow: `0 ${12 * k}px ${34 * k}px rgba(0,10,50,0.35)`,
        color: '#fff',
        transform: `translateY(${((1 - drop) * -140 - lift * 60) * k}px)`,
        opacity: 1 - lift,
        zIndex: 2,
      }}
    >
      <div style={{ flexShrink: 0, width: 40 * k, height: 40 * k, borderRadius: 10 * k, background: NAVY, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Mascot size={36 * k} frame={frame} />
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 * k, fontWeight: 700 }}>
          <span>{NOTIFICATION.title}</span>
          <span style={{ fontWeight: 500, color: 'rgba(235,235,245,0.6)', fontSize: 12.5 * k }}>agora</span>
        </div>
        <div style={{ fontSize: 13.5 * k, lineHeight: 1.3, marginTop: 2 * k, fontWeight: 500 }}>{NOTIFICATION.body}</div>
      </div>
    </div>
  )
}
