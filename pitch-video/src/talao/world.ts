// A mesa vista de cima: papel, telemóvel e cartões da app em three.js. Cada fotograma é
// desenhado só a partir do número dele (render(f)), para o Remotion poder saltar à vontade.
// Unidades = px do vídeo com zoom 1. Cada sítio da mesa tem a origem em cima à esquerda, y para baixo.
import * as THREE from 'three'
import * as T from './timeline'
import { BEZEL, MARGIN, ROW, crop, paintCoupon, paintEnd, paintHeader, paintMonth, paper, phone, rng, stampInk, type Edges } from './textures'

export const NAVY = '#001260'
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const lerp = (a: number, z: number, t: number) => a + (z - a) * t
const span = (f: number, from: number, len: number) => clamp01((f - from) / len)
const out = (t: number) => 1 - (1 - t) ** 4
const outSoft = (t: number) => 1 - (1 - t) ** 2.2
const inOut = (t: number) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2)
const smooth = (t: number) => t * t * (3 - 2 * t)

export type Captures = Record<'pending' | 'accepted' | 'pays' | 'list' | 'balance', HTMLImageElement>
type Bend = (x: number, y: number) => [number, number, number]
type Pose = { x: number; y: number; z?: number; rx?: number; ry?: number; rz?: number; s?: number }

export const layoutOf = (vertical: boolean) => {
  const W = vertical ? 1080 : 1920
  const H = vertical ? 1920 : 1080
  return {
    W,
    H,
    // Sítios da mesa, em ecrãs: talão, Rita, Miguel, mês, fim.
    stations: (vertical
      ? [[0, 0], [0, 1.15], [1.25, 1.15], [1.25, 0], [2.5, 0]]
      : [[0, 0], [0, 1.25], [1.12, 1.25], [1.12, 0], [2.24, 0]]
    ).map(([x, y]) => ({ x: x * W, y: y * H })),
    phone: vertical ? { x: 540, top: 470, k: 2.2 } : { x: 1400, top: 74, k: 1.6 },
  }
}
export type Layout = ReturnType<typeof layoutOf>

// Centro da câmara e zoom, em coordenadas da mesa (também usado pela mascote e pelo toque, em HTML).
export const cameraAt = (f: number, L: Layout) => {
  const vertical = L.H > L.W
  const c = L.stations.map((s) => ({ x: s.x + L.W / 2, y: s.y + L.H / 2 }))
  // Impressão: perto do talão; recua quando saem as partes, e não volta a mexer no zoom.
  const back = inOut(span(f, T.b(4.4), T.b(1.9)))
  const zoom = lerp(1.2, vertical ? 0.92 : 1, back)
  const start = vertical ? { x: c[0].x, y: 1560 - 560 / 1.2 } : { x: 1840 - 880 / 1.2, y: 640 - 90 / 1.2 }
  const rest = vertical ? { x: c[0].x, y: 1560 - 590 / 0.92 } : c[0]
  let x = lerp(start.x, rest.x, back)
  let y = lerp(start.y, rest.y, back)
  let z = zoom
  const moves: [{ from: number; to: number }, number][] = [[T.TO_RITA, 1], [T.TO_MIGUEL, 2], [T.TO_MONTH, 3], [T.TO_END, 4]]
  for (const [m, i] of moves) {
    const t = inOut(span(f, m.from, m.to - m.from))
    x = lerp(x, c[i].x, t)
    y = lerp(y, c[i].y, t)
    z = lerp(z, 1, t)
  }
  // Coice nas pancadas do carimbo e quando o Balanço cai.
  for (const [at, force] of [[T.STAMPS[0], 7], [T.STAMPS[1], 9], [T.BALANCE, 8]]) {
    const t = f - at
    if (t >= 0 && t < 26) y += Math.sin(t * 1.15) * force * (1 - t / 26) ** 2
  }
  return { x, y, zoom: z }
}

export const createWorld = (canvas: HTMLCanvasElement, vertical: boolean, shots: Captures) => {
  const L = layoutOf(vertical)
  const { W, H } = L
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(1)
  renderer.setSize(W * 2, H * 2, false)
  renderer.localClippingEnabled = true
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(NAVY)

  const FOV = 24
  const camera = new THREE.PerspectiveCamera(FOV, W / H, 50, 20000)
  const distance = H / 2 / Math.tan((FOV / 2) * (Math.PI / 180))

  scene.add(new THREE.AmbientLight('#eef2ff', Math.PI * 0.56))
  const sun = new THREE.DirectionalLight('#ffffff', Math.PI * 0.46)
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  sun.shadow.radius = 7
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 1.5
  const reach = Math.max(W, H) * 0.72
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 100, far: 6000 })
  scene.add(sun, sun.target)

  const table = new THREE.Mesh(new THREE.PlaneGeometry(W * 6, H * 6), new THREE.ShadowMaterial({ color: '#00031c', opacity: 0.62 }))
  table.receiveShadow = true
  scene.add(table)

  const texture = (source: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(source)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }
  const place = (o: THREE.Object3D, p: Pose) => {
    o.position.set(p.x, -p.y, p.z ?? 0)
    o.rotation.set(p.rx ?? 0, p.ry ?? 0, -(p.rz ?? 0))
    o.scale.setScalar(p.s ?? 1)
  }

  // --- Papel ---------------------------------------------------------------------
  const makePaper = (w: number, h: number, edges: Edges, paint: (c: CanvasRenderingContext2D) => void, seed: number) => {
    const geometry = new THREE.PlaneGeometry(w + MARGIN * 2, h + MARGIN * 2, Math.ceil(w / 14), Math.ceil(h / 14))
    const rest = Float32Array.from(geometry.attributes.position.array)
    const material = new THREE.MeshLambertMaterial({ map: texture(paper(w, h, edges, paint, seed)), side: THREE.DoubleSide, alphaTest: 0.5 })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
    // bend recebe e devolve coordenadas locais com y para baixo e origem no centro.
    const bend = (fn: Bend) => {
      const p = geometry.attributes.position
      for (let i = 0; i < p.count; i++) {
        const [x, y, z] = fn(rest[i * 3], -rest[i * 3 + 1])
        p.setXYZ(i, x, -y, z)
      }
      p.needsUpdate = true
      geometry.computeVertexNormals()
    }
    return { mesh, material, bend, w, h, show: (p: Pose | null) => ((mesh.visible = !!p), p && place(mesh, p)) }
  }
  type Paper = ReturnType<typeof makePaper>
  // Papel pousado nunca fica perfeitamente liso.
  const resting = (p: Paper, seed: number, amount = 1): Bend => (x, y) => {
    const u = x / p.w
    const v = y / p.h
    return [x, y, 5 + amount * (26 * (u * u + v * v) * (0.6 + 0.4 * Math.sin(seed)) + 7 * Math.sin(u * 5 + seed) * Math.cos(v * 4 + seed * 2))]
  }

  // --- Cartões da app (sem luz: as cores são as da app) -------------------------------
  const makeCard = (source: HTMLCanvasElement, w: number) => {
    const h = (w * source.height) / source.width
    const material = new THREE.MeshBasicMaterial({ map: texture(source), transparent: true, alphaTest: 0.02 })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material)
    mesh.castShadow = true
    scene.add(mesh)
    return { mesh, material, w, h, show: (p: Pose | null) => ((mesh.visible = !!p), p && place(mesh, p)) }
  }

  // --- 1. Talão ---------------------------------------------------------------------
  // `along`: eixo em que o papel sai. 9:16 sobe da impressora; 16:9 sai da direita para a esquerda.
  const cross = vertical ? 800 : 520
  const headLen = vertical ? 520 : 580
  const partLen = vertical ? 180 : 288
  const people = [
    { key: 'rita', who: 'Rita' },
    { key: 'tu', who: 'Tu' },
    { key: 'joao', who: 'João' },
    { key: 'miguel', who: 'Miguel' },
  ] as const
  const strip = (len: number, before: number | null, after: number | null, paint: (w: number, h: number) => (c: CanvasRenderingContext2D) => void, seed: number) =>
    vertical ? makePaper(cross, len, { top: before, bottom: after }, paint(cross, len), seed) : makePaper(len, cross, { left: before, right: after }, paint(len, cross), seed)
  const dish = vertical ? 'Sushi com a malta' : 'Sushi|com a malta'
  const header = strip(headLen, null, 11, paintHeader, 1)
  const parts = people.map((p, i) => ({
    ...p,
    paper: strip(partLen, 11 + i, i === people.length - 1 ? null : 12 + i, (w, h) => paintCoupon(w, h, p.who, dish, '15,00 €'), 2 + i),
  }))
  const slot = vertical ? 1560 : 1840 // boca da impressora
  const middle = vertical ? 540 : 660

  const printer = new THREE.Group()
  {
    const long = cross + 130
    const [pw, ph] = vertical ? [long, 1700] : [1900, long]
    const body = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 70), new THREE.MeshLambertMaterial({ color: '#12268f' }))
    body.castShadow = true
    const lip = new THREE.Mesh(new THREE.BoxGeometry(vertical ? cross + 50 : 16, vertical ? 16 : cross + 50, 8), new THREE.MeshBasicMaterial({ color: '#00072e' }))
    lip.position.set(vertical ? 0 : -pw / 2 + 26, vertical ? ph / 2 - 26 : 0, 38)
    printer.add(body, lip)
    printer.userData = { half: vertical ? ph / 2 : pw / 2 }
    scene.add(printer)
  }

  const fed = (f: number) => {
    const t = span(f, T.PRINT_HEADER.from, T.PRINT_HEADER.to) * T.HEADER_LINES
    const lines = Math.min(T.HEADER_LINES, Math.floor(t) + smooth(clamp01((t % 1) / 0.6)))
    let length = headLen * lerp(T.HEADER_START, 1, lines / T.HEADER_LINES)
    for (const at of T.PRINT_COUPONS) length += partLen * outSoft(span(f, at, T.PRINT_COUPON_LEN))
    return length
  }

  // Rasgão: a frente avança pela linha do picotado; atrás dela o papel afasta-se e levanta.
  const tear = (p: Paper, f: number, at: number, sign: 1 | -1, reverse: boolean, seed: number): Bend => {
    const q = smooth(span(f, at, T.TEAR_LEN))
    const calm = 1 - outSoft(span(f, at + T.TEAR_LEN, 26))
    const flat = resting(p, seed, 0.35 + 0.65 * q)
    return (x, y) => {
      const s = (vertical ? x : y) / cross + 0.5
      const d = Math.max(0, q * 1.02 - (reverse ? 1 - s : s))
      const away = sign * 95 * d ** 1.7 * calm
      const [fx, fy, fz] = flat(x, y)
      const lift = (150 * d ** 1.35 * calm) * (0.55 + 0.45 * Math.cos((vertical ? y / p.h : x / p.w) * 2))
      return vertical ? [fx, fy + away, fz + lift] : [fx + away, fy, fz + lift]
    }
  }
  // Para onde voa cada parte depois de solta.
  const flights: Record<string, Pose> = vertical
    ? { miguel: { x: 360, y: 1050, z: 420, rz: 0.7, rx: 0.5 }, joao: { x: 1150, y: 180, z: 480, rz: 0.55, ry: -0.6 }, tu: { x: -1150, y: 260, z: 480, rz: -0.6, ry: 0.6 }, header: { x: 160, y: -1500, z: 520, rz: 0.3, rx: -0.5 } }
    : { miguel: { x: 900, y: 420, z: 420, rz: 0.7, ry: -0.5 }, joao: { x: 520, y: 1000, z: 480, rz: 0.6, rx: 0.5 }, tu: { x: -80, y: 1050, z: 480, rz: -0.5, rx: 0.5 }, header: { x: -1400, y: -160, z: 520, rz: -0.35, ry: 0.5 } }

  // --- 2. Telemóvel da Rita --------------------------------------------------------------
  const s1 = L.stations[1]
  const { k, top } = L.phone
  const phoneX = s1.x + L.phone.x
  const phoneY = s1.y + top + ((844 + BEZEL * 2) * k) / 2
  const phoneEmpty = makeCard(phone(shots.pending, true), (390 + BEZEL * 2) * k)
  const phoneDone = makeCard(phone(shots.accepted), (390 + BEZEL * 2) * k)
  const row = makeCard(crop(shots.pending, ROW.x * 3, ROW.y * 3, ROW.w * 3, ROW.h * 3, 0), ROW.w * k)
  const rowX = phoneX + (ROW.x + ROW.w / 2 - 195) * k
  const lineY = s1.y + top + (BEZEL + ROW.y) * k // o papel desaparece aqui e a linha aparece por baixo
  const rita = parts[0].paper
  const above = new THREE.Plane(new THREE.Vector3(0, 1, 0), lineY)
  row.material.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), -lineY)]
  rita.material.clipShadows = true

  // --- 3. Miguel ---------------------------------------------------------------------------
  const s2 = L.stations[2]
  const debts = [
    { who: 'Uber', what: '21 nov', amount: '12,50 €' },
    { who: 'Sushi', what: '9 dez', amount: '15,00 €' },
  ].map((d, i) => {
    const [w, h] = vertical ? [820, 200] : [310, 440]
    const p = makePaper(w, h, vertical ? { top: 40 + i, bottom: 50 + i } : { left: 40 + i, right: 50 + i }, paintCoupon(w, h, d.who, d.what, d.amount, true), 20 + i)
    const [sw, sh] = vertical ? [285, 122] : [262, 114]
    const ink = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ map: texture(stampInk(sw, sh, 60 + i)), transparent: true }))
    scene.add(ink)
    const pose: Pose = vertical ? { x: s2.x + 540 + (i ? 14 : -12), y: s2.y + 580 + i * 212, rz: i ? 0.022 : -0.028 } : { x: s2.x + 1215 + i * 350, y: s2.y + 280 + i * 14, rz: i ? 0.03 : -0.035 }
    const inkAt = vertical ? { x: -62 + i * 14, y: -4 } : { x: i * 8 - 4, y: 27 }
    return { paper: p, ink, pose, inkAt, from: i ? { x: vertical ? 0 : 900, y: vertical ? -900 : 0 } : { x: 0, y: 0 } }
  })
  // O carimbo: um bloco que cai, tapa a tira e volta a subir.
  const stamper = new THREE.Group()
  {
    const [w, h] = vertical ? [330, 160] : [306, 150]
    const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, 90), new THREE.MeshLambertMaterial({ color: '#1a31ad' }))
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(52, 62, 170, 48), new THREE.MeshLambertMaterial({ color: '#3450d6' }))
    grip.rotation.x = Math.PI / 2
    grip.position.z = 130
    block.castShadow = grip.castShadow = true
    stamper.add(block, grip)
    scene.add(stamper)
  }
  const pays = makeCard(crop(shots.pays, 62, 887, 1046, 281, 36), vertical ? 860 : 720)
  const list = makeCard(crop(shots.list, 48, 926, 1074, 703, 62), vertical ? 860 : 720)

  // --- 4. Mês ---------------------------------------------------------------------------------
  const s3 = L.stations[3]
  const heap = vertical ? { x: 540, y: 1050 } : { x: 1420, y: 540 }
  const spots = vertical
    ? [[-235, -330], [225, -360], [-20, -110], [-265, 90], [255, 60], [-190, 390], [235, 400], [-250, 215], [15, 235]]
    : [[-200, -280], [225, -300], [10, -100], [-225, 50], [235, 30], [-170, 310], [215, 320], [-215, 190], [30, 170]]
  const receipts = T.MONTH.map(([name, amount], i) => {
    const random = rng(300 + i)
    const p = makePaper(430, 210, vertical ? { bottom: 70 + i } : { top: 70 + i }, paintMonth(430, 210, name, amount), 30 + i)
    return { paper: p, x: s3.x + heap.x + spots[i][0], y: s3.y + heap.y + spots[i][1], rz: (random() - 0.5) * 0.5, spin: (random() - 0.5) * 1.6, dx: spots[i][0], dy: spots[i][1] }
  })
  const balance = makeCard(crop(shots.balance, 48, 750, 1074, 795, 62), vertical ? 900 : 860)

  // --- 5. Fim ---------------------------------------------------------------------------------
  const s4 = L.stations[4]
  const [ew, eh] = vertical ? [840, 760] : [1130, 500]
  const end = makePaper(ew, eh, vertical ? { bottom: 90 } : { right: 90 }, paintEnd(ew, eh, vertical), 50)
  const endPose: Pose = vertical ? { x: s4.x + 540, y: s4.y + 738 + eh / 2 } : { x: s4.x + 690 + ew / 2, y: s4.y + 540 }
  // Desenrolar: o que ainda não saiu está enrolado na ponta, num cilindro que vai encolhendo.
  const unroll = (progress: number): Bend => {
    const length = vertical ? eh : ew
    const open = lerp(-MARGIN, length + MARGIN * 2, progress)
    const flat = resting(end, 3, 0.5)
    return (x, y) => {
      const s = (vertical ? y : x) + length / 2
      if (s <= open) return flat(x, y)
      const wrapped = s - open
      const r0 = 20 + 26 * (1 - progress)
      const r = r0 + wrapped * 0.012
      const a = wrapped / r
      const along = open - length / 2 + Math.sin(a) * r
      const z = 5 + r0 - Math.cos(a) * r
      return vertical ? [x, along, z + 4] : [along, y, z + 4]
    }
  }

  // --- Fotograma ----------------------------------------------------------------------------------
  const enter = (f: number, at: number, dist: number) => {
    const t = out(span(f, at, 34))
    return { off: dist * (1 - t), rz: 0.07 * (1 - t), z: 14 + 120 * (1 - t) }
  }

  const render = (f: number) => {
    const cam = cameraAt(f, L)
    camera.position.set(cam.x, -cam.y, distance / cam.zoom)
    sun.target.position.set(cam.x, -cam.y, 0)
    sun.position.set(cam.x - 900, -cam.y + 1300, 2600)

    // 1. Talão
    const inFirst = f < T.TO_RITA.to
    const away = span(f, T.CUT, 34) ** 2 * 1100
    printer.visible = f < T.CUT + 34
    place(printer, vertical ? { x: middle, y: slot + printer.userData.half + away, z: 62 } : { x: slot + printer.userData.half + away, y: middle, z: 62 })
    const length = fed(f)
    const edge = slot - length // ponta de cima (ou da esquerda)
    // Ao soltar-se da impressora o papel sobe um pouco; cada rasgão dá-lhe um esticão.
    let settle = -26 * out(span(f, T.CUT, 24))
    for (const at of [T.TEARS.miguel, T.TEARS.joao, T.TEARS.tu]) settle += -9 * Math.sin(Math.PI * span(f, at, 16))
    const posed = (start: number, len: number): Pose => (vertical ? { x: middle, y: edge + settle + start + len / 2 } : { x: edge + settle + start + len / 2, y: middle })
    const leave = (key: keyof typeof T.TEARS, base: Pose): Pose | null => {
      const t = span(f, T.TEARS[key] + T.TEAR_LEN - 5, 44)
      if (t >= 1) return null
      const g = flights[key]
      const e = 0.35 * t + 0.65 * t ** 2.4
      return { x: base.x + g.x * e, y: base.y + g.y * e, z: (g.z ?? 0) * Math.sin(t * Math.PI * 0.6), rx: (g.rx ?? 0) * e, ry: (g.ry ?? 0) * e, rz: (g.rz ?? 0) * e }
    }
    header.show(inFirst ? leave('header', posed(0, headLen)) : null)
    if (header.mesh.visible) header.bend(tear(header, f, T.TEARS.header, -1, true, 1))
    parts.forEach(({ key, paper: p }, i) => {
      const base = posed(headLen + partLen * i, partLen)
      if (key === 'rita') return
      p.show(inFirst ? leave(key, base) : null)
      if (p.mesh.visible) p.bend(tear(p, f, T.TEARS[key], 1, key === 'joao', i + 2))
    })

    // 2. A tira da Rita viaja com a câmara e entra no telemóvel.
    {
      const base = posed(headLen, partLen)
      const travel = inOut(span(f, T.TO_RITA.from - 6, T.TO_RITA.to - T.TO_RITA.from + 6))
      const dock = smooth(span(f, T.DOCK.from, T.DOCK.to - T.DOCK.from))
      const wait = lineY - rita.h / 2 - MARGIN - 6
      const lift = Math.sin(Math.PI * travel)
      const alone = out(span(f, T.TEARS.header + T.TEAR_LEN, 30))
      rita.show(
        dock >= 1
          ? null
          : {
              x: lerp(base.x, phoneX, travel),
              y: lerp(base.y, wait, travel) + dock * (rita.h + MARGIN * 2 + 12),
              z: 30 * alone * (1 - dock) + 260 * lift + 16 * travel,
              rz: 0.16 * lift + 0.02 * Math.sin(f / 26) * alone * (1 - travel),
              rx: 0.25 * lift,
            },
      )
      rita.material.clippingPlanes = dock > 0 ? [above] : []
      const flat = resting(rita, 2, lerp(1, 0.15, smooth(span(f, T.DOCK.from - 20, 30))))
      rita.bend((x, y) => {
        const [bx, by, bz] = flat(x, y)
        return [bx, by, bz + 34 * lift * Math.sin(x / 120 + f / 9)]
      })
      const near = f > T.TO_RITA.from - 4 && f < T.TO_MIGUEL.to + 4
      phoneEmpty.show(near ? { x: phoneX, y: phoneY, z: 10 } : null)
      const done = smooth(span(f, T.TAP + 7, 10))
      phoneDone.show(near && done > 0 ? { x: phoneX, y: phoneY, z: 11.5 } : null)
      phoneDone.material.opacity = done
      phoneDone.mesh.castShadow = false
      row.show(near && dock > 0 && done < 1 ? { x: rowX, y: lineY - row.h / 2 + row.h * dock, z: 11 } : null)
      row.mesh.castShadow = false
    }

    // 3. Miguel
    const third = f > T.TO_MIGUEL.from - 4 && f < T.TO_MONTH.to + 4
    debts.forEach((d, i) => {
      const t = out(span(f, T.TO_MIGUEL.to - 26, 40))
      const at = T.STAMPS[i]
      const hit = f >= at ? Math.exp(-(f - at) / 7) : 0
      const pose: Pose = { ...d.pose, x: d.pose.x + d.from.x * (1 - t), y: d.pose.y + d.from.y * (1 - t), z: 2 + i * 90 * (1 - t), rz: (d.pose.rz ?? 0) + (i ? 0.3 * (1 - t) : 0) + 0.02 * hit * Math.sin((f - at) * 1.3) }
      d.paper.show(third ? pose : null)
      if (third) d.paper.bend(resting(d.paper, 5 + i, 1 - 0.7 * hit))
      d.ink.visible = third && f >= at
      place(d.ink, { x: pose.x + d.inkAt.x, y: pose.y + d.inkAt.y, z: 36, rz: -0.13 + i * 0.07 })
    })
    {
      const i = f < T.STAMPS[0] + 18 ? 0 : 1
      const t = f - T.STAMPS[i]
      const high = t < 0 ? (-t / 13) ** 2 : (Math.max(0, t - 3) / 15) ** 2
      stamper.visible = third && high <= 1
      const d = debts[i]
      place(stamper, { x: d.pose.x + d.inkAt.x + high * 420, y: d.pose.y + d.inkAt.y + high * 520, z: 96 + high * 1500, rz: -0.13 + i * 0.07 + high * 0.3 })
    }
    {
      const a = enter(f, T.PAYS, vertical ? 1100 : 700)
      const gone = span(f, T.LIST - 6, 26) ** 2
      const x = s2.x + (vertical ? 540 : 1390)
      pays.show(third && f >= T.PAYS && gone < 1 ? { x: x + gone * (vertical ? 1100 : 900), y: s2.y + (vertical ? 1090 : 700) + a.off, z: a.z, rz: a.rz + gone * 0.2 } : null)
      const l = enter(f, T.LIST, vertical ? 1100 : 700)
      list.show(third && f >= T.LIST ? { x, y: s2.y + (vertical ? 1240 : 765) + l.off, z: l.z + 4, rz: -l.rz } : null)
    }

    // 4. Mês: os talões caem em cima uns dos outros e o Balanço aterra no monte.
    const fourth = f > T.TO_MONTH.from - 4 && f < T.TO_END.to + 4
    receipts.forEach((r, i) => {
      const at = T.DROPS[i]
      const t = span(f, at - 16, 16)
      const visible = fourth && t > 0
      const high = (1 - t) ** 1.6
      const burst = out(span(f, T.BALANCE, 30)) * 0.42
      const flop = f >= at ? Math.exp(-(f - at) / 6) : 0
      r.paper.show(visible ? { x: r.x + r.dx * burst + high * 160, y: r.y + r.dy * burst - high * 260, z: 3 + i * 14 + high * 1500, rz: r.rz + r.spin * high + burst * r.spin * 0.12, rx: high * 0.7, ry: high * -0.5 } : null)
      if (visible) r.paper.bend(resting(r.paper, i * 1.7, 0.4 + 2 * high + 1.2 * flop))
    })
    {
      const t = span(f, T.BALANCE - 18, 18)
      const high = (1 - t) ** 1.7
      balance.show(fourth && t > 0 ? { x: s3.x + heap.x, y: s3.y + heap.y - high * 200, z: 150 + high * 1700, rz: -0.12 * high } : null)
    }

    // 5. O último talão desenrola-se por baixo da mascote.
    const fifth = f > T.TO_END.from - 4
    const roll = 1 - (1 - span(f, T.UNROLL.from, T.UNROLL.to - T.UNROLL.from)) ** 2.6
    // Em 9:16 pára por baixo do nome e só abre o resto quando a voz diz a frase.
    const half = vertical ? (408 + MARGIN) / (eh + MARGIN * 3) : 1
    const rest = smooth(span(f, T.UNROLL_REST.from, T.UNROLL_REST.to - T.UNROLL_REST.from))
    end.show(fifth ? endPose : null)
    if (fifth) end.bend(unroll(roll * half + rest * (1 - half)))

    renderer.render(scene, camera)
  }
  return { render, dispose: () => renderer.dispose() }
}
