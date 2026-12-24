import { drawYearRosette, lobes, strokeRosette } from './rosette'

// Os desenhos das histórias, todos em traço fino como a gravura de uma nota. Cada função recebe os números
// e a tinta e devolve `(ctx, largura, altura, k)`, em que `k` (0 a 1) é até onde se grava. As três rosetas
// recebem ainda `from`: até onde já estava gravado (`adds`, em Engraving.jsx).

const TAU = Math.PI * 2
const GOLDEN = Math.PI * (3 - Math.sqrt(5))
export const FONT = "ui-rounded, 'SF Pro Rounded', system-ui, -apple-system, 'Segoe UI', sans-serif"

const clamp = (v) => Math.min(1, Math.max(0, v))
const ease = (k) => 1 - (1 - clamp(k)) ** 3
// Os elementos entram uns atrás dos outros: quanto do elemento `i` de `n` já se vê.
const turn = (k, i, n) => ease((k * 1.5 - i / n) * 2)

export function write(ctx, text, x, y, { color, size = 12, weight = 700, align = 'center', max = Infinity, font = FONT }) {
  ctx.font = `${weight} ${size}px ${font}`
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'alphabetic'
  const letters = [...text]
  let shown = text
  while (letters.length > 1 && ctx.measureText(shown).width > max) {
    letters.pop()
    shown = `${letters.join('').trimEnd()}…`
  }
  ctx.fillText(shown, x, y)
}

function disc(ctx, x, y, r) {
  ctx.beginPath()
  ctx.arc(x, y, Math.max(0, r), 0, TAU)
}

// Coluna de linhas empilhadas: a altura é o valor.
function hatch(ctx, x, base, width, height) {
  if (height <= 0) return
  ctx.beginPath()
  for (let y = 0; y < height - 2; y += 4) {
    ctx.moveTo(x, base - y)
    ctx.lineTo(x + width, base - y)
  }
  ctx.moveTo(x, base - height)
  ctx.lineTo(x + width, base - height)
  ctx.stroke()
}

export const drawYear = (months, { line, pale }) => (ctx, w, h, k, from) => {
  drawYearRosette(ctx, months, { x: w / 2, y: h / 2, radius: Math.min(w * 0.6, h / 2 - 2), colors: [line, pale, line, line], width: 0.9 }, k, from)
}

// Um ponto por dia, doze colunas de meses. Com gastos: cheio, com a área a valer o dinheiro. Sem gastos: anel.
export const drawDays = ({ calendar, pause, top }, letters, { line, pale }) => {
  const spent = calendar.map((d) => d.spent).filter((v) => v > 0).sort((a, b) => a - b)
  // Um dia muito caro não pode encolher os outros todos.
  const full = spent[Math.floor(spent.length * 0.95)] || 1
  return (ctx, w, h, k) => {
    const dx = w / 12
    const dy = (h - 24) / 31
    const most = Math.min(dx, dy) / 2
    const place = (iso) => [(Number(iso.slice(5, 7)) - 0.5) * dx, 24 + (Number(iso.slice(8)) - 0.5) * dy]
    letters.forEach((letter, i) => write(ctx, letter, (i + 0.5) * dx, 11, { color: pale, size: 12 }))
    const seen = calendar.slice(0, Math.ceil(calendar.length * k))
    if (pause) {
      ctx.strokeStyle = pale
      ctx.globalAlpha = 0.32
      ctx.lineCap = 'round'
      ctx.lineWidth = most * 2.1
      ctx.beginPath()
      for (const { date } of seen) {
        if (date < pause.from || date > pause.to) continue
        const [x, y] = place(date)
        if (date === pause.from || date.endsWith('-01')) ctx.moveTo(x, y)
        ctx.lineTo(x, y)
      }
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    for (const day of seen) {
      const [x, y] = place(day.date)
      if (day.spent > 0) {
        disc(ctx, x, y, most * (0.42 + 0.58 * Math.sqrt(Math.min(1, day.spent / full))))
        ctx.fillStyle = day.date === top?.date ? pale : line
        ctx.fill()
      } else {
        disc(ctx, x, y, most * 0.36)
        ctx.strokeStyle = pale
        ctx.lineWidth = 1.1
        ctx.stroke()
      }
    }
  }
}

function coin(ctx, x, y, r, symbol, { ink, line, pale }, { solid = false, extra = false } = {}) {
  ctx.lineWidth = 1.4
  ctx.strokeStyle = solid || extra ? pale : line
  if (extra) ctx.setLineDash([4, 4])
  disc(ctx, x, y, r)
  if (solid) {
    ctx.fillStyle = pale
    ctx.fill()
    ctx.strokeStyle = ink
  }
  ctx.stroke()
  ctx.setLineDash([])
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let i = 0; i < 40; i += 1) {
    const a = (i / 40) * TAU
    ctx.moveTo(x + r * 0.84 * Math.cos(a), y + r * 0.84 * Math.sin(a))
    ctx.lineTo(x + r * 0.95 * Math.cos(a), y + r * 0.95 * Math.sin(a))
  }
  ctx.stroke()
  write(ctx, symbol, x, y + r * 0.3, { color: solid ? ink : extra ? pale : line, size: r * 0.86, weight: 800 })
}

// Dez moedas: por cada dez que entraram, as que saíram ficam só com o contorno e as que sobraram cheias. As
// que saíram a mais vêm a tracejado. `spent` é quantas saíram. Arrumam-se em favo, 3-4-3.
const COINS_MAX = 20
export const drawCoins = (spent, symbol, ink) => (ctx, w, h, k) => {
  const count = Math.max(10, Math.ceil(Math.min(COINS_MAX, spent)))
  const cells = []
  for (let row = 0; cells.length < count; row += 1) {
    const wide = row % 2 === 0 ? 3 : 4
    for (let i = 0; i < wide && cells.length < count; i += 1) cells.push([i - (wide - 1) / 2, row])
  }
  const rows = cells.at(-1)[1] + 1
  const size = Math.min(w / 4, h / (1 + (rows - 1) * 0.87))
  const r = size * 0.46
  for (let i = 0; i < count; i += 1) {
    const show = turn(k, i, count)
    if (show === 0) continue
    const x = w / 2 + cells[i][0] * size
    const y = h / 2 + (cells[i][1] - (rows - 1) / 2) * size * 0.87
    const kept = 1 - clamp(spent - i)
    ctx.save()
    ctx.globalAlpha = show
    if (i >= 10) {
      ctx.beginPath()
      ctx.rect(x - size / 2, y - size / 2, size / 2 - r + r * 2 * clamp(spent - i), size)
      ctx.clip()
      coin(ctx, x, y, r, symbol, ink, { extra: true })
    } else {
      coin(ctx, x, y, r, symbol, ink)
      if (kept > 0) {
        ctx.beginPath()
        ctx.rect(x + r - r * 2 * kept, y - size / 2, size, size)
        ctx.clip()
        coin(ctx, x, y, r, symbol, ink, { solid: true })
      }
    }
    ctx.restore()
  }
}

// Tantos pontos quantas as vezes que o ano dava para pagar a mesma coisa, em espiral de girassol. Os do
// centro, mais claros, são os de um só dia.
export const FIELD_MAX = 12000
export const drawField = (units, perDay, { line, pale }) => (ctx, w, h, k) => {
  const count = Math.min(units, FIELD_MAX)
  const step = (Math.min(w, h) / 2 - 2) / Math.sqrt(count)
  const r = Math.max(0.7, step * 0.55)
  const some = (from, to, color) => {
    ctx.fillStyle = color
    ctx.beginPath()
    for (let i = from; i < to; i += 1) {
      const d = step * Math.sqrt(i + 0.5)
      const x = w / 2 + d * Math.cos(i * GOLDEN)
      const y = h / 2 + d * Math.sin(i * GOLDEN)
      ctx.moveTo(x + r, y)
      ctx.arc(x, y, r, 0, TAU)
    }
    ctx.fill()
  }
  const seen = Math.round(count * ease(k))
  some(Math.min(perDay, seen), seen, line)
  some(0, Math.min(perDay, seen), pale)
}

export const drawMonths = (months, letters, top, { line, pale }) => (ctx, w, h, k) => {
  const base = h - 28
  const most = Math.max(...months.map((m) => m.amount), 1)
  const step = w / 12
  const width = step * 0.74
  months.forEach(({ month, amount, whole }, i) => {
    const x = i * step + (step - width) / 2
    const color = month === top ? pale : line
    ctx.strokeStyle = color
    ctx.lineWidth = 2
    ctx.globalAlpha = month === top || whole ? 1 : 0.55
    hatch(ctx, x, base, width, (base - 2) * (amount / most) * turn(k, i, 12))
    ctx.globalAlpha = 1
    write(ctx, letters[i], x + width / 2, h - 6, { color, size: 13 })
  })
}

// Quanto do mês já saiu em cada dia, em linhas ao alto; as claras são a primeira metade do dinheiro.
export const drawRhythm = ({ curve, half }, halfLabel, { line, pale }) => (ctx, w, h, k) => {
  const base = h - 28
  const step = w / 31
  curve.forEach((share, i) => {
    const x = (i + 0.5) * step
    const top = base - (base - 6) * clamp(share) * turn(k, i, 31)
    ctx.strokeStyle = i < half ? pale : line
    ctx.lineWidth = Math.max(2, step * 0.42)
    ctx.beginPath()
    ctx.moveTo(x, base)
    ctx.lineTo(x, Math.min(top, base - 1))
    ctx.stroke()
  })
  const middle = base - (base - 6) / 2
  ctx.strokeStyle = pale
  ctx.lineWidth = 1.2
  ctx.setLineDash([3, 5])
  ctx.beginPath()
  ctx.moveTo(0, middle)
  ctx.lineTo(w, middle)
  ctx.stroke()
  ctx.setLineDash([])
  if (half > 7) write(ctx, halfLabel, 0, middle - 8, { color: pale, size: 13, align: 'left' })
  for (const day of [1, half, 31]) {
    if (day !== half && Math.abs(day - half) < 3) continue
    write(ctx, String(day), (day - 0.5) * step, h - 6, { color: day === half ? pale : line, size: day === half ? 17 : 13, align: day === 1 ? 'left' : day === 31 ? 'right' : 'center' })
  }
}

export const drawWeek = (averages, names, top, { line, pale }) => (ctx, w, h, k, from) => {
  const radius = Math.min(w / 2 - 42, h / 2 - 26)
  const [x, y] = [w / 2, h / 2]
  const edge = lobes(averages.map((d) => d.average))
  const shapes = [
    { turns: 16, swings: 119, outer: edge, inner: (a) => edge(a) * 0.56 },
    { turns: 15, swings: 109, outer: (a) => edge(a) * 0.64, inner: (a) => edge(a) * 0.2 },
  ]
  const all = (color) => shapes.forEach((shape) => strokeRosette(ctx, shape, { x, y, radius, color, width: 0.9 }, ease(k), ease(from)))
  all(line)
  // Na fatia do dia mais caro o traço passa outra vez, a claro.
  const middle = ((top - 1) / 7) * TAU
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.arc(x, y, radius * 1.1, middle - TAU / 14 - TAU / 4, middle + TAU / 14 - TAU / 4)
  ctx.clip()
  all(pale)
  ctx.restore()
  if (from > 0) return
  names.forEach((name, i) => {
    const angle = (i / 7) * TAU
    const r = radius * edge(angle) + 17 + 9 * Math.abs(Math.sin(angle))
    write(ctx, name, x + r * Math.sin(angle), y - r * Math.cos(angle) + 5, { color: pale, size: i === top - 1 ? 18 : 14, weight: i === top - 1 ? 800 : 600 })
  })
}

// Texto gravado: contorno cheio e o interior às riscas, mais grossas em baixo. `x`, `y`: o centro na base.
export function engraved(ctx, text, x, y, { size, color, gap, outline }) {
  ctx.save()
  ctx.font = `800 ${size}px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  const width = Math.ceil(ctx.measureText(text).width * 1.1)
  const scale = ctx.getTransform().a
  const layer = document.createElement('canvas')
  layer.width = width * scale
  layer.height = size * 1.3 * scale
  const inner = layer.getContext('2d')
  inner.scale(scale, scale)
  inner.fillStyle = color
  for (let row = 0; row < size * 1.3; row += gap) inner.fillRect(0, row, width, gap * (0.3 + (0.4 * row) / size))
  inner.globalCompositeOperation = 'destination-in'
  inner.font = ctx.font
  inner.textAlign = 'center'
  inner.fillText(text, width / 2, size)
  ctx.drawImage(layer, x - width / 2, y - size, width, size * 1.3)
  ctx.strokeStyle = color
  ctx.lineWidth = outline
  ctx.lineJoin = 'round'
  ctx.strokeText(text, x, y)
  ctx.restore()
}

// Duas moedas com a área a valer o dinheiro: a maior compra do ano e a mais pequena, ao lado.
export const drawExtremes = (ratio, symbol, { line, pale }) => (ctx, w, h, k) => {
  const small = 1 / Math.sqrt(ratio)
  // Encostadas em diagonal: `far` é até onde vai o conjunto a partir do centro da grande.
  const far = Math.max(1, (1 + small) * Math.SQRT1_2 + small)
  const R = Math.min(w, h) / (1 + far) - 6
  const r = Math.max(2.5, R * small)
  const reach = (R + r + 8) * Math.SQRT1_2
  const x = w / 2 - Math.max(0, reach + r - w / 2)
  const y = Math.max(R + 2, h / 2 - Math.max(0, reach + r - R) / 2)
  const grown = ease(k)
  ctx.strokeStyle = line
  ctx.lineWidth = 1.2
  for (let ring = R * 0.88; ring > R * 0.64; ring -= 4.5) {
    disc(ctx, x, y, ring * grown)
    ctx.stroke()
  }
  ctx.strokeStyle = pale
  ctx.beginPath()
  const ticks = Math.round(120 * grown)
  for (let i = 0; i < ticks; i += 1) {
    const a = (i / 120) * TAU - TAU / 4
    ctx.moveTo(x + R * 0.92 * Math.cos(a), y + R * 0.92 * Math.sin(a))
    ctx.lineTo(x + R * 0.975 * Math.cos(a), y + R * 0.975 * Math.sin(a))
  }
  ctx.stroke()
  ctx.lineWidth = 2
  disc(ctx, x, y, R * grown)
  ctx.stroke()
  if (k < 0.5) return
  ctx.globalAlpha = ease((k - 0.5) * 2)
  engraved(ctx, symbol, x, y + R * 0.31, { size: R * 0.86, color: pale, gap: 4, outline: 1.6 })
  ctx.fillStyle = pale
  disc(ctx, x + reach, y + reach, r)
  ctx.fill()
  ctx.globalAlpha = 1
}

// Os amigos à volta do guaxinim (que está ao centro, em cima do desenho), ligados por tantas linhas quantas
// as contas em conjunto.
const FRIENDS_MAX = 8
export const drawFriends = (people, { ink, line, pale }) => (ctx, w, h, k) => {
  const shown = people.slice(0, FRIENDS_MAX)
  const [x, y] = [w / 2, h / 2]
  const face = Math.min(26, h * 0.075)
  const [rx, ry] = [w / 2 - face - 20, h / 2 - face - 22]
  const spots = shown.map((_, i) => {
    const angle = (i / shown.length) * TAU - TAU / 4
    return [rx * Math.cos(angle), ry * Math.sin(angle)]
  })
  ctx.strokeStyle = line
  ctx.lineWidth = 1.2
  shown.forEach(({ count }, i) => {
    const grown = turn(k, i, shown.length)
    const [dx, dy] = spots[i].map((v) => v * grown)
    const length = Math.hypot(dx, dy) || 1
    const lines = Math.min(count, 14)
    for (let n = 0; n < lines; n += 1) {
      const bend = (n - (lines - 1) / 2) * 12
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.quadraticCurveTo(x + dx / 2 - (dy / length) * bend, y + dy / 2 + (dx / length) * bend, x + dx, y + dy)
      ctx.stroke()
    }
  })
  shown.forEach(({ name }, i) => {
    if (turn(k, i, shown.length) < 0.8) return
    const [px, py] = [x + spots[i][0], y + spots[i][1]]
    disc(ctx, px, py, face)
    ctx.fillStyle = ink
    ctx.fill()
    ctx.strokeStyle = pale
    ctx.lineWidth = 1.6
    ctx.stroke()
    write(ctx, [...(name ?? '?')][0].toUpperCase(), px, py + face * 0.33, { color: pale, size: face * 0.95, weight: 800 })
    // O nome fica do lado de fora, longe das linhas.
    write(ctx, name ?? '', px, spots[i][1] < -1 ? py - face - 8 : py + face + 17, { color: pale, size: 13, weight: 600, max: 96 })
  })
}

// Os dois anos lado a lado, nos mesmos meses.
export const drawVersus = ({ before, after }, years, amounts, { line, pale }) => (ctx, w, h, k) => {
  const base = h - 30
  const most = Math.max(before, after)
  const width = w * 0.4
  ctx.lineWidth = 2
  ;[before, after].forEach((amount, i) => {
    const color = i === 0 ? line : pale
    const x = i === 0 ? 0 : w - width
    const height = (base - 28) * (amount / most) * turn(k, i, 2)
    ctx.strokeStyle = color
    hatch(ctx, x, base, width, height)
    write(ctx, amounts[i], x, base - height - 10, { color, size: 17, align: 'left' })
    write(ctx, years[i], x, h - 6, { color, size: 15, align: 'left' })
  })
}

// O selo de cada guaxinim: pétalas, voltas e oscilações próprias (ver strokeRosette).
const SEALS = {
  saver: [5, 21, 155],
  quiet: [4, 16, 125],
  weekend: [2, 18, 119],
  night: [9, 22, 189],
  small: [18, 25, 234],
  big: [3, 17, 111],
  habit: [6, 19, 139],
  steady: [12, 23, 181],
  sharing: [7, 24, 175],
  curious: [11, 25, 188],
  keeper: [8, 21, 152],
}
export const drawSeal = (kind, { line, pale }) => (ctx, w, h, k, from) => {
  const [petals, turns, swings] = SEALS[kind]
  const radius = Math.min(w, h) / 2 - 2
  const edge = (a) => 1 - 0.1 * (1 - Math.cos(a * petals))
  const place = { x: w / 2, y: h / 2, radius, width: 0.9 }
  strokeRosette(ctx, { turns, swings, outer: edge, inner: () => 0.6 }, { ...place, color: line }, ease(k), ease(from))
  const later = (at) => ease(at * 1.4 - 0.4)
  strokeRosette(ctx, { turns: turns - 2, swings: swings - 2, phase: 1, outer: (a) => 0.74 * edge(a + Math.PI / petals), inner: () => 0.5 }, { ...place, color: pale }, later(k), later(from))
}
