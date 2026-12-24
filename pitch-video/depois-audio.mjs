// Som do episódio 1, "depois dou-te" (100 BPM, Fá maior): cada "depois" repete a mesma pergunta, cada vez mais grave;
// a resposta só chega com o lembrete. Tempos em src/depois/timeline.ts, motor em som.mjs.
import { createSound } from './som.mjs'
import * as T from './src/depois/timeline.ts'

const { level, kit, marimba, bass, kick, snap, brush, write } = createSound(T)
const near = (frame) => Math.round((frame / T.BEAT) * 4) / 4

// --- Efeitos ---------------------------------------------------------------------------------------------
T.LATERS.forEach((f, i) => kit('pop-medium-in', f + 2, 0.6, -0.3, 1 - i * 0.07))
kit('pop-small-in', T.TYPING + 2, 0.4, -0.3)
kit('whoosh-medium-medium', T.APP + 8, 0.45)
kit('pop-small-bubble', T.AMOUNT, 0.4)
kit('whoosh-slow-soft', (T.TO_BUTTON.from + T.TO_BUTTON.to) / 2, 0.3)
kit('click-tap-medium', T.TAP, 0.8)
kit('whoosh-fast-medium', T.BACK + 12, 0.45)
kit('pop-large-in', T.REPLY + 2, 0.6, 0.3)
kit('pop-medium-in', T.PAID + 2, 0.6, -0.3, 1.15)
kit('notification-success-soft', T.PAID + 8, 0.45)
kit('whoosh-slow-soft', T.END + 16, 0.4)
kit('money-coin-spin', T.TAGLINE + 4, 0.3)

// --- Música ----------------------------------------------------------------------------------------------
for (const [n, m] of [[0, 65], [0.5, 69], [1, 72], [1.5, 69]]) marimba(n, m, 0.2)
const app = Math.round(T.APP / T.BEAT)
const end = near(T.END + 20)
T.LATERS.forEach((f, i) => [[0, 72], [0.5, 70], [1, 67]].forEach(([o, m]) => marimba(near(f) + o, m - i * 2, 0.2, -0.35)))
for (let n = 3; n < app; n++) {
  kick(n, n % 2 ? 0.25 : 0.5)
  if (n % 4 === 3) bass(n, [41, 38, 36][Math.floor(n / 4) % 3], 0.9, 0.4)
  brush(n + 0.5, 0.13)
}
level(0.72)
// Na app a batida abre.
for (let n = app; n < end; n++) {
  const root = [41, 38, 46, 48][Math.floor((n - app) / 4) % 4]
  const notes = { 41: [65, 69, 72], 38: [62, 65, 69], 46: [62, 65, 70], 48: [64, 67, 72] }[root]
  kick(n, (n - app) % 2 ? 0.34 : 0.7)
  if ((n - app) % 2 === 0) bass(n, root, 0.9, 0.42)
  else snap(n, 0.32)
  brush(n + 0.5, 0.16)
  brush(n + 0.75, 0.08, 0.6)
  marimba(n, notes[(n - app) % 3], 0.17, -0.3)
  marimba(n + 0.5, notes[(n - app + 1) % 3] + 12, 0.13, 0.3)
}
// "Já te enviei!": a resposta à pergunta dos "depois", a subir.
;[[0, 72], [0.25, 74], [0.5, 77]].forEach(([o, m]) => marimba(near(T.PAID) + o, m, 0.22, -0.35))
kick(end, 0.8)
bass(end, 46, 1.2, 0.42)
;[70, 74, 77].forEach((m, i) => marimba(end + i * 0.25, m, 0.2, (i - 1) * 0.5))
const final = near(T.TAGLINE)
kick(final, 0.85)
bass(final, 41, 3.5, 0.5)
;[53, 65, 69, 72, 77, 81].forEach((m, i) => marimba(final + i * 0.045, m, 0.2, (i - 2.5) * 0.32))

write('depois', [[T.TAP, 0.6]])
