import { MASCOT_PATHS as P } from '../mascotPaths'
import { FONT, engraved, write } from './engrave'
import { drawWaves, drawYearRosette } from './rosette'

// "A tua nota de 2026": a imagem do ano que se partilha, feita no aparelho. Só desenha: os textos chegam
// prontos e nenhum leva valores. Não imita nenhuma nota verdadeira.
const WIDTH = 1080
const HEIGHT = 1920
const EDGE = 76
const INNER = WIDTH - EDGE * 2
const INK = '#14224d'
const NAVY = '#0e1d3d' // o do azulejo do mascote
const ROSETTE = ['#1f56a6', '#b3303f', '#c08a16', '#2b7a4c']

function blend(ctx, x, y, colors) {
  const gradient = ctx.createLinearGradient(0, 0, x, y)
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color))
  return gradient
}

// O mascote com os traços de Mascot.jsx, sem mexer em nenhum.
export function mascot(ctx, x, y, size) {
  ctx.save()
  ctx.translate(x - size / 2, y - size / 2)
  ctx.scale(size / 1024, size / 1024)
  ctx.translate(-88.5, -75.5)
  ctx.scale(0.48, 0.48)
  const fill = (path, color, rule) => {
    ctx.fillStyle = color
    ctx.fill(new Path2D(path), rule)
  }
  fill(P.tail, '#fff', 'evenodd')
  fill(P.blue, '#2f6bff', 'nonzero')
  for (const path of [P.euro, P.head, ...P.eyes, ...P.paws, ...P.sparks]) fill(path, '#fff', 'evenodd')
  ctx.restore()
}

function medallion(ctx, months, letters, x, y, radius) {
  const edge = drawYearRosette(ctx, months, { x, y, radius, colors: ROSETTE, width: 1.4 })
  letters.forEach((letter, i) => {
    const angle = (i / 12) * Math.PI * 2
    const r = radius * edge(angle) + 30
    write(ctx, letter, x + r * Math.sin(angle), y - r * Math.cos(angle) + 10, { color: INK, size: 28 })
  })
  const face = radius * 0.38
  ctx.fillStyle = NAVY
  ctx.beginPath()
  ctx.arc(x, y, face, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#f9e9d8'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(x, y, face - 10, 0, Math.PI * 2)
  ctx.stroke()
  mascot(ctx, x, y, face * 1.72)
}

// Microtexto, como nas notas: ao longe é uma linha, de perto lê-se.
function microtext(ctx, text, y) {
  ctx.font = `700 11px ${FONT}`
  ctx.fillStyle = INK
  ctx.textAlign = 'left'
  const { width } = ctx.measureText(text)
  const gaps = Math.floor((INNER - width) / (width + 6))
  for (let i = 0; i <= gaps; i += 1) ctx.fillText(text, EDGE + (i * (INNER - width)) / gaps, y)
}

// O ano de margem a margem, seja qual for a letra do aparelho.
function yearSize(ctx, year) {
  ctx.font = `800 100px ${FONT}`
  return Math.min(400, (100 * INNER) / ctx.measureText(year).width)
}

export function drawNote(canvas, { year, serial, months, letters, title, reason, facts }) {
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = blend(ctx, WIDTH * 0.4, HEIGHT, ['#f8ecc9', '#f7dcd3', '#cfe0f3'])
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  drawWaves(ctx, WIDTH, HEIGHT, { color: blend(ctx, WIDTH, HEIGHT, ['#c9962b', '#c25a5f', '#3a73b8']), alpha: 0.32, gap: 8, scale: 1.5 })

  const right = WIDTH - EDGE
  write(ctx, 'Stingy', EDGE, 130, { color: INK, size: 50, weight: 800, align: 'left' })
  write(ctx, serial, right, 128, { color: INK, size: 34, weight: 600, align: 'right' })
  engraved(ctx, year, WIDTH / 2, 448, { size: yearSize(ctx, year), color: INK, gap: 9, outline: 5 })
  medallion(ctx, months, letters, WIDTH / 2, 940, 420)
  write(ctx, title, EDGE, 1480, { color: INK, size: 80, weight: 800, align: 'left', max: INNER })
  write(ctx, reason, EDGE, 1538, { color: INK, size: 38, weight: 500, align: 'left', max: INNER })
  microtext(ctx, `STINGY ${year}`, 1590)
  facts.forEach(([label, value], i) => {
    const y = 1656 + i * 62
    write(ctx, label, EDGE, y, { color: INK, size: 36, weight: 500, align: 'left' })
    write(ctx, value, right, y, { color: INK, size: 40, weight: 800, align: 'right', max: 520 })
  })
}

export function noteFile(note, name) {
  const canvas = document.createElement('canvas')
  drawNote(canvas, note)
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(new File([blob], name, { type: 'image/png' })) : reject(new Error('sem imagem'))), 'image/png')
  })
}
