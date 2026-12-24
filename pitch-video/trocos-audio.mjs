// Som do episódio 2, "nunca tem trocos" (100 BPM, Sol maior): cada chávena é uma nota mais aguda, e a app resolve a escala.
// Tempos em src/trocos/timeline.ts, motor em som.mjs.
import { createSound } from './som.mjs'
import * as T from './src/trocos/timeline.ts'

const { level, kit, marimba, bass, kick, brush, groove, ending, write } = createSound(T)
const near = (frame) => Math.round((frame / T.BEAT) * 4) / 4
const SCALE = [67, 69, 71, 74, 76]

// --- Efeitos ---------------------------------------------------------------------------------------------
kit('pop-medium-in', T.ASK + 2, 0.55, 0.3)
kit('pop-medium-in', T.PROMISE + 2, 0.55, 0.3, 1.08)
kit('pop-medium-in', T.AGAIN + 2, 0.55, 0.3, 0.92)
T.CUPS.forEach((f, i) => kit('foley-glass-touch', f, 0.75, -0.35, 1 + i * 0.05))
kit('whoosh-medium-medium', T.APP + 8, 0.45)
T.ROWS.forEach((f, i) => kit('data-tick', f + 6, 0.45, 0, 1 + i * 0.06))
kit('whoosh-medium-soft', T.TO_BALANCE + 13, 0.35)
kit('money-coin-drop', T.COUNT.to, 0.5)
kit('whoosh-slow-soft', T.END + 16, 0.4)
kit('money-coin-spin', T.TAGLINE + 4, 0.3)

// --- Música ----------------------------------------------------------------------------------------------
level(1.1)
const app = Math.round(T.APP / T.BEAT)
const end = near(T.END + 20)
for (const [n, m] of [[0, 67], [0.75, 71], [1.5, 74], [2.25, 71]]) marimba(n, m, 0.2)
for (let n = 3; n < app; n++) {
  kick(n, n % 2 ? 0.25 : 0.5)
  if (n % 4 === 3) bass(n, n % 8 === 3 ? 43 : 40, 0.9, 0.4)
  brush(n + 0.5, 0.13)
  if (n % 2) marimba(n + 0.5, n % 4 === 3 ? 62 : 59, 0.15, 0.3)
}
T.CUPS.forEach((f, i) => marimba(near(f), SCALE[i], 0.22, -0.35))
level(0.72)
groove(app, end, 2)
T.ROWS.forEach((f, i) => marimba(near(f), SCALE[i] + 12, 0.16, -0.2))
level(0.6)
ending(end, near(T.TAGLINE), 2)

write('trocos', [[T.COUNT.to, 0.65]])
