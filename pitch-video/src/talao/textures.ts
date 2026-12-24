// Papel, carimbo, telemóvel e cartões da app, desenhados em canvas para servirem de textura.
import marks from '../duas/marks.json'
import { BILL } from './timeline'

export const DENSITY = 2.4 // píxeis de textura por unidade (o vídeo é desenhado ao dobro, com zoom até 1,2)
export const MARGIN = 12 // folga à volta do papel para caberem os dentes do rasgão
export const INK = '#0b1233'
export const MONO = 'Talao Mono'
export const DISPLAY = 'Talao Display'

export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const makeCanvas = (w: number, h: number) => {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w)
  canvas.height = Math.round(h)
  return { canvas, ctx: canvas.getContext('2d')! }
}

// Perfil do rasgão: os dentes do picotado com falhas. A mesma semente dá as duas metades.
const jagged = (seed: number, length: number) => {
  const random = rng(seed)
  const points: [number, number][] = []
  for (let x = -MARGIN; x <= length + MARGIN; x += 5 + random() * 3) {
    points.push([x, (points.length % 2 ? 3.2 : -3.2) + (random() - 0.5) * 5])
  }
  points.push([length + MARGIN * 2, 0])
  return points
}

// Lado: semente (rasgado) ou null (cortado a direito).
export type Edges = { top?: number | null; bottom?: number | null; left?: number | null; right?: number | null }

export const paper = (w: number, h: number, edges: Edges, paint: (ctx: CanvasRenderingContext2D) => void, seed = 1) => {
  const { canvas, ctx } = makeCanvas((w + MARGIN * 2) * DENSITY, (h + MARGIN * 2) * DENSITY)
  ctx.scale(DENSITY, DENSITY)
  ctx.translate(MARGIN, MARGIN)
  const side = (s: number | null | undefined, length: number) => (s == null ? ([[0, 0], [length, 0]] as [number, number][]) : jagged(s, length))
  const clampTo = (v: number, max: number) => Math.min(max, Math.max(0, v))
  const outline = new Path2D()
  side(edges.top, w).forEach(([x, d], i) => (i ? outline.lineTo(clampTo(x, w), d) : outline.moveTo(clampTo(x, w), d)))
  side(edges.right, h).forEach(([y, d]) => outline.lineTo(w + d, clampTo(y, h)))
  side(edges.bottom, w).slice().reverse().forEach(([x, d]) => outline.lineTo(clampTo(x, w), h + d))
  side(edges.left, h).slice().reverse().forEach(([y, d]) => outline.lineTo(d, clampTo(y, h)))
  outline.closePath()
  ctx.fillStyle = '#fdfdff'
  ctx.fill(outline)

  // Grão do papel, quase invisível de longe.
  const random = rng(seed * 97 + 5)
  ctx.save()
  ctx.clip(outline)
  for (let i = 0; i < (w * h) / 55; i++) {
    ctx.fillStyle = random() > 0.5 ? 'rgba(20,30,90,0.035)' : 'rgba(255,255,255,0.5)'
    ctx.fillRect(random() * w, random() * h, 1 + random() * 5, 0.6)
  }
  ctx.restore()

  // Tinta à parte, com falhas de impressão térmica.
  const ink = makeCanvas(canvas.width, canvas.height)
  ink.ctx.scale(DENSITY, DENSITY)
  ink.ctx.translate(MARGIN, MARGIN)
  ink.ctx.fillStyle = INK
  ink.ctx.strokeStyle = INK
  ink.ctx.textBaseline = 'alphabetic'
  paint(ink.ctx)
  ink.ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < (w * h) / 60; i++) {
    ink.ctx.fillStyle = `rgba(0,0,0,${0.15 + random() * 0.45})`
    ink.ctx.fillRect(random() * w, random() * h, 0.7, 0.7)
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.drawImage(ink.canvas, 0, 0)
  return canvas
}

export const text = (ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, o: { bold?: boolean; font?: string; align?: CanvasTextAlign; alpha?: number } = {}) => {
  ctx.font = `${o.bold ? 700 : 400} ${size}px "${o.font ?? MONO}"`
  ctx.textAlign = o.align ?? 'left'
  ctx.globalAlpha = o.alpha ?? 1
  ctx.fillText(value, x, y)
  ctx.globalAlpha = 1
}
export const dashes = (ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) => {
  ctx.save()
  ctx.lineWidth = 2.5
  ctx.setLineDash([11, 9])
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
  ctx.restore()
}

export const paintHeader = (w: number, h: number) => (ctx: CanvasRenderingContext2D) => {
  const p = 44
  text(ctx, 'SUSHI COM A MALTA', w / 2, 72, w > 700 ? 48 : 40, { bold: true, align: 'center' })
  text(ctx, '09/12/2026  22:30', w / 2, 116, 28, { align: 'center', alpha: 0.75 })
  dashes(ctx, p, 146, w - p, 146)
  const step = (h - 146 - 176) / BILL.length
  BILL.forEach(([name, value], i) => {
    const y = 146 + step * (i + 0.86)
    text(ctx, name, p, y, 32)
    text(ctx, value, w - p, y, 32, { align: 'right' })
  })
  dashes(ctx, p, h - 160, w - p, h - 160)
  text(ctx, 'TOTAL', p, h - 54, 40, { bold: true })
  text(ctx, '60,00 €', w - p, h - 46, w > 700 ? 112 : 84, { bold: true, align: 'right' })
}

export const paintCoupon = (w: number, h: number, who: string, what: string, amount: string, stampRoom = false) => (ctx: CanvasRenderingContext2D) => {
  if (w > h) {
    const p = 44
    text(ctx, who, p, h / 2 + 2, 62, { bold: true, font: DISPLAY })
    text(ctx, what, p, h / 2 + 46, 28, { alpha: 0.75 })
    text(ctx, amount, w - p, h / 2 + 24, stampRoom ? 62 : 78, { bold: true, align: 'right' })
    return
  }
  // Vertical (16:9)
  text(ctx, who, w / 2, 110, 62, { bold: true, font: DISPLAY, align: 'center' })
  what.split('|').forEach((line, i) => text(ctx, line, w / 2, 162 + i * 34, 27, { align: 'center', alpha: 0.75 }))
  if (!stampRoom) dashes(ctx, 34, h - 170, w - 34, h - 170)
  text(ctx, amount, w / 2, h - (stampRoom ? 62 : 76), 58, { bold: true, align: 'center' })
}

export const paintMonth = (w: number, h: number, name: string, amount: string) => (ctx: CanvasRenderingContext2D) => {
  text(ctx, name, 30, 56, 30)
  dashes(ctx, 30, 84, w - 30, 84)
  text(ctx, amount, w - 30, h - 36, amount.length > 8 ? 58 : 64, { bold: true, align: 'right' })
}

export const paintEnd = (w: number, h: number, vertical: boolean, tagline: [string, string] = ['Contas certas', 'entre amigos.']) => (ctx: CanvasRenderingContext2D) => {
  if (vertical) {
    text(ctx, 'Stingy', w / 2, 330, 230, { bold: true, font: DISPLAY, align: 'center' })
    text(ctx, tagline[0], w / 2, 430, 62, { bold: true, font: DISPLAY, align: 'center' })
    text(ctx, tagline[1], w / 2, 500, 62, { bold: true, font: DISPLAY, align: 'center' })
    dashes(ctx, 60, 556, w - 60, 556)
    text(ctx, 'Instala pelo browser,', w / 2, 618, 36, { align: 'center' })
    text(ctx, 'sem App Store', w / 2, 666, 36, { align: 'center' })
    return
  }
  const x = 84
  text(ctx, 'Stingy', x - 8, 230, 240, { bold: true, font: DISPLAY })
  text(ctx, tagline.join(' '), x, 326, 58, { bold: true, font: DISPLAY })
  dashes(ctx, x, 372, w - 70, 372)
  text(ctx, 'Instala pelo browser, sem App Store', x, 432, 34)
}

// Carimbo: tinta azul com falhas.
export const stampInk = (w: number, h: number, seed: number, word = 'PAGO', size = 0.68) => {
  const { canvas, ctx } = makeCanvas(w * DENSITY, h * DENSITY)
  ctx.scale(DENSITY, DENSITY)
  ctx.strokeStyle = ctx.fillStyle = '#2f6bff'
  ctx.lineWidth = 9
  ctx.beginPath()
  ctx.roundRect(8, 8, w - 16, h - 16, 20)
  ctx.stroke()
  ctx.font = `700 ${h * size}px "${DISPLAY}"`
  ctx.textAlign = 'center'
  ctx.fillText(word, w / 2, h * (0.5 + (size / 0.68) * 0.235))
  ctx.globalCompositeOperation = 'destination-out'
  const random = rng(seed)
  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = `rgba(0,0,0,${random() * 0.8})`
    const s = random() ** 3 * 4 + 0.5
    ctx.fillRect(random() * w, random() * h, s, s)
  }
  return canvas
}

// Recorte de uma captura da app (px da imagem) com cantos redondos.
export const crop = (img: HTMLImageElement, x: number, y: number, w: number, h: number, radius: number) => {
  const { canvas, ctx } = makeCanvas(w, h)
  ctx.beginPath()
  ctx.roundRect(0, 0, w, h, radius)
  ctx.clip()
  ctx.drawImage(img, x, y, w, h, 0, 0, w, h)
  return canvas
}

// Telemóvel deitado na mesa. `empty`: a linha do sushi ainda não chegou.
export const BEZEL = 10 // px CSS
const line = marks['rita-antes-linha']
export const ROW = { x: line.x, y: line.y, w: line.width, h: line.height } // linha do sushi na captura (px CSS)
// Recorte de uma captura pela caixa de um elemento (px CSS; as capturas têm 3x).
export const area = (img: HTMLImageElement, b: { x: number; y: number; width: number; height: number }, radius = 22) => crop(img, b.x * 3, b.y * 3, b.width * 3, b.height * 3, radius * 3)
export const phone = (img: HTMLImageElement, empty = false) => {
  const k = 3
  const { canvas, ctx } = makeCanvas((390 + BEZEL * 2) * k, (844 + BEZEL * 2) * k)
  ctx.scale(k, k)
  ctx.fillStyle = '#2b3352'
  ctx.beginPath()
  ctx.roundRect(0, 0, 390 + BEZEL * 2, 844 + BEZEL * 2, 58)
  ctx.fill()
  ctx.fillStyle = '#05060c'
  ctx.beginPath()
  ctx.roundRect(2, 2, 386 + BEZEL * 2, 840 + BEZEL * 2, 56)
  ctx.fill()
  ctx.translate(BEZEL, BEZEL)
  ctx.beginPath()
  ctx.roundRect(0, 0, 390, 844, 48)
  ctx.clip()
  ctx.drawImage(img, 0, 0, 390, 844)
  // Barra das horas, no espaço que a app deixa livre em cima.
  ctx.fillStyle = '#fff'
  ctx.font = `700 15px "${DISPLAY}"`
  ctx.fillText('9:41', 34, 24)
  ctx.beginPath()
  ctx.roundRect(330, 13, 24, 12, 3.5)
  ctx.fill()
  if (empty) {
    ctx.fillStyle = '#000'
    ctx.fillRect(ROW.x, ROW.y, ROW.w, ROW.h)
    ctx.fillStyle = '#1c1c1e'
    ctx.beginPath()
    ctx.roundRect(ROW.x, ROW.y, ROW.w, ROW.h + 1, [22, 22, 0, 0])
    ctx.fill()
  }
  return canvas
}
