// Toque num alvo da captura: um contorno fino com a forma do botão fecha-se sobre ele,
// o botão acende de leve no instante do toque e o contorno abre e desaparece.
// Nunca preenche o alvo, para o texto do botão continuar legível.
import { interpolate } from 'remotion'
import { clamp, easeOut } from './theme'

export const TAP_LEAD = 10 // frames de aproximação antes do toque
export const TAP_TAIL = 12 // frames do contorno a abrir depois do toque (o ecrã muda logo a seguir)

// Alvo em px CSS da captura: centro, tamanho e raio dos cantos (por omissão, o de um botão da app).
export type TapTarget = { x: number; y: number; w?: number; h?: number; r?: number }

export const TapMark = ({ t, target, k, lead = TAP_LEAD }: { t: number; target: TapTarget; k: number; lead?: number }) => {
  if (t < -lead || t > TAP_TAIL) return null
  const { x, y, w = 44, h = 44 } = target
  const r = target.r ?? Math.min(h / 2, 12)
  // Antes do toque encosta de fora (12 px → 3 px); depois abre até 16 px.
  const pad =
    t < 0
      ? interpolate(t, [-lead, 0], [12, 3], { ...clamp, easing: easeOut })
      : interpolate(t, [0, TAP_TAIL], [3, 14], { ...clamp, easing: easeOut })
  const opacity = t < 0 ? interpolate(t, [-lead, -lead / 2], [0, 1], clamp) : interpolate(t, [1, TAP_TAIL], [1, 0], { ...clamp, easing: easeOut })
  const press = interpolate(t, [-2, 0, 7], [0, 1, 0], clamp)
  const box = (inset: number): React.CSSProperties => ({
    position: 'absolute',
    left: (x - w / 2 - inset) * k,
    top: (y - h / 2 - inset) * k,
    width: (w + inset * 2) * k,
    height: (h + inset * 2) * k,
    borderRadius: (r + inset) * k, // raio concêntrico com o do botão
  })
  return (
    <>
      {press > 0 && <div style={{ ...box(0), background: `rgba(255,255,255,${0.14 * press})` }} />}
      <div
        style={{
          ...box(pad),
          border: `${1.75 * k}px solid rgba(255,255,255,0.92)`,
          boxShadow: `0 0 ${10 * k}px rgba(47,107,255,0.6), inset 0 0 ${6 * k}px rgba(47,107,255,0.35)`,
          opacity,
        }}
      />
    </>
  )
}
