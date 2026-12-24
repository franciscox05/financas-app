import { useEffect, useRef } from 'react'

const DRAW_MS = 1400

// Um desenho que ocupa o espaço que lhe dão e se vai gravando ao aparecer (de uma vez, com movimento
// reduzido). `draw(ctx, largura, altura, k, from)` tem de vir de um useMemo: quando muda, desenha-se outra
// vez. `k` (0 a 1) é até onde se grava. Com `adds` não se apaga a imagem anterior, desenha-se só o que falta
// a partir de `from`: é o que deixa gravar milhares de traços sem engasgar.
export default function Engraving({ draw, label, still = false, adds = false, className = '' }) {
  const ref = useRef(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas.getContext('2d')
    const instant = still || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let k = instant ? 1 : 0
    let start = null
    let frame = 0

    function paint(before = 0) {
      const { clientWidth: w, clientHeight: h } = canvas
      const ratio = Math.min(window.devicePixelRatio || 1, 3)
      const [width, height] = [Math.round(w * ratio), Math.round(h * ratio)]
      const resized = canvas.width !== width || canvas.height !== height
      if (resized) Object.assign(canvas, { width, height })
      if (width === 0 || height === 0) return
      const from = adds && !resized ? before : 0
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      if (from === 0) ctx.clearRect(0, 0, w, h)
      draw(ctx, w, h, k, from)
    }

    function step(now) {
      start ??= now
      const before = k
      k = Math.min(1, (now - start) / DRAW_MS)
      paint(before)
      if (k < 1) frame = requestAnimationFrame(step)
    }

    const observer = new ResizeObserver(() => {
      if (k === 1) paint()
    })
    observer.observe(canvas)
    if (!instant) frame = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [draw, still, adds])

  return <canvas ref={ref} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} className={`yr-canvas ${className}`} />
}
