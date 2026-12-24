// A mesa vista de cima, comum aos vídeos de papel: luz, câmara, papel que dobra, cartões da app, carimbo e rolo.
// Unidades = px do vídeo com zoom 1, y para baixo.
import * as THREE from 'three'
import { MARGIN, paper, type Edges } from './textures'

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
export const lerp = (a: number, z: number, t: number) => a + (z - a) * t
export const span = (f: number, from: number, len: number) => clamp01((f - from) / len)
export const out = (t: number) => 1 - (1 - t) ** 4
export const outSoft = (t: number) => 1 - (1 - t) ** 2.2
export const inOut = (t: number) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2)
export const smooth = (t: number) => t * t * (3 - 2 * t)

export type Bend = (x: number, y: number) => [number, number, number]
export type Pose = { x: number; y: number; z?: number; rx?: number; ry?: number; rz?: number; s?: number }


type Size = { w: number; h: number }

export const createStage = (canvas: HTMLCanvasElement, W: number, H: number, background: string) => {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(1)
  renderer.setSize(W * 2, H * 2, false)
  renderer.localClippingEnabled = true
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(background)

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
  // Papel pousado nunca fica perfeitamente liso.
  const resting = (p: Size, seed: number, amount = 1): Bend => (x, y) => {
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

  // O carimbo: um bloco que cai, tapa a tira e volta a subir.
  const makeStamper = (w: number, h: number) => {
    const stamper = new THREE.Group()
    const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, 90), new THREE.MeshLambertMaterial({ color: '#1a31ad' }))
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(52, 62, 170, 48), new THREE.MeshLambertMaterial({ color: '#3450d6' }))
    grip.rotation.x = Math.PI / 2
    grip.position.z = 130
    block.castShadow = grip.castShadow = true
    stamper.add(block, grip)
    scene.add(stamper)
    return stamper
  }
  // Desenrolar: o que ainda não saiu está enrolado na ponta, num cilindro que vai encolhendo.
  const unroll = (end: Size, progress: number, vertical: boolean): Bend => {
    const length = vertical ? end.h : end.w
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

  const draw = (cam: { x: number; y: number; zoom: number }) => {
    camera.position.set(cam.x, -cam.y, distance / cam.zoom)
    sun.target.position.set(cam.x, -cam.y, 0)
    sun.position.set(cam.x - 900, -cam.y + 1300, 2600)
    renderer.render(scene, camera)
  }
  return { scene, texture, place, makePaper, makeCard, resting, makeStamper, unroll, draw, dispose: () => renderer.dispose() }
}
