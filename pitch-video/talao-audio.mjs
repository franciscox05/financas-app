// Som do vídeo "Talão": música nova (100 BPM, Fá maior) e efeitos, misturados em public/music/talao.wav.
// Os tempos vêm de src/talao/timeline.ts; o motor está em som.mjs.
import { createSound } from './som.mjs'
import * as T from './src/talao/timeline.ts'

const { kit, clip, marimba, bass, kick, snap, brush, write } = createSound(T)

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

write('talao', [[T.TAP, 0.6], [T.STAMPS[0], 0.55], [T.STAMPS[1], 0.55], [T.BALANCE, 0.7]])
