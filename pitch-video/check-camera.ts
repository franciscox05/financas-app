// Verifica que cada toque e cada contorno do pitch ficam à vista com a câmara desse
// instante, em 16:9 e em vertical (em vertical, também abaixo da zona das legendas).
// Uso: npm run check:camera
import { placement } from './src/Phone'
import { FPS, HIGHLIGHTS, TAPS } from './src/timeline'

const FORMATS = [
  { name: '16:9', vertical: false, width: 1920, height: 1080, top: 0 },
  { name: '9:16', vertical: true, width: 1080, height: 1920, top: 610 }, // por baixo da sombra das legendas (cresce com o zoom)
]
const MARGIN = 16
let fails = 0

for (const f of FORMATS) {
  const inside = (frame: number, label: string, x0: number, y0: number, x1: number, y1: number) => {
    const { toScreen } = placement(frame, FPS, f.vertical, f.width, f.height)
    const a = toScreen(x0, y0)
    const b = toScreen(x1, y1)
    const ok = a.x >= MARGIN && b.x <= f.width - MARGIN && a.y >= f.top && b.y <= f.height - MARGIN
    if (!ok) {
      fails++
      console.log(`${f.name} ${label} @${(frame / FPS).toFixed(2)}s fora: ${Math.round(a.x)},${Math.round(a.y)} → ${Math.round(b.x)},${Math.round(b.y)}`)
    }
  }
  for (const t of TAPS) {
    const w = t.w ?? 44
    const h = t.h ?? 44
    for (const at of [t.at - 6, t.at]) inside(at, `toque ${t.x},${t.y}`, t.x - w / 2, t.y - h / 2, t.x + w / 2, t.y + h / 2)
  }
  for (const h of HIGHLIGHTS) {
    // A meio do contorno a câmara já assentou; no início pode ainda estar a chegar.
    const mid = Math.round((h.from + h.to) / 2)
    inside(mid, `contorno ${h.box.x},${h.box.y}`, h.box.x, h.box.y, h.box.x + h.box.width, h.box.y + h.box.height)
  }
}
console.log(fails ? `${fails} fora de vista` : 'toques e contornos à vista')
process.exitCode = fails ? 1 : 0
