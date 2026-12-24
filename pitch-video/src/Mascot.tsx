// O mascote da app (mesmos traços de src/components/mascotPaths.js), animado frame a
// frame: o CSS da app não corre num render do Remotion.
import { interpolate } from 'remotion'
// @ts-expect-error ficheiro JS da app, sem tipos
import { MASCOT_PATHS as P } from '../../src/components/mascotPaths'

const part = (origin: string, transform: string): React.CSSProperties => ({
  transformBox: 'fill-box',
  transformOrigin: origin,
  transform,
})

// `frame`: relógio da animação. `cheerAt`: frame em que salta e a moeda gira.
// `coin`: false quando a moeda anda fora das mãos dele (src/moeda).
export const Mascot = ({ size, frame, cheerAt, coin = true }: { size: number; frame: number; cheerAt?: number; coin?: boolean }) => {
  const t = cheerAt === undefined ? -1 : frame - cheerAt
  const cheering = t >= 0 && t <= 30
  const hop = cheering ? Math.sin((Math.PI * Math.min(t, 24)) / 24) : 0
  const spin = cheering ? Math.cos((Math.PI * 2 * Math.min(t, 24)) / 24) : 1
  const blink = interpolate(frame % 75, [60, 63, 66], [1, 0.08, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const spark = (Math.sin(frame / 5) + 1) / 2
  return (
    <svg viewBox="0 0 1024 1024" width={size} height={size} style={{ overflow: 'visible' }}>
      <g transform="translate(-88.5 -75.5) scale(0.48)">
        <g style={part('50% 100%', `translateY(${-hop * 130}px) scale(${1 + Math.sin(frame / 17) * 0.008}, ${1 + Math.sin(frame / 17) * 0.018 + hop * 0.03})`)}>
          <g style={part('100% 40%', `rotate(${Math.sin(frame / (cheering ? 3 : 13)) * 7 + 1}deg)`)}>
            <path d={P.tail} fill="#fff" fillRule="evenodd" />
          </g>
          <g style={part('50% 50%', `translateY(${Math.sin(frame / 11) * 9}px) rotate(${Math.sin(frame / 11) * 2.5}deg)`)}>
            <g style={part('50% 50%', `scaleX(${spin})`)} opacity={coin ? 1 : 0}>
              <path d={P.blue} fill="#2f6bff" />
              {/* Contra-espelhado: o € lê-se direito também no verso. */}
              <path d={P.euro} fill="#fff" fillRule="evenodd" style={part('50% 50%', `scaleX(${spin < 0 ? -1 : 1})`)} />
            </g>
          </g>
          <g style={part('55% 100%', `rotate(${Math.sin(frame / 23) * 2.4}deg)`)}>
            <path d={P.head} fill="#fff" fillRule="evenodd" />
            <g style={part('50% 50%', `scaleY(${blink})`)}>
              {P.eyes.map((d: string) => (
                <path key={d} d={d} fill="#fff" fillRule="evenodd" />
              ))}
            </g>
          </g>
          {P.paws.map((d: string) => (
            <path key={d} d={d} fill="#fff" fillRule="evenodd" style={part('50% 60%', `scale(${1 + hop * 0.1})`)} />
          ))}
          <g style={{ ...part('0% 100%', `scale(${0.85 + spark * 0.3})`), opacity: 0.4 + spark * 0.6 }}>
            {P.sparks.map((d: string) => (
              <path key={d} d={d} fill="#fff" fillRule="evenodd" />
            ))}
          </g>
        </g>
      </g>
    </svg>
  )
}
