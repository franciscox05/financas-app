// A linha com que se gravam as notas: uma só, contínua, que dá muitas voltas a oscilar entre dois raios.
// Aqui o raio de fora vem dos números da pessoa (os 12 meses, os 7 dias da semana), por isso cada desenho
// é diferente e lê-se: onde a roseta incha, gastou-se mais.

const TAU = Math.PI * 2

// Raio de fora em cada ângulo, de 0 a 1: um gomo por valor, o primeiro em cima e no sentido dos ponteiros
// do relógio. `floor` é o tamanho de um gomo sem gastos, para se ver na mesma.
const BITE = 0.16
export function lobes(values, floor = 0.42) {
  const top = Math.max(...values, 0) || 1
  const sizes = values.map((v) => floor + (1 - floor) * Math.sqrt(Math.max(0, v) / top))
  const n = sizes.length
  return (angle) => {
    const at = ((((angle / TAU) % 1) + 1) % 1) * n + 0.5
    const i = Math.floor(at) % n
    const f = at - Math.floor(at) // 0 a 1 dentro do gomo
    const next = f < 0.5 ? sizes[(i + n - 1) % n] : sizes[(i + 1) % n]
    const edge = (next + sizes[i]) / 2
    const swell = Math.sin(f * Math.PI)
    return edge + (sizes[i] - edge) * swell * swell - BITE * (1 - swell) * edge
  }
}

// Desenha a linha de `from` a `to` (0 a 1), para se poder gravar aos poucos. `outer` e `inner` dão o raio em
// cada ângulo. `turns` e `swings` (voltas e oscilações) não podem ter divisores comuns, senão a linha fecha
// cedo e repete-se por cima de si própria.
export function strokeRosette(ctx, { outer, inner, turns, swings, phase = 0 }, { x, y, radius, color, width = 1, alpha = 1 }, to = 1, from = 0) {
  const steps = swings * 64
  const first = Math.round(steps * from)
  const last = Math.round(steps * to)
  if (last <= first) return
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineJoin = 'round'
  ctx.beginPath()
  for (let i = first; i <= last; i += 1) {
    const k = i / steps
    const angle = k * turns * TAU
    const low = inner(angle)
    const r = radius * (low + ((outer(angle) - low) * (1 + Math.cos(k * swings * TAU + phase))) / 2)
    ctx.lineTo(x + r * Math.sin(angle), y - r * Math.cos(angle))
  }
  ctx.stroke()
  ctx.restore()
}

// O fundo de segurança: linhas onduladas a toda a largura.
export function drawWaves(ctx, w, h, { color, alpha = 0.16, gap = 9, scale = 1, seed = 0 }) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.globalAlpha = alpha
  ctx.lineWidth = scale
  ctx.beginPath()
  for (let y = -30; y < h / scale + 30; y += gap) {
    for (let x = 0; x <= w / scale + 10; x += 9) {
      const dy = 11 * Math.sin(x / 63 + y / 145 + seed) + 6 * Math.sin(x / 28 - y / 90 + seed * 2)
      if (x === 0) ctx.moveTo(0, (y + dy) * scale)
      else ctx.lineTo(x * scale, (y + dy) * scale)
    }
  }
  ctx.stroke()
  ctx.restore()
}

// Começa depressa e abranda, sem passar dos limites.
const drawn = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3

// As quatro voltas da roseta do ano, de fora para dentro.
const YEAR_LINES = [
  { band: [0.7, 1], turns: 24, swings: 145 },
  { band: [0.7, 0.94], turns: 24, swings: 145, phase: Math.PI },
  { band: [0.45, 0.74], turns: 23, swings: 185 },
  { band: [0.28, 0.6], turns: 19, swings: 153 },
]

export function drawYearRosette(ctx, months, { x, y, radius, colors, width }, k = 1, from = 0) {
  // Ao centro fica o guaxinim: um mês sem gastos ainda tem de aparecer à volta dele.
  const edge = lobes(months, 0.5)
  const part = (at, i) => drawn(at * 1.6 - i * 0.2)
  YEAR_LINES.forEach(({ band, ...line }, i) => {
    const shape = { ...line, outer: (a) => edge(a) * band[1], inner: (a) => edge(a) * band[0] }
    strokeRosette(ctx, shape, { x, y, radius, color: colors[i], width, alpha: 0.9 }, part(k, i), part(from, i))
  })
  return edge
}
