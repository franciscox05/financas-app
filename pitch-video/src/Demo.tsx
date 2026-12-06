// Vídeo demonstrativo: o percurso real da app, passo a passo, com um telemóvel parado e
// legendas por capítulo. Os ecrãs e os toques vêm de capture-demo.mjs (demo-steps.json).
import { AbsoluteFill, Audio, Img, Loop, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion'
import { Mascot } from './Mascot'
import { CROP, StatusBar } from './Phone'
import steps from './demo-steps.json'
import { BLUE, NAVY, SOFT, clamp, easeOut } from './theme'

const FPS_ = 30
const INTRO = 3 * FPS_
const OUTRO = 4 * FPS_

const CHAPTERS = {
  registar: ['Regista o gasto', 'Valor, nota e categoria'],
  dividir: ['Divide com amigos', 'Escolhe quem foi e divide por igual'],
  confirmar: ['O amigo confirma', 'A Rita recebe o pedido e aceita'],
  receber: ['Quando devolvem', 'A app mostra o que fica pago'],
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
export const DEMO_DURATION = at + OUTRO

const Title = ({ vertical, title, sub, size = 1 }: { vertical: boolean; title: string; sub: string; size?: number }) => (
  <>
    <div style={{ fontSize: (vertical ? 76 : 78) * size, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.08 }}>{title}</div>
    <div style={{ fontSize: vertical ? 38 : 36, fontWeight: 500, color: SOFT, marginTop: 18, lineHeight: 1.35 }}>{sub}</div>
  </>
)

const Card = ({ vertical, children }: { vertical: boolean; children: React.ReactNode }) => {
  const frame = useCurrentFrame()
  const p = interpolate(frame, [0, 14], [0, 1], { ...clamp, easing: easeOut })
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: vertical ? 80 : 160 }}>
      <div style={{ opacity: p, transform: `translateY(${(1 - p) * 30}px)`, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>{children}</div>
    </AbsoluteFill>
  )
}

// O relógio é o da cena, para o mascote respirar, piscar e saltar.
const LiveMascot = ({ size }: { size: number }) => <Mascot size={size} frame={useCurrentFrame()} cheerAt={18} />

const Walkthrough = ({ vertical }: { vertical: boolean }) => {
  const frame = useCurrentFrame()
  const index = TIMED.findLastIndex((s) => frame >= s.from)
  const step = TIMED[index]
  if (!step || frame >= at) return null
  const before = TIMED[index - 1]
  const chapter = step.chapter as keyof typeof CHAPTERS
  const n = ORDER.indexOf(chapter)
  const [title, sub] = CHAPTERS[chapter]
  const chapterFrom = TIMED.find((s) => s.chapter === chapter)!.from
  const enter = interpolate(frame - chapterFrom, [0, 12], [0, 1], { ...clamp, easing: easeOut })
  const fade = step.fade && before ? interpolate(frame - step.from, [0, 8], [0, 1], { ...clamp, easing: easeOut }) : 1

  const screenW = vertical ? 600 : 428
  const k = screenW / 390
  const bezel = screenW * 0.032
  const screenH = (928 - CROP) * k
  const left = vertical ? (1080 - screenW) / 2 - bezel : 1120
  const top = vertical ? 440 : (1080 - screenH) / 2 - bezel

  const tapT = frame - (step.to - 12)
  const full: React.CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%' }

  return (
    <>
      <div
        style={{
          position: 'absolute',
          ...(vertical ? { left: 60, right: 60, top: 92, textAlign: 'center' as const } : { left: 140, width: 840, top: 360 }),
        }}
      >
        <div style={{ opacity: enter, transform: `translateY(${(1 - enter) * 22}px)` }}>
          <Title vertical={vertical} title={title} sub={sub} />
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 34, justifyContent: vertical ? 'center' : 'flex-start' }}>
          {ORDER.map((id, i) => (
            <div key={id} style={{ width: i === n ? 64 : 28, height: 7, borderRadius: 99, background: i <= n ? BLUE : 'rgba(255,255,255,0.2)' }} />
          ))}
        </div>
        {step.who === 'Rita' && (
          <div style={{ display: 'inline-block', marginTop: 26, padding: '10px 24px', borderRadius: 99, background: BLUE, fontSize: 28, fontWeight: 700 }}>Telemóvel da Rita</div>
        )}
      </div>
      <div
        style={{
          position: 'absolute',
          left,
          top,
          padding: bezel,
          borderRadius: screenW * 0.16,
          background: 'linear-gradient(150deg, #3a3f52, #0d0f18 55%, #22263a)',
          boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.16), 0 40px 90px rgba(0,4,30,0.55)',
        }}
      >
        <div style={{ position: 'relative', width: screenW, height: screenH, borderRadius: screenW * 0.13, overflow: 'hidden', background: '#121214' }}>
          <div style={{ position: 'absolute', left: 0, right: 0, top: (50 - CROP) * k, height: 844 * k }}>
            {fade < 1 && before && <Img src={staticFile(before.src)} style={full} />}
            <Img key={step.src} src={staticFile(step.src)} style={{ ...full, opacity: fade }} />
            {step.tap && tapT >= 0 && (
              <div
                style={{
                  position: 'absolute',
                  left: (step.tap.x - 27) * k,
                  top: (step.tap.y - 27) * k,
                  width: 54 * k,
                  height: 54 * k,
                  borderRadius: 999,
                  background: 'rgba(47,107,255,0.45)',
                  border: `${2.5 * k}px solid #fff`,
                  opacity: interpolate(tapT, [0, 4], [0, 1], clamp),
                  transform: `scale(${interpolate(tapT, [0, 6, 9, 12], [1.5, 1, 0.78, 0.95], clamp)})`,
                }}
              />
            )}
          </div>
          <StatusBar k={k} color="#121214" ink="#fff" />
          <div style={{ position: 'absolute', bottom: 8 * k, left: '50%', width: 134 * k, height: 5 * k, marginLeft: -67 * k, borderRadius: 99, background: '#fff' }} />
          <div style={{ position: 'absolute', top: screenW * 0.026, left: '50%', width: screenW * 0.3, height: screenW * 0.086, marginLeft: -screenW * 0.15, borderRadius: 99, background: '#000' }} />
        </div>
      </div>
    </>
  )
}

export const Demo = ({ vertical }: { vertical: boolean }) => {
  // A música desvanece no último segundo e meio em vez de cortar.
  const music = interpolate(useCurrentFrame(), [DEMO_DURATION - 45, DEMO_DURATION - 3], [0.42, 0], clamp)
  return (
  <AbsoluteFill style={{ background: `radial-gradient(120% 90% at 50% 45%, #14307f, ${NAVY} 55%, #000a38)`, fontFamily: 'Inter', color: '#fff', overflow: 'hidden' }}>
    <Sequence durationInFrames={INTRO}>
      <Card vertical={vertical}>
        <LiveMascot size={vertical ? 520 : 360} />
        <Title vertical={vertical} title="Como funciona a Stingy" sub="Um gasto dividido, do início ao fim" />
      </Card>
    </Sequence>
    <Walkthrough vertical={vertical} />
    <Sequence from={at}>
      <Card vertical={vertical}>
        <LiveMascot size={vertical ? 560 : 380} />
        <Title vertical={vertical} title="Stingy" sub="Instala pelo browser, sem App Store" size={1.5} />
      </Card>
    </Sequence>
    {/* 32 s da base musical a partir dos 10 s (compassos inteiros a 120 BPM), em ciclo. */}
    <Loop durationInFrames={32 * FPS_}>
      <Audio src={staticFile('music/groove.wav')} startFrom={10 * FPS_} endAt={42 * FPS_} volume={music} />
    </Loop>
    {TIMED.filter((s) => s.tap).map((s) => (
      <Sequence key={s.src} from={s.to - 4} durationInFrames={20}>
        <Audio src={staticFile('sfx/tap.wav')} volume={0.5} />
      </Sequence>
    ))}
  </AbsoluteFill>
  )
}
