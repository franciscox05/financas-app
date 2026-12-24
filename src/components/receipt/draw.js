import { t } from '../../i18n'
import { twoLines } from '../../lib/receipt'
import { write } from '../year/engrave'
import { INKS } from '../year/inks'
import { mascot } from '../year/note'

// O talão em papel, o mesmo no ecrã e na imagem que se partilha. Só desenha: os textos chegam prontos
// (lib/receipt.js). Medidas em unidades de papel; SCALE dá os píxeis.
const MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, 'Roboto Mono', monospace"
const WIDTH = 720
const SCALE = 1.5
const EDGE = 48
const RIGHT = WIDTH - EDGE
const TOOTH = 16
const PAPER = '#fdfdff'
const INK = '#0b1233'
const SOFT = '#565c78' // 6:1 sobre o papel
const STAMP = { width: 300, height: 116, tilt: -7, color: '#2f6bff' }

const mono = (ctx, text, x, y, options) => write(ctx, text, x, y, { color: INK, size: 30, weight: 500, align: 'left', font: MONO, ...options })

function dashes(ctx, y) {
  ctx.save()
  ctx.strokeStyle = INK
  ctx.lineWidth = 2
  ctx.setLineDash([10, 8])
  ctx.beginPath()
  ctx.moveTo(EDGE, y)
  ctx.lineTo(RIGHT, y)
  ctx.stroke()
  ctx.restore()
}

// O valor nunca se corta; o nome fica com o espaço que sobra e, se não couber, segue na linha de baixo.
function row(ctx, { label, detail, value }, y, { size = 30, weight = 500 } = {}) {
  mono(ctx, value, RIGHT, y, { size, weight, align: 'right' })
  const max = RIGHT - EDGE - ctx.measureText(value).width - 24
  const [first, second] = twoLines(label, (text) => ctx.measureText(text).width <= max)
  mono(ctx, first, EDGE, y, { size, weight, max })
  if (second) {
    y += 36
    mono(ctx, second, EDGE, y, { size, weight, max: RIGHT - EDGE })
  }
  if (detail) mono(ctx, detail, EDGE, y + 34, { size: 26, color: SOFT, max: RIGHT - EDGE })
  return y + (detail ? 80 : 48)
}

// Um traço por dia do mês, com a grossura a valer o que se gastou nesse dia.
function dayBars(ctx, days, y) {
  const step = (RIGHT - EDGE) / days.length
  const most = Math.max(...days)
  ctx.fillStyle = INK
  days.forEach((spent, i) => {
    const width = spent > 0 ? 3 + (spent / most) * (step - 7) : 1
    ctx.fillRect(EDGE + (i + 0.5) * step - width / 2, y, width, 84)
  })
}

// Escreve o talão todo e devolve onde acabou e onde cai o carimbo.
function print(ctx, { title, subtitle, lines, sums, total, days, stamp }) {
  ctx.fillStyle = INKS.navy.ink
  ctx.beginPath()
  ctx.roundRect(WIDTH / 2 - 44, 52, 88, 88, 24)
  ctx.fill()
  mascot(ctx, WIDTH / 2, 96, 76)
  const middle = { align: 'center', max: RIGHT - EDGE }
  ctx.font = `700 42px ${MONO}`
  let y = 150
  for (const line of twoLines(title, (text) => ctx.measureText(text).width <= middle.max)) {
    y += 48
    mono(ctx, line, WIDTH / 2, y, { ...middle, size: 42, weight: 700 })
  }
  mono(ctx, subtitle, WIDTH / 2, y + 42, { ...middle, size: 26, color: SOFT })

  dashes(ctx, y + 78)
  y += 132
  for (const line of lines) y = row(ctx, line, y)
  if (lines.length > 0) {
    dashes(ctx, y - 14)
    y += 40
  }
  for (const line of sums) y = row(ctx, line, y)

  // O número grande encolhe até caber na largura do papel.
  mono(ctx, total.label.toUpperCase(), EDGE, y + 14, { weight: 700, max: RIGHT - EDGE })
  y += 92
  ctx.font = `700 76px ${MONO}`
  mono(ctx, total.value, RIGHT, y, { size: Math.min(76, (76 * (RIGHT - EDGE)) / ctx.measureText(total.value).width), weight: 700, align: 'right' })
  y += 34

  let place = null
  if (stamp) {
    place = { x: EDGE + 6, y: y + 14 }
    y += STAMP.height + 40
  }
  if (days) {
    dashes(ctx, y + 4)
    dayBars(ctx, days, y + 40)
    mono(ctx, t('tal.days'), WIDTH / 2, y + 162, { ...middle, size: 22, color: SOFT })
    y += 176
  }
  return { height: y + 44, place }
}

// Papel com picotado em cima e em baixo.
function outline(height) {
  const path = new Path2D()
  const teeth = WIDTH / TOOTH
  path.moveTo(0, TOOTH / 2)
  for (let i = 1; i <= teeth; i += 1) path.lineTo(i * TOOTH, i % 2 ? 0 : TOOTH / 2)
  for (let i = teeth; i >= 0; i -= 1) path.lineTo(i * TOOTH, height - (i % 2 ? 0 : TOOTH / 2))
  path.closePath()
  return path
}

// Tamanho do papel e lugar do carimbo, em percentagem, para a folha o pôr por cima.
export function measure(receipt) {
  const { height, place } = print(document.createElement('canvas').getContext('2d'), receipt)
  const share = (value, of) => `${(value / of) * 100}%`
  return {
    height,
    stamp: place && { left: share(place.x, WIDTH), top: share(place.y, height), width: share(STAMP.width, WIDTH), rotate: `${STAMP.tilt}deg` },
  }
}

export function drawPaper(canvas, receipt) {
  const { height } = measure(receipt)
  canvas.width = WIDTH * SCALE
  canvas.height = Math.ceil(height * SCALE)
  const ctx = canvas.getContext('2d')
  ctx.scale(SCALE, SCALE)
  ctx.fillStyle = PAPER
  ctx.fill(outline(height))
  print(ctx, receipt)
}

export function drawStamp(canvas, word) {
  const { width, height, color } = STAMP
  canvas.width = width * SCALE
  canvas.height = height * SCALE
  const ctx = canvas.getContext('2d')
  ctx.scale(SCALE, SCALE)
  ctx.strokeStyle = color
  ctx.lineWidth = 7
  ctx.beginPath()
  ctx.roundRect(5, 5, width - 10, height - 10, 16)
  ctx.stroke()
  const text = word.toUpperCase()
  ctx.font = `800 72px ${MONO}`
  const size = Math.min(72, (72 * (width - 44)) / ctx.measureText(text).width)
  mono(ctx, text, width / 2, height / 2 + size * 0.35, { size, weight: 800, align: 'center', color })
  // Tinta com falhas, sempre as mesmas.
  ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 260; i += 1) {
    const speck = 0.8 + ((i * 7) % 10) / 5
    ctx.globalAlpha = 0.25 + ((i * 3) % 7) / 10
    ctx.fillRect((i * 97.13) % width, (i * 53.71) % height, speck, speck)
  }
}

// A imagem que se partilha: o papel já carimbado, em cima da mesa azul-marinho.
export async function receiptFile(receipt, name) {
  const paper = document.createElement('canvas')
  drawPaper(paper, receipt)
  const margin = 84
  const canvas = document.createElement('canvas')
  canvas.width = paper.width + margin * 2
  canvas.height = paper.height + margin * 2
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = INKS.navy.ink
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.save()
  ctx.shadowColor = 'rgb(0 0 0 / 0.45)'
  ctx.shadowBlur = 48
  ctx.shadowOffsetY = 18
  ctx.drawImage(paper, margin, margin)
  ctx.restore()
  if (receipt.stamp) {
    const stamp = document.createElement('canvas')
    drawStamp(stamp, receipt.stamp)
    const { place } = print(document.createElement('canvas').getContext('2d'), receipt)
    ctx.translate(margin + place.x * SCALE + stamp.width / 2, margin + place.y * SCALE + stamp.height / 2)
    ctx.rotate((STAMP.tilt * Math.PI) / 180)
    ctx.drawImage(stamp, -stamp.width / 2, -stamp.height / 2)
  }
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('sem imagem')
  return new File([blob], name, { type: 'image/png' })
}
