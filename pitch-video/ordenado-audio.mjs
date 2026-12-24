// Som de "Para onde foi o ordenado?" (100 BPM, Fá maior): o papel é o protagonista, a música entra ao quarto tempo.
// Tempos em src/ordenado/timeline.ts, motor em som.mjs.
import { createSound } from './som.mjs'
import * as T from './src/ordenado/timeline.ts'

const { level, kit, clip, marimba, bass, kick, snap, brush, ending, write } = createSound(T)
const near = (frame) => Math.round((frame / T.BEAT) * 4) / 4

// --- Efeitos ---------------------------------------------------------------------------------------------
clip('printer-345056', 0.05, T.PRINT_HEADER.from, T.PRINT_HEADER.to + 4, 0.12, 0.05)
T.PRINT_LINES.forEach((f, i) => clip('printer-345056', 2.4 + i * 0.4, f, T.PRINT_LINE_LEN + 2, 0.15, 0.05, 1.08 + i * 0.05))
// O resto do mês, uma linha de cada vez e cada vez mais depressa (a mesma curva de world.ts).
const LINES = 6.5
const lineAt = (i) => T.RUN.from + (T.RUN.to - T.RUN.from) * (i / LINES) ** 0.8
for (let i = 0; i < LINES; i++) clip('printer-345056', 2.4 + (i % 4) * 0.4, Math.round(lineAt(i)), Math.max(7, Math.round((Math.min(T.RUN.to, lineAt(i + 1)) - lineAt(i)) * 0.85)), 0.14, 0.05, 1.15 + i * 0.05)
clip('printer-476011', 2.05, T.CUT - 4, 14, 0.13)
clip('rip-568961', 0.03, T.TEAR, T.TEAR_LEN + 6, 0.18, 0.1)
for (const m of [T.TO_PHONE, T.TO_REPEAT, T.TO_LIMIT, T.TO_SEARCH, T.TO_MONTH, T.TO_END]) kit('whoosh-slow-soft', (m.from + m.to) / 2, 0.3)
kit('foley-paper-slide', (T.DOCK.from + T.DOCK.to) / 2, 0.7)
kit('click-tap-medium', T.TAP, 0.8)
kit('notification-success-soft', T.TAP + 9, 0.45)
T.RENTS.forEach((f, i) => kit('foley-paper-touch', f, 0.7, [-0.3, 0.3, 0][i], 0.94 + i * 0.07))
kit('foley-card-slide', T.DUE, 0.55)
kit('click-tap-medium', T.LAUNCH, 0.8)
kit('impact-heavy-firm', T.STAMP, 0.95)
kit('impact-deep-soft', T.STAMP, 0.4)
kit('impact-medium-soft', T.LIMIT_SET, 0.7, 0.3)
// O rolo a abrir: papel a correr e a parar antes do limite.
kit('foley-paper-slide', T.SPENT.from + 20, 0.8, -0.2, 0.75)
clip('printer-345056', 0.5, T.SPENT.from + 6, T.SPENT.to - T.SPENT.from - 8, 0.06, 0, 1.2)
T.TYPE.forEach((f, i) => kit('keyboard-typing-quick-short', f, 0.4, 0, 1 + i * 0.06, 22))
for (let i = 0; i < 12; i++) kit(i % 3 ? 'foley-paper-touch' : 'foley-paper-slide', T.RUSTLE.from + i * T.RUSTLE.step + 5, i % 3 ? 0.55 : 0.4, i % 2 ? -0.5 : 0.5, 0.95 + (i % 5) * 0.08)
kit('foley-paper-slide', T.FOUND + 8, 0.6, 0, 1.15)
kit('data-number-land', T.RESULT, 0.4)
T.DROPS.forEach((f, i) => kit('foley-paper-touch', f, 0.6, i % 2 ? 0.45 : -0.45, 0.9 + (i % 4) * 0.08))
kit('impact-medium-soft', T.BALANCE, 0.8)
kit('money-register', T.BALANCE + 6, 0.38)
kit('foley-paper-slide', (T.UNROLL.from + T.UNROLL.to) / 2 - 10, 0.75, 0, 0.8)
kit('money-coin-spin', T.UNROLL_REST.to + 4, 0.3)

// --- Música: um acorde por compasso, sempre no mesmo volume ----------------------------------------------------
const CHORDS = [
  [38, [62, 65, 69, 72]], // Dm7
  [46, [62, 65, 70, 74]], // Bb
  [41, [65, 69, 72, 76]], // F
  [36, [64, 67, 70, 74]], // C9
]
const RIFFS = [
  [[0, 0], [0.75, 2], [1.5, 3], [2.5, 2], [3.5, 1]],
  [[0, 3], [0.5, 2], [1.5, 1], [2, 2], [3, 0], [3.75, 1]],
]
const end = near(T.UNROLL.from + 20)
for (let bar = 0; 4 + bar * 4 < end; bar++) {
  const at = 4 + bar * 4
  const intro = bar < 2 // enquanto a impressora fala, sem estalos nem escovas a mais
  level(bar === 9 ? 0.75 : 0.93)
  const [root, notes] = CHORDS[bar % 4]
  const play = (n, note) => n < end && note(n)
  for (let i = 0; i < 4; i++) {
    play(at + i, (n) => kick(n, i % 2 ? 0.3 : 0.6))
    if (i % 2 && !intro) play(at + i, (n) => snap(n, 0.34))
    play(at + i + 0.54, (n) => brush(n, 0.15))
    if (!intro) play(at + i + 0.79, (n) => brush(n, 0.08, 0.6))
  }
  for (const [o, shift, len] of [[0, 0, 0.9], [1.5, 0, 0.5], [2, 7, 0.8]]) play(at + o, (n) => bass(n, root + shift, len, 0.4))
  for (const [o, i] of RIFFS[bar % 2]) play(at + o + (o % 1 ? 0.04 : 0), (n) => marimba(n, notes[i] + (bar % 4 > 1 ? 12 : 0), 0.19, (i - 1.5) * 0.5))
}
// Cada talão que cai no monte dá uma nota, sempre a subir, até ao Balanço.
level(0.8)
;[60, 62, 65, 67, 70, 72, 74, 77, 79].forEach((midi, i) => marimba(T.DROPS[i] / T.BEAT, midi, 0.2, i % 2 ? 0.55 : -0.55))
level(0.82)
const last = near(T.LAST_WORD)
for (const [n, m] of [[end + 1, 72], [end + 1.5, 74], [end + 2, 77]]) if (n < last) marimba(n, m, 0.18)
kick(end + 1, 0.35)
bass(end + 1.5, 48, 0.9, 0.36)
ending(end, last)

write('ordenado', [[T.TAP, 0.6], [T.STAMP, 0.55], [T.BALANCE, 0.7]])
