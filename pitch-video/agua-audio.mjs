// Som do episódio 3, "só bebe água" (100 BPM, Mi bemol maior): cada pedido tem a sua nota; "por igual" obriga todos à mesma,
// e em partes cada um volta à sua. Tempos em src/agua/timeline.ts, motor em som.mjs.
import { createSound } from './som.mjs'
import * as T from './src/agua/timeline.ts'

const { level, kit, marimba, bass, kick, brush, groove, ending, write } = createSound(T)
const near = (frame) => Math.round((frame / T.BEAT) * 4) / 4
const PANS = [-0.55, -0.2, 0.2, 0.55]
const NOTES = [67, 70, 75, 51] // sushi, vinho, sobremesa e, muito em baixo, a água

// --- Efeitos ---------------------------------------------------------------------------------------------
T.GUESTS.forEach(({ at }, i) => at > 0 && kit('pop-medium-in', at + 3, 0.55, PANS[i], 1 + i * 0.08))
kit('data-tick', T.BILL, 0.45)
kit('reverse-whoosh-short-soft', T.EQUAL, 0.4)
kit('impact-heavy-firm', T.EQUAL + 3, 0.7)
kit('whoosh-medium-medium', T.APP + 8, 0.45)
kit('click-tap-medium', T.PARTS + 4, 0.7)
kit('whoosh-fast-medium', T.BACK + 10, 0.4)
kit('swipe-medium-soft', T.WATER - 6, 0.45, 0.5)
kit('pop-large-bubble', T.WATER + 2, 0.55, 0.5)
kit('whoosh-slow-soft', T.END + 16, 0.4)
kit('money-coin-spin', T.TAGLINE + 4, 0.3)

// --- Música ----------------------------------------------------------------------------------------------
level(1.1)
const app = Math.round(T.APP / T.BEAT)
const end = near(T.END + 20)
const equal = near(T.EQUAL)
for (const [n, m] of [[0, 63], [1, 67], [2, 70]]) marimba(n, m, 0.2)
for (let n = 3; n < app; n++) {
  if (Math.abs(n - equal) < 0.6) continue // o salto das barras fica sozinho
  kick(n, n % 2 ? 0.25 : 0.5)
  if (n % 4 === 3) bass(n, n % 8 === 3 ? 39 : 36, 0.9, 0.4)
  brush(n + 0.5, 0.13)
  marimba(n + 0.5, [58, 63][n % 2], 0.13, 0.25)
}
T.GUESTS.forEach(({ at }, i) => at > 0 && marimba(near(at), NOTES[i], 0.22, PANS[i]))
for (const [i, pan] of PANS.entries()) [0, 0.5, 1].forEach((o) => marimba(equal + o + i * 0.02, 63, 0.13, pan))
bass(equal, 39, 1.2, 0.45)
level(0.72)
groove(app, end, -2)
NOTES.forEach((m, i) => marimba(near(T.WATER) + i * 0.25, m, 0.2, PANS[i]))
level(0.6)
ending(end, near(T.TAGLINE), -2)

write('agua', [[T.EQUAL + 3, 0.6], [T.PARTS + 4, 0.65]])
