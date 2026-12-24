// Som de "Segue a moeda" (100 BPM, Fá maior): a moeda é o instrumento, cada salto é uma nota. Tempos em src/moeda/timeline.ts.
import { createSound } from './som.mjs'
import * as T from './src/moeda/timeline.ts'

const { level, kit, marimba, bass, kick, brush, groove, ending, write } = createSound(T)
const near = (frame) => Math.round((frame / T.BEAT) * 2) / 2

// --- Efeitos ------------------------------------------------------------------------------------------------
kit('pop-large-in', T.SLIP, 0.6)
for (const [from, to] of Object.values(T.MOVES)) kit('whoosh-slow-soft', (from + to) / 2, 0.3)
T.HITS.slice(0, 5).forEach((f, i) => kit('money-coin-drop', f, 0.42, [-0.3, 0.3, -0.3, 0.35, -0.4][i], 1 + i * 0.05, 20))
kit('click-tap-medium', T.PRESS, 0.9)
kit('notification-success-soft', T.PRESS + 9, 0.45)
kit('click-tap-medium', T.REBOUND, 0.5)
kit('money-coin-stack', T.SPLIT, 0.5)
T.SHARES.forEach((f, i) => kit('money-coin-drop', f, 0.5, [-0.3, 0.3, -0.2, 0.2][i], 0.94 + i * 0.07, 26))
kit('impact-medium-soft', T.LIMIT, 0.6)
kit('money-coin-drop', T.FILL[0] - 8, 0.35, -0.4)
kit('foley-card-slide', (T.FILL[0] + T.FILL[1]) / 2, 0.45)
kit('data-number-land', T.FILL[1], 0.4, 0.3)
kit('money-coins-pour', T.POUR + 6, 0.45)
T.CATS.forEach((f, i) => kit('money-coin-drop', f, 0.42, -0.35, 1 + i * 0.05, 22))
kit('money-register', T.TOTAL, 0.4)
kit('pop-medium-bubble', T.PEEK + 4, 0.55, 0.3)
kit('pop-medium-bubble', T.PEEK + 10, 0.4, 0.4, 1.15)
kit('whoosh-medium-medium', (T.HIDE[0] + T.HIDE[1]) / 2, 0.55)
kit('impact-medium-soft', T.DOCK, 0.5, 0.3)
kit('click-toggle-on-firm', T.DAY, 0.9, -0.3)
kit('click-toggle-off-firm', T.NIGHT, 0.9, 0.3)
kit('money-coin-drop', T.HOME, 0.55)

// --- Música: abre quando a moeda foge, cala-se um compasso para se ver quem espreita ---------------------------
level(0.85)
;[0, 1, 2, 3].forEach((n) => brush(n + 0.5, 0.14))
marimba(0, 65, 0.2, -0.2)
marimba(1, 69, 0.18, 0.2)
;[65, 69, 72, 77].forEach((m, i) => marimba(near(T.say(1.5)) + i * 0.25, m, 0.2, (i - 1.5) * 0.3))
kick(near(T.say(1.5)), 0.6)
const start = Math.ceil(T.MOVES.registo[0] / T.BEAT)
const peek = Math.floor(T.PEEK / T.BEAT)
const day = Math.round(T.DOCK / T.BEAT)
const end = near(T.HOME)
groove(start, peek)
bass(peek, 38, 1.5, 0.35)
;[62, 65, 62].forEach((m, i) => marimba(peek + 1 + i * 0.5, m, 0.13, 0.4))
groove(day, Math.floor(end))
level(0.75)
// Os saltos no Registo sobem a escala; as categorias também.
;[65, 67, 69, 72, 74, 77].forEach((m, i) => marimba(T.HITS[i] / T.BEAT, m, 0.2, i % 2 ? 0.4 : -0.4))
;[65, 69, 72, 77].forEach((m, i) => marimba(T.SHARES[i] / T.BEAT, m, 0.2, i % 2 ? 0.4 : -0.4))
;[62, 65, 67, 70, 72, 77].forEach((m, i) => marimba(T.CATS[i] / T.BEAT, m, 0.18, i % 2 ? 0.4 : -0.4))
ending(end, near(T.LAST_WORD))

write('moeda', [[T.PRESS, 0.6], [T.SPLIT, 0.7], [T.HOME, 0.7]])
