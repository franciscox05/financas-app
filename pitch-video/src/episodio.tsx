// Moldura comum dos episódios de "Tens um amigo assim": fundo, pergunta de abertura, fecho e som.
import { AbsoluteFill, Audio, interpolate, staticFile, useCurrentFrame } from 'remotion'
import { BLUE, End, NAVY, Rise, clamp, ease, inOut, page, useDisplayFont } from './partes'

type Props = { name: string; titleOut: number; end: number; tagline: number; sound: boolean; children: React.ReactNode }
export const Episode = ({ name, titleOut, end, tagline, sound, children }: Props) => {
  useDisplayFont()
  const f = useCurrentFrame()
  const title = 1 - ease(f, titleOut - 10, titleOut + 8)
  const wipe = ease(f, end, end + 34, inOut)
  return (
    <AbsoluteFill style={{ ...page, background: BLUE }}>
      <div style={{ position: 'absolute', left: 84, top: 300, opacity: title, transform: `translateY(${(1 - title) * -120}px)` }}>
        <Rise at={-40} size={138}>
          Tens um
        </Rise>
        <Rise at={-40} size={138}>
          amigo assim?
        </Rise>
      </div>
      {children}
      {f >= end && (
        <AbsoluteFill style={{ background: NAVY, transform: `translateY(${interpolate(wipe, [0, 1], [100, 0], clamp)}%)` }}>
          <End at={end + 8} tagline={tagline} vertical />
        </AbsoluteFill>
      )}
      {sound && <Audio src={staticFile(`music/${name}.wav`)} />}
    </AbsoluteFill>
  )
}
