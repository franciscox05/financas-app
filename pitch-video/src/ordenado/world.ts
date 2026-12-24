// "Para onde foi o ordenado?": o mundo de papel do talão (../talao/stage), com o mês de uma pessoa só.
// Cada sítio da mesa desenha-se à volta de um centro, em px do vídeo vertical; em 16:9 é o mesmo a 73%.
import * as THREE from 'three'
import marks from './marks.json'
import { COFFEE, LIMIT, MONTH, OLD_COFFEE, eur } from './mes'
import { clamp01, createStage, inOut, lerp, out, outSoft, smooth, span, type Bend, type Pose } from '../talao/stage'
import { BEZEL, DISPLAY, MARGIN, area, dashes, paintEnd, paintMonth, phone, rng, stampInk, text } from '../talao/textures'
import * as T from './timeline'

const NAVY = '#001260'
export type Captures = Record<'empty' | 'filled' | 'saved' | 'due' | 'noLimit' | 'limit' | 'search' | 'typing' | 'found' | 'categories', HTMLImageElement>

const MOVES = [T.TO_PHONE, T.TO_REPEAT, T.TO_LIMIT, T.TO_SEARCH, T.TO_MONTH, T.TO_END]
export const layoutOf = (vertical: boolean) => {
  const W = vertical ? 1080 : 1920
  const H = vertical ? 1920 : 1080
  const stations = [[0, 0], [0, 1.15], [1.25, 1.15], [1.25, 2.3], [2.5, 2.3], [2.5, 1.15], [3.75, 1.15]].map(([x, y]) => ({ x: x * W, y: y * H }))
  const c = vertical ? { x: 540, y: 1130 } : { x: 1400, y: 540 }
  return { W, H, q: vertical ? 1 : 0.73, stations, at: (i: number, x: number, y: number) => ({ x: stations[i].x + c.x + x * (vertical ? 1 : 0.73), y: stations[i].y + c.y + y * (vertical ? 1 : 0.73) }) }
}
export type Layout = ReturnType<typeof layoutOf>

export const cameraAt = (f: number, L: Layout) => {
  let x = L.stations[0].x + L.W / 2
  let y = L.stations[0].y + L.H / 2
  MOVES.forEach((m, i) => {
    const t = inOut(span(f, m.from, m.to - m.from))
    x = lerp(x, L.stations[i + 1].x + L.W / 2, t)
    y = lerp(y, L.stations[i + 1].y + L.H / 2, t)
  })
  // Coice nas pancadas.
  for (const [at, force] of [[T.STAMP, 9], [T.LIMIT_SET, 8], [T.BALANCE, 8]]) {
    const t = f - at
    if (t >= 0 && t < 26) y += Math.sin(t * 1.15) * force * (1 - t / 26) ** 2
  }
  return { x, y, zoom: 1 }
}

// Telemóvel e cartões, em px do vertical (o toque em HTML usa as mesmas contas).
export const PHONE = { k: 1.9, top: -640 }
export const DUE = { k: 860 / marks.recorrente.width, y: 215 }

const HEAD = 330
const LINE = 118
const COUPON = 180
const WIDTH = 800
const LINES = MONTH.filter((m) => m !== COFFEE && !m.type)
const STRIP = HEAD + LINES.length * LINE

const paintStrip = (c: CanvasRenderingContext2D) => {
  text(c, 'DEZEMBRO', WIDTH / 2, 70, 44, { bold: true, align: 'center' })
  dashes(c, 44, 100, WIDTH - 44, 100)
  text(c, MONTH[0].name, 44, 160, 40)
  text(c, `+${eur(MONTH[0].amount)}`, WIDTH - 44, 262, 104, { bold: true, align: 'right' })
  dashes(c, 44, 306, WIDTH - 44, 306)
  LINES.forEach((m, i) => {
    const y = HEAD + LINE * i + 72
    text(c, m.name, 44, y, 40)
    text(c, `-${eur(m.amount)}`, WIDTH - 44, y + 4, 56, { bold: true, align: 'right' })
  })
}
const paintRow = (w: number, h: number, name: string, what: string, amount: string) => (c: CanvasRenderingContext2D) => {
  text(c, name, 44, h / 2 + 2, 58, { bold: true, font: DISPLAY })
  text(c, what, 44, h / 2 + 44, 28, { alpha: 0.75 })
  text(c, amount, w - 44, h / 2 + 22, 58, { bold: true, align: 'right' })
}
const canvasOf = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
  const canvas = document.createElement('canvas')
  canvas.width = w * 2
  canvas.height = h * 2
  const c = canvas.getContext('2d')!
  c.scale(2, 2)
  draw(c)
  return canvas
}

export const createWorld = (canvas: HTMLCanvasElement, vertical: boolean, shots: Captures) => {
  const L = layoutOf(vertical)
  const { q } = L
  const { scene, texture, place, makePaper, makeCard, resting, makeStamper, unroll, draw, dispose } = createStage(canvas, L.W, L.H, NAVY)
  const pose = (i: number, x: number, y: number, rest: Omit<Pose, 'x' | 'y'> = {}): Pose => ({ ...L.at(i, x, y), s: q, ...rest })
  const during = (f: number, i: number) => f > (i ? MOVES[i - 1].from - 4 : -1) && (i >= MOVES.length || f < MOVES[i].to + 4)

  // --- 1. Impressora -------------------------------------------------------------------
  const SLOT = 430
  const strip = makePaper(WIDTH, STRIP, { bottom: 11 }, paintStrip, 1)
  const coffee = makePaper(WIDTH, COUPON, { top: 11 }, paintRow(WIDTH, COUPON, COFFEE.name, '24 dez', eur(COFFEE.amount)), 2)
  const printer = new THREE.Group()
  {
    const body = new THREE.Mesh(new THREE.BoxGeometry(WIDTH + 130, 1700, 70), new THREE.MeshLambertMaterial({ color: '#12268f' }))
    body.castShadow = true
    const lip = new THREE.Mesh(new THREE.BoxGeometry(WIDTH + 50, 16, 8), new THREE.MeshBasicMaterial({ color: '#00072e' }))
    lip.position.set(0, 850 - 26, 38)
    printer.add(body, lip)
    scene.add(printer)
  }
  const fed = (f: number) => {
    const t = span(f, T.PRINT_HEADER.from, T.PRINT_HEADER.to) * 5
    let length = HEAD * lerp(0.34, 1, Math.min(5, Math.floor(t) + smooth(clamp01((t % 1) / 0.6))) / 5)
    for (const at of T.PRINT_LINES) length += LINE * outSoft(span(f, at, T.PRINT_LINE_LEN))
    // O resto sai de seguida, aos soluços de uma linha e cada vez mais depressa.
    const rest = STRIP + COUPON - HEAD - LINE * T.PRINT_LINES.length
    const steps = rest / LINE
    const r = span(f, T.RUN.from, T.RUN.to - T.RUN.from) ** 1.25 * steps
    return length + LINE * Math.min(steps, Math.floor(r) + smooth(clamp01((r % 1) / 0.75)))
  }
  const tear = (f: number, sign: 1 | -1, height: number, flat: Bend): Bend => {
    const t = smooth(span(f, T.TEAR, T.TEAR_LEN))
    const calm = 1 - outSoft(span(f, T.TEAR + T.TEAR_LEN, 26))
    return (x, y) => {
      const d = Math.max(0, t * 1.02 - (x / WIDTH + 0.5))
      const [fx, fy, fz] = flat(x, y)
      return [fx, fy + sign * 80 * d ** 1.7 * calm, fz + 140 * d ** 1.35 * calm * (0.55 + 0.45 * Math.cos((y / height) * 2))]
    }
  }

  // --- 2. Registo ------------------------------------------------------------------------
  const phoneW = (390 + BEZEL * 2) * PHONE.k
  const phones = [shots.empty, shots.filled, shots.saved].map((img) => makeCard(phone(img), phoneW))
  const [empty, filled, saved] = phones
  const phoneY = PHONE.top + ((844 + BEZEL * 2) * PHONE.k) / 2
  const cssY = (y: number) => PHONE.top + (BEZEL + y) * PHONE.k
  const formTop = cssY(marks.form.y)
  const formEnd = cssY(marks.registar.y + marks.registar.height + 70)
  const lineY = L.at(1, 0, formTop).y
  const above = new THREE.Plane(new THREE.Vector3(0, 1, 0), lineY)
  const reveal = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  filled.material.clippingPlanes = [reveal]
  coffee.material.clipShadows = true

  // --- 3. Renda ----------------------------------------------------------------------------
  const rents = ['1 out', '1 nov', '1 dez'].map((day, i) => {
    const paper = makePaper(820, 168, { top: 40 + i, bottom: 50 + i }, paintRow(820, 168, 'Renda', day, eur(MONTH[1].amount)), 20 + i)
    const ink = new THREE.Mesh(new THREE.PlaneGeometry(240, 82), new THREE.MeshBasicMaterial({ map: texture(stampInk(240, 82, 60 + i, 'LANÇADO', 0.56)), transparent: true }))
    scene.add(ink)
    return { paper, ink, x: [-14, 16, -4][i], y: -565 + i * 188, rz: [-0.026, 0.02, -0.012][i], inkRz: [-0.09, 0.05, -0.12][i] }
  })
  const stamper = makeStamper(290, 124)
  const due = makeCard(area(shots.due, marks.recorrente), 860)

  // --- 4. Limite -----------------------------------------------------------------------------
  const TAPE = 260
  const spentToday = MONTH.filter((m) => m.category === LIMIT.category)
  const spent = spentToday.reduce((sum, m) => sum + m.amount, 0)
  const scale = 860 / LIMIT.amount
  const tape = makePaper(spent * scale, TAPE, { right: 70 }, (c) => {
    let x = 0
    for (const m of spentToday) {
      const w = m.amount * scale
      if (x) {
        c.save()
        c.translate(x, 0)
        dashes(c, 0, 16, 0, TAPE - 16)
        c.restore()
      }
      if (w > 60) {
        const wide = w > 300
        text(c, m.name.split(' ')[0], x + (wide ? 36 : 16), 92, wide ? 40 : 28)
        text(c, eur(m.amount).replace(wide ? '' : ' €', ''), x + (wide ? 36 : 16), 186, wide ? 84 : 36, { bold: true })
      }
      x += w
    }
  }, 25)
  const guide = makeCard(canvasOf(880, TAPE + 40, (c) => {
    c.strokeStyle = '#7f95e6'
    c.lineWidth = 4
    c.setLineDash([16, 14])
    c.beginPath()
    c.roundRect(10, 10, 860, TAPE + 20, 18)
    c.stroke()
  }), 880)
  guide.mesh.castShadow = false
  const post = new THREE.Mesh(new THREE.BoxGeometry(22, TAPE + 110, 60), new THREE.MeshLambertMaterial({ color: '#2f6bff' }))
  post.castShadow = true
  scene.add(post)
  const label = makeCard(canvasOf(300, 90, (c) => {
    c.fillStyle = '#fff'
    text(c, eur(LIMIT.amount).replace(',00', ''), 290, 68, 72, { bold: true, font: DISPLAY, align: 'right' })
  }), 300)
  label.mesh.castShadow = false
  // A barra do orçamento cresce com o rolo: uma cópia do cartão com a barra vazia, e a verdadeira por cima, cortada.
  const noLimit = makeCard(area(shots.noLimit, marks.semLimite), 860)
  const bar = { x: 16, y: marks.limite.height - 17, w: marks.limite.width - 32, h: 10 }
  const blank = area(shots.limit, marks.limite)
  {
    const c = blank.getContext('2d')!
    c.fillStyle = '#1c1c1e'
    c.fillRect(bar.x * 3 - 6, bar.y * 3 - 3, bar.w * 3 + 12, bar.h * 3 + 3)
    c.fillStyle = '#313135'
    c.beginPath()
    c.roundRect(bar.x * 3, (bar.y + 1) * 3, bar.w * 3, 18, 9)
    c.fill()
  }
  const limitEmpty = makeCard(blank, 860)
  const limitFull = makeCard(area(shots.limit, marks.limite), 860)
  const upTo = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0)
  limitFull.material.clippingPlanes = [upTo]
  limitFull.mesh.castShadow = false

  // --- 5. Pesquisa -------------------------------------------------------------------------------
  const field = { x: 16, y: marks.campo.y - 14, width: 358, height: marks.campo.height + 28 }
  const answer = { ...field, height: marks.resultado.y + 60 - field.y }
  const searches = [shots.search, shots.typing, shots.found].map((img) => makeCard(area(img, field), 860))
  const result = makeCard(area(shots.found, answer), 860)
  const HEAP: [string, string][] = [['Farmácia', '11,20 €'], ['Gasolina', '45,00 €'], ['Livro', '15,90 €'], ['Padaria', '2,35 €'], ['Comboio', '7,15 €'], ['Pizza', '9,80 €'], ['Presente', '20,00 €'], ['Barbeiro', '12,00 €'], ['Ténis', '59,99 €'], ['Lidl', '31,40 €'], ['Concerto', '28,00 €'], ['Gelado', '3,20 €']]
  const spots = [[-230, -120], [220, -150], [-30, 10], [-255, 130], [245, 95], [-190, 300], [210, 330], [20, 400], [-60, -190], [120, 210], [-120, 190], [40, 60]]
  const heap = HEAP.map(([name, amount], i) => {
    const random = rng(700 + i)
    return { paper: makePaper(430, 210, { bottom: 170 + i }, paintMonth(430, 210, name, amount), 130 + i), x: spots[i][0], y: spots[i][1] + 90, rz: (random() - 0.5) * 0.7, side: i % 2 ? 1 : -1, spin: (random() - 0.5) * 2 }
  })
  const lost = makePaper(560, 250, { bottom: 190 }, (c) => {
    text(c, OLD_COFFEE.name, 34, 66, 36)
    text(c, '12 MAI 2026', 34, 108, 26, { alpha: 0.75 })
    dashes(c, 34, 132, 526, 132)
    text(c, eur(OLD_COFFEE.amount), 526, 214, 78, { bold: true, align: 'right' })
  }, 150)

  // --- 6. Mês arrumado ------------------------------------------------------------------------------
  const spending = MONTH.filter((m) => !m.type)
  const groups = [...new Set(spending.map((m) => m.category!))]
  const piles = spending.map((m, i) => {
    const g = groups.indexOf(m.category!)
    const n = spending.slice(0, i).filter((o) => o.category === m.category).length
    const random = rng(500 + i)
    return { paper: makePaper(420, 210, { bottom: 270 + i }, paintMonth(420, 210, m.name, eur(m.amount)), 230 + i), x: (g % 2 ? 225 : -225) + n * 12, y: -330 + Math.floor(g / 2) * 262 + n * 26, n, rz: (random() - 0.5) * 0.05, spin: (random() - 0.5) * 1.8 }
  })
  const list = { x: 16, y: marks['cat-Casa'].y - 12, width: 358, height: marks.total.y + marks.total.height + 24 - marks['cat-Casa'].y }
  const categories = makeCard(area(shots.categories, list), 820)

  // --- 7. Fim ------------------------------------------------------------------------------------------
  const s6 = L.stations[6]
  const [ew, eh] = vertical ? [840, 760] : [1130, 500]
  const end = makePaper(ew, eh, vertical ? { bottom: 90 } : { right: 90 }, paintEnd(ew, eh, vertical, ['Sabes para onde', 'vai o dinheiro.']), 50)
  const endPose: Pose = vertical ? { x: s6.x + 540, y: s6.y + 738 + eh / 2 } : { x: s6.x + 690 + ew / 2, y: s6.y + 540 }

  // --- Fotograma ------------------------------------------------------------------------------------------
  const render = (f: number) => {
    {
      const on = during(f, 0)
      const away = span(f, T.CUT, 34) ** 2 * 1300
      printer.visible = on && f < T.CUT + 34
      place(printer, pose(0, 0, SLOT + 850 + away, { z: 62 * q }))
      const top = SLOT - fed(f) - 30 * out(span(f, T.CUT, 22))
      const leave = span(f, T.TEAR + T.TEAR_LEN - 6, 40)
      const e = 0.3 * leave + 0.7 * leave ** 2.2
      strip.show(on && leave < 1 ? pose(0, 120 * e, top + STRIP / 2 - 2300 * e, { rz: 0.22 * e, rx: -0.4 * e, z: 380 * Math.sin(leave * 1.8) }) : null)
      if (strip.mesh.visible) {
        const flat = resting({ w: WIDTH, h: 900 }, 1, 0.5)
        strip.bend(tear(f, -1, STRIP, (x, y) => [x, y, flat(x, y % 450)[2]]))
      }

      // A tira do café viaja com a câmara e entra no Registo.
      const base = L.at(0, 0, top + STRIP + COUPON / 2)
      const t = inOut(span(f, T.TO_PHONE.from - 4, T.TO_PHONE.to - T.TO_PHONE.from + 4))
      const dock = smooth(span(f, T.DOCK.from, T.DOCK.to - T.DOCK.from))
      const small = (marks.form.width * PHONE.k) / WIDTH
      const s = lerp(1, small, t)
      const halfH = (COUPON / 2 + MARGIN) * small
      const waiting = L.at(1, 0, formTop - halfH - 6)
      const lift = Math.sin(Math.PI * t)
      coffee.show(f < T.DOCK.to ? { x: lerp(base.x, waiting.x, t), y: lerp(base.y, waiting.y, t) + dock * (halfH * 2 + 12) * q, z: (240 * lift + 18 * t) * q, rz: 0.14 * lift, rx: 0.22 * lift, s: s * q } : null)
      coffee.material.clippingPlanes = dock > 0 ? [above] : []
      if (coffee.mesh.visible) {
        const flat = resting({ w: WIDTH, h: COUPON }, 2, lerp(0.7, 0.12, t))
        coffee.bend(tear(f, 1, COUPON, (x, y) => {
          const [bx, by, bz] = flat(x, y)
          return [bx, by, bz + 34 * lift * Math.sin(x / 120 + f / 9)]
        }))
      }
    }

    // 2. O formulário preenche-se à medida que o papel entra; depois do toque fica pronto para o próximo.
    {
      const on = during(f, 1)
      const fill = smooth(span(f, T.DOCK.from + 4, T.DOCK.to - T.DOCK.from + 6))
      const done = smooth(span(f, T.TAP + 8, 10))
      phones.forEach((p, i) => p.show(on && (i === 0 || (i === 1 ? fill > 0 : done > 0)) ? pose(1, 0, phoneY, { z: 8 + i * 1.5 }) : null))
      filled.mesh.castShadow = saved.mesh.castShadow = false
      empty.mesh.castShadow = true
      reveal.constant = L.at(1, 0, lerp(formTop, fill >= 1 ? 2000 : formEnd, fill)).y
      saved.material.opacity = done
    }

    // 3. As rendas de cada mês; a última leva o carimbo quando se toca em "Lançar".
    {
      const on = during(f, 2)
      const hit = f >= T.STAMP ? Math.exp(-(f - T.STAMP) / 7) : 0
      rents.forEach((r, i) => {
        const t = span(f, T.RENTS[i] - 16, 16)
        const high = (1 - t) ** 1.6
        const flop = t >= 1 ? Math.exp(-(f - T.RENTS[i]) / 6) : 0
        const p = pose(2, r.x + high * 200, r.y - high * 260, { z: (2 + i * 3 + high * 1400) * q, rz: r.rz + high * 0.6 + (i === 2 ? 0.02 * hit * Math.sin((f - T.STAMP) * 1.3) : 0), rx: high * 0.6 })
        r.paper.show(on && t > 0 ? p : null)
        if (r.paper.mesh.visible) r.paper.bend(resting(r.paper, 5 + i, 0.6 + 1.6 * high + flop - (i === 2 ? 0.4 * hit : 0)))
        r.ink.visible = on && (i < 2 ? t >= 1 : f >= T.STAMP)
        place(r.ink, pose(2, r.x - 46, r.y - 2, { z: 34 * q, rz: r.inkRz }))
      })
      const t = f - T.STAMP
      const high = t < 0 ? (-t / 13) ** 2 : (Math.max(0, t - 3) / 15) ** 2
      stamper.visible = on && high <= 1
      place(stamper, pose(2, rents[2].x - 46 + high * 420, rents[2].y + high * 520, { z: (96 + high * 1500) * q, rz: rents[2].inkRz + high * 0.3 }))
      const a = out(span(f, T.DUE - 12, 34))
      // Depois de lançada, a renda sai da lista, como na app.
      const gone = span(f, T.STAMP + 10, 26) ** 2
      due.show(on && a > 0 && gone < 1 ? pose(2, 0, DUE.y + 1300 * (1 - a + gone), { z: 14 + 120 * (1 - a), rz: 0.07 * (1 - a) }) : null)
    }

    // 4. O limite cai na ponta e o rolo abre até onde já se gastou.
    {
      const on = during(f, 3)
      const y = -150
      guide.show(on ? pose(3, 0, y, { z: 2 }) : null)
      const t = span(f, T.LIMIT_SET - 16, 16)
      const high = (1 - t) ** 1.7
      post.visible = on && t > 0
      place(post, pose(3, 430, y, { z: (30 + high * 1500) * q, rz: high * 0.5 }))
      const shown = smooth(span(f, T.LIMIT_SET, 10))
      label.show(on && shown > 0 ? pose(3, 290, y - TAPE / 2 - 100 + 24 * (1 - shown), { z: 4 }) : null)
      label.material.opacity = shown
      const open = lerp(0.07, 1, inOut(span(f, T.SPENT.from, T.SPENT.to - T.SPENT.from)))
      tape.show(on ? pose(3, -430 + tape.w / 2, y, { z: 4 }) : null)
      if (on) tape.bend(unroll(tape, open, false))
      const cardY = 200
      const set = f >= T.LIMIT_SET
      const cardTop = cardY - noLimit.h / 2
      noLimit.show(on && !set ? pose(3, 0, cardY, { z: 10 }) : null)
      const grown = pose(3, 0, cardTop + limitEmpty.h / 2, { z: 10 })
      limitEmpty.show(on && set ? grown : null)
      limitFull.show(on && set ? { ...grown, z: 11 } : null)
      // O texto do cartão está lá desde o limite; só a barra é cortada pelo rolo.
      upTo.constant = L.at(3, lerp(-430 + (bar.x * 860) / 358, 440, span(open, 0.07, 0.93) * (spent / LIMIT.amount) + (open >= 1 ? 1 : 0)), 0).x
    }

    // 5. Escreve-se "café maio", os talões do monte saem do caminho e fica o certo.
    {
      const on = during(f, 4)
      const top = -640
      const state = f >= T.TYPE[1] ? 2 : f >= T.TYPE[0] ? 1 : 0
      const shown = f >= T.RESULT - 2
      searches.forEach((card, i) => card.show(on && !shown && i === state ? pose(4, 0, top + card.h / 2, { z: 30 }) : null))
      result.show(on && shown ? pose(4, 0, top + result.h / 2, { z: 30 }) : null)
      heap.forEach((r, i) => {
        // De cima para baixo, uma para cada lado.
        const t = span(f, T.RUSTLE.from + (heap.length - 1 - i) * T.RUSTLE.step, T.RUSTLE.len)
        const e = t * t * (2.2 - 1.2 * t)
        r.paper.show(on && t < 1 ? pose(4, r.x + r.side * 1250 * e, r.y + 140 * e, { z: (6 + i * 9 + 220 * Math.sin(Math.PI * t)) * q, rz: r.rz + r.spin * e, ry: r.side * -0.5 * e }) : null)
        if (r.paper.mesh.visible) r.paper.bend(resting(r.paper, i * 1.7, 0.6 + 2.4 * Math.sin(Math.PI * t)))
      })
      const up = out(span(f, T.FOUND, 34))
      lost.show(on ? pose(4, lerp(30, 0, up), lerp(230, 170, up), { z: (3 + 60 * up + 160 * Math.sin(Math.PI * up)) * q, rz: lerp(0.19, -0.03, up), s: q * lerp(0.78, 1.42, up) }) : null)
      if (on) lost.bend(resting(lost, 4, 0.7 + 1.2 * Math.sin(Math.PI * up)))
    }

    // 6. Um monte por categoria e, por cima, o Balanço com as mesmas contas.
    {
      const on = during(f, 5)
      const burst = out(span(f, T.BALANCE, 30))
      piles.forEach((r, i) => {
        const at = T.DROPS[i]
        const t = span(f, at - 16, 16)
        const high = (1 - t) ** 1.6
        const flop = f >= at ? Math.exp(-(f - at) / 6) : 0
        r.paper.show(on && t > 0 ? pose(5, r.x * (1 + 0.55 * burst) + high * 160, r.y - high * 260, { z: (3 + r.n * 14 + high * 1500) * q, rz: r.rz + r.spin * high, rx: high * 0.7, ry: high * -0.5 }) : null)
        if (r.paper.mesh.visible) r.paper.bend(resting(r.paper, i * 1.7, 0.3 + 2 * high + 1.2 * flop))
      })
      const t = span(f, T.BALANCE - 18, 18)
      const high = (1 - t) ** 1.7
      categories.show(on && t > 0 ? pose(5, 0, -10 - high * 200, { z: (120 + high * 1700) * q, rz: -0.12 * high }) : null)
    }

    // 7. O último talão desenrola-se por baixo da mascote.
    {
      const on = during(f, 6)
      const roll = 1 - (1 - span(f, T.UNROLL.from, T.UNROLL.to - T.UNROLL.from)) ** 2.6
      const half = vertical ? (408 + MARGIN) / (eh + MARGIN * 3) : 1
      const rest = smooth(span(f, T.UNROLL_REST.from, T.UNROLL_REST.to - T.UNROLL_REST.from))
      end.show(on ? endPose : null)
      if (on) end.bend(unroll(end, roll * half + rest * (1 - half), vertical))
    }
    draw(cameraAt(f, L))
  }
  return { render, dispose }
}
