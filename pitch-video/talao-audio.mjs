// Som do vídeo "Talão": música nova (100 BPM, Fá maior) e efeitos, misturados em public/music/talao.wav.
// Os tempos vêm de src/talao/timeline.ts. Efeitos: SFX Kit (CC0,
// github.com/wyzowl/sfx-kit), em ~/Documents/sfx-kit ou na pasta SFX_KIT, e gravações do Freesound (CC0).
// A música é sintetizada aqui.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import * as T from './src/talao/timeline.ts'

const SR = 48000
const KIT = process.env.SFX_KIT ?? `${homedir()}/Documents/sfx-kit`
const N = Math.round((T.DURATION / T.FPS) * SR)
const at = (frame) => Math.round((frame / T.FPS) * SR)
const beat = (n) => at(n * T.BEAT)
const bus = () => [new Float32Array(N), new Float32Array(N)]
const music = bus()
const wet = bus() // envio para a reverberação
const fx = bus()

let seed = 7
const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
const noise = () => rand() * 2 - 1

// Junta um som (função de amostra ou array) a um barramento, com volume e posição (-1 a 1).
const put = (target, start, length, sample, gain = 1, pan = 0, send = 0) => {
  const l = gain * Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2
  const r = gain * Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2
  for (let i = 0; i < length; i++) {
    const j = start + i
    if (j < 0 || j >= N) continue
    const v = sample(i, i / SR)
    target[0][j] += v * l
    target[1][j] += v * r
    if (send) {
      wet[0][j] += v * l * send
      wet[1][j] += v * r * send
    }
  }
}
// Filtro passa-banda simples (biquad).
const band = (freq, q) => {
  const w = (2 * Math.PI * freq) / SR
  const a = Math.sin(w) / (2 * q)
  const c = Math.cos(w)
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  return (x) => {
    const y = (a * x - a * x2 + 2 * c * y1 - (1 - a) * y2) / (1 + a)
    x2 = x1; x1 = x; y2 = y1; y1 = y
    return y
  }
}

// --- Efeitos do kit, alinhados pelo ponto de sincronismo de cada ficha -----------------------------
const sheet = JSON.parse(readFileSync(`${KIT}/sounds.json`, 'utf8'))
const catalogue = new Map((sheet.sounds ?? sheet).map((s) => [s.id, s]))
const cache = new Map()
const kit = (id, frame, gain, pan = 0, rate = 1, frames = Infinity) => {
  const info = catalogue.get(id)
  if (!info) throw new Error(`não existe no SFX Kit: ${id}`)
  if (!cache.has(id)) {
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', `${KIT}/${info.file}`, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 })
    cache.set(id, new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)))
  }
  const data = cache.get(id)
  put(fx, at(frame) - Math.round((info.sync.at / rate) * SR), Math.min(at(frames), Math.floor(data.length / rate) - 1), (i) => {
    const p = i * rate
    const k = Math.floor(p)
    const cut = Math.min(1, (at(frames) - i) / 500) // corte sem estalido
    return (data[k] + (data[k + 1] - data[k]) * (p - k)) * cut
  }, gain, pan)
}

// --- Impressora e rasgão: gravações a sério (public/sfx/freesound, CC0) -----------------------------------
// Toca um bocado do ficheiro (a partir de `from`, em segundos) durante `frames`, nivelado para `level` de RMS.
const clips = new Map()
const clip = (name, from, frame, frames, level, pan = 0, rate = 1) => {
  if (!clips.has(name)) {
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', `public/sfx/freesound/${name}.mp3`, '-ac', '1', '-af', 'highpass=f=120', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 })
    clips.set(name, new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)))
  }
  const data = clips.get(name)
  const first = Math.round(from * SR)
  const len = Math.min(at(frames), Math.floor((data.length - first - 2) / rate))
  let power = 0
  for (let i = 0; i < len; i++) power += data[first + Math.floor(i * rate)] ** 2
  const gain = level / Math.sqrt(power / len)
  put(fx, at(frame), len, (i) => {
    const p = first + i * rate
    const k = Math.floor(p)
    return (data[k] + (data[k + 1] - data[k]) * (p - k)) * Math.min(1, i / 250, (len - i) / 1200)
  }, gain, pan)
}
clip('printer-345056', 0.05, T.PRINT_HEADER.from, T.PRINT_HEADER.to + 4, 0.12, 0.05)
T.PRINT_COUPONS.forEach((f, i) => clip('printer-345056', 2.4 + i * 0.4, f, T.PRINT_COUPON_LEN + 2, 0.15, 0.05, 1.12 + i * 0.05))
clip('printer-476011', 2.05, T.CUT - 4, 26, 0.13)
clip('rip-568961', 0.03, T.TEARS.miguel, T.TEAR_LEN + 4, 0.17, -0.45)
clip('rip-568960', 0.03, T.TEARS.joao, T.TEAR_LEN + 3, 0.165, 0.5)
clip('rip-568961', 0.03, T.TEARS.tu, T.TEAR_LEN + 3, 0.165, -0.5, 1.1)
clip('rip-804974', 0.2, T.TEARS.header, T.TEAR_LEN + 16, 0.18, 0.15, 1.55)
for (const m of [T.TO_RITA, T.TO_MIGUEL, T.TO_MONTH, T.TO_END]) kit('whoosh-slow-soft', (m.from + m.to) / 2, 0.32)
kit('foley-paper-slide', (T.DOCK.from + T.DOCK.to) / 2, 0.7)
clip('printer-345056', 0.5, T.DOCK.from + 4, T.DOCK.to - T.DOCK.from - 6, 0.07, 0.05, 1.1)
kit('click-tap-medium', T.TAP, 0.8)
kit('notification-success-soft', T.TAP + 9, 0.5)
kit('foley-card-slide', T.PAYS + 6, 0.6, 0.1)
for (const f of T.STAMPS) {
  kit('impact-heavy-firm', f, 0.95)
  kit('impact-deep-soft', f, 0.4)
}
kit('foley-card-slide', T.LIST + 6, 0.6, -0.1)
T.DROPS.forEach((f, i) => kit('foley-paper-touch', f, 0.6, i % 2 ? 0.55 : -0.55, 0.9 + (i % 4) * 0.08))
kit('impact-medium-soft', T.BALANCE, 0.8)
kit('money-register', T.BALANCE + 6, 0.42)
kit('foley-paper-slide', (T.UNROLL.from + T.UNROLL.to) / 2 - 10, 0.75, 0, 0.8)
kit('money-coin-spin', T.UNROLL.to + 4, 0.3)

// --- Música -----------------------------------------------------------------------------------------------
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12)
const marimba = (n, midi, gain, pan = 0) => {
  const f = hz(midi)
  const ring = Math.min(1.5, 0.75 * (440 / f) ** 0.5)
  put(music, beat(n) + Math.round(noise() * 90), at(80), (i, t) =>
    Math.min(1, i / 40) * (Math.sin(2 * Math.PI * f * t) * Math.exp(-t / (ring * 0.42)) + 0.32 * Math.sin(2 * Math.PI * f * 3.93 * t) * Math.exp(-t / 0.07) + 0.1 * Math.sin(2 * Math.PI * f * 9.3 * t) * Math.exp(-t / 0.02)), gain * (0.9 + rand() * 0.2), pan, 0.3)
}
const bass = (n, midi, beats, gain = 0.5) => {
  const f = hz(midi)
  const len = beat(beats)
  put(music, beat(n), len, (i, t) => {
    const env = Math.min(1, i / 120) * Math.exp(-t / 0.42) * Math.min(1, (len - i) / 900)
    return env * Math.tanh(1.5 * (Math.sin(2 * Math.PI * f * t) + 0.42 * Math.sin(4 * Math.PI * f * t) * Math.exp(-t / 0.16) + 0.14 * Math.sin(6 * Math.PI * f * t) * Math.exp(-t / 0.08)))
  }, gain)
}
const kick = (n, gain = 0.8) => put(music, beat(n), at(20), (i, t) => Math.sin(2 * Math.PI * (48 * t + 5.2 * (1 - Math.exp(-t / 0.028)))) * Math.exp(-t / 0.13) * Math.min(1, i / 30), gain)
const snap = (n, gain = 0.4) => {
  const a = band(1900, 1.6), c = band(3600, 1.2)
  put(music, beat(n), at(14), (i, t) => (a(noise()) * 2.2 + c(noise()) * 1.4) * (Math.exp(-t / 0.045) + 0.7 * (t > 0.011 ? Math.exp(-(t - 0.011) / 0.03) : 0)) * 0.7, gain, 0.12, 0.35)
}
const brush = (n, gain = 0.12, pan = -0.6) => {
  const a = band(7800, 0.8)
  put(music, beat(n), at(8), (i, t) => a(noise()) * Math.min(1, i / 250) * Math.exp(-t / 0.032) * 2, gain, pan)
}

// Um acorde por compasso de 4 batidas, a partir do primeiro rasgão.
const BARS = [
  { at: 8, root: 41, notes: [65, 69, 72, 76] }, // F
  { at: 12, root: 38, notes: [62, 65, 69, 72] }, // Dm7
  { at: 16, root: 43, notes: [62, 65, 70, 74] }, // Gm7
  { at: 20, root: 36, notes: [64, 67, 70, 74] }, // C9
  { at: 24, root: 41, notes: [65, 69, 72, 76] },
  { at: 28, root: 38, notes: [62, 65, 69, 74] },
  { at: 32, root: 43, notes: [62, 65, 70, 74] },
  { at: 36, root: 36, notes: [64, 67, 70, 74] },
  { at: 40, root: 41, notes: [65, 69, 72, 77] },
]
const swing = 0.04
const RIFFS = [
  [[0, 0], [0.75, 2], [1.5, 3], [2.5, 2], [3, 1], [3.5, 2]],
  [[0, 3], [0.5, 2], [1.5, 1], [2, 2], [3, 0], [3.75, 1]],
]
BARS.forEach((bar, k) => {
  const intro = bar.at === 8
  const build = bar.at === 36
  // A música abre espaço às pancadas do carimbo.
  const free = (o) => T.STAMPS.every((f) => Math.abs(bar.at + o - f / T.BEAT - 0.3) > 0.6)
  for (let i = 0; i < 4; i++) {
    if (free(i)) kick(bar.at + i, i % 2 ? 0.34 : i ? 0.6 : 0.8)
    if (i % 2) snap(bar.at + i, intro ? 0.25 : 0.4)
    if (!intro) {
      brush(bar.at + i + 0.5 + swing, 0.17)
      brush(bar.at + i + 0.25 + swing / 2, 0.07, 0.6)
      brush(bar.at + i + 0.75 + swing, 0.09, 0.6)
    }
  }
  for (const [o, shift, len] of [[0, 0, 0.9], [1.5, 0, 0.5], [2, 7, 0.8], [3.5, -5, 0.5]]) if (free(o)) bass(bar.at + o, bar.root + (shift === -5 ? 7 : shift), len, 0.42)
  if (build) return
  for (const [o, n] of RIFFS[k % 2]) if (free(o)) marimba(bar.at + o + (o % 1 ? swing : 0), bar.notes[n] + (k > 3 ? 12 : 0), k > 3 ? 0.17 : 0.24, (n - 1.5) * 0.5)
  for (const n of bar.notes.slice(0, 3)) marimba(bar.at + (intro ? 0 : 1), n - 12, 0.1, 0.7)
})
// Cada talão que cai no monte dá uma nota, sempre a subir, até ao Balanço.
;[60, 62, 65, 67, 70, 72, 74, 76, 79].forEach((midi, i) => marimba(Math.round((T.DROPS[i] / T.BEAT) * 4) / 4, midi, 0.24, i % 2 ? 0.65 : -0.65))
// Remate: dois passos e o acorde final quando o talão acaba de desenrolar.
kick(44); bass(44, 36, 0.9, 0.45); snap(45, 0.4); bass(45, 43, 0.9, 0.4)
;[[44, 72], [44.5, 74], [45, 76], [45.5, 79]].forEach(([n, m]) => marimba(n, m, 0.22))
kick(46, 0.9); bass(46, 41, 3.5, 0.5)
;[53, 65, 69, 72, 77, 81].forEach((m, i) => marimba(46 + i * 0.045, m, 0.2, (i - 2.5) * 0.32))

// --- Reverberação curta (sala pequena) ----------------------------------------------------------------------
for (const ch of [0, 1]) {
  const input = wet[ch]
  const sum = new Float32Array(N)
  for (const ms of ch ? [31.3, 36.2, 42.6, 47.9] : [29.7, 37.1, 41.1, 45.3]) { // tempos diferentes de cada lado: abre a imagem
    const d = Math.round((ms / 1000) * SR)
    const line = new Float32Array(d)
    let damp = 0
    for (let i = 0; i < N; i++) {
      const y = line[i % d]
      damp += (y - damp) * 0.45
      line[i % d] = input[i] + damp * 0.74
      sum[i] += y * 0.25
    }
  }
  for (let i = 0; i < N; i++) music[ch][i] += sum[i] * 1.5
}

// --- Mistura: a música baixa um pouco nos momentos em que o efeito conta ------------------------------------------
const duck = new Float32Array(N).fill(1)
for (const [f, depth] of [[T.TAP, 0.6], [T.STAMPS[0], 0.55], [T.STAMPS[1], 0.55], [T.BALANCE, 0.7]]) {
  for (let i = -at(3); i < at(34); i++) {
    const j = at(f) + i
    const t = i < 0 ? 1 + i / at(3) : 1 - i / at(34)
    if (j >= 0 && j < N) duck[j] = Math.min(duck[j], 1 - (1 - depth) * t)
  }
}
const fade = (i) => Math.min(1, (N - i) / (SR * 0.5))
const pcm = Buffer.alloc(N * 4)
let peak = 0
for (let i = 0; i < N; i++) for (const ch of [0, 1]) peak = Math.max(peak, Math.abs(music[ch][i] * duck[i] * 0.85 + fx[ch][i]))
const g = Math.min(1, 1.5 / peak) // o que passar de 1 é arredondado pela tanh
for (let i = 0; i < N; i++) for (const ch of [0, 1]) {
  const v = Math.tanh((music[ch][i] * duck[i] * 0.85 + fx[ch][i]) * g) * fade(i) * 0.97
  pcm.writeInt16LE(Math.round(v * 32767), i * 4 + ch * 2)
}
mkdirSync('public/music', { recursive: true })
// Faixas separadas para a versão narrada (talao-voz.mjs). A música vai sem as descidas: lá fica sempre ao mesmo volume.
const stem = (name, value) => {
  const data = new Float32Array(N * 2)
  for (let i = 0; i < N; i++) for (const ch of [0, 1]) data[i * 2 + ch] = value(i, ch) * g * fade(i)
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', `public/music/talao-${name}.wav`], { input: Buffer.from(data.buffer), maxBuffer: 1 << 28 })
}
stem('musica', (i, ch) => music[ch][i] * 0.85)
stem('efeitos', (i, ch) => fx[ch][i])
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 's16le', '-ar', String(SR), '-ac', '2', '-i', '-', 'public/music/talao.wav'], { input: pcm, maxBuffer: 1 << 28 })
console.log('som', (N / SR).toFixed(2), 's, pico antes de limitar', peak.toFixed(2))
