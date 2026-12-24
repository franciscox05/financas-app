// Som do vídeo "Duas versões" (100 BPM, Ré maior): a Sofia responde à esquerda e a Rita à direita, até tocarem juntas.
// Os tempos vêm de src/duas/timeline.ts; o motor está em som.mjs.
import { createSound } from './som.mjs'
import * as T from './src/duas/timeline.ts'

const { level, kit, marimba, bass, kick, snap, brush, write } = createSound(T)
const L = -0.55
const R = 0.55
const beatOf = (frame) => frame / T.BEAT
const near = (frame) => Math.round(beatOf(frame) * 4) / 4 // semicolcheia mais próxima

// --- Efeitos ---------------------------------------------------------------------------------------------
kit('whoosh-medium-medium', T.SPLIT + 2, 0.5)
kit('impact-medium-soft', T.SPLIT + 10, 0.45)
kit('whoosh-fast-soft', T.SOFIA - 2, 0.35, L)
kit('impact-heavy-firm', T.HERS, 0.7, L)
kit('whoosh-fast-soft', T.RITA - 2, 0.35, R)
kit('impact-heavy-firm', T.THEIRS, 0.7, R, 1.12)
// A linha a ser puxada: um esticão por cada vaivém (ver lineAt em Duas.tsx).
for (let n = 0; ; n++) {
  const f = T.TUG + Math.round(((Math.PI * (n + 0.5)) / 11) * T.FPS)
  if (f > T.STRIKES[0] - 14) break
  kit('foley-fabric-slide', f - 6, 0.55, n % 2 ? R : L, 1 + n * 0.05, 18)
}
T.STRIKES.forEach((f, i) => kit('swipe-fast-firm', f, 0.6, i ? R : L))
kit('foley-card-slide', T.SHRINK + 6, 0.5, L)
kit('foley-card-slide', T.SHRINK + 14, 0.5, R)
T.HOLES.forEach((f, i) => kit('pop-medium-out', f, 0.4, i ? R : L))
T.HOPS.forEach((f, i) => kit('pop-medium-in', f, 0.5, i ? L : R))
kit('whoosh-medium-soft', T.SWAP + 14, 0.45)
kit('foley-card-touch', T.SWAP + T.SWAP_LEN - 8, 0.7, L)
kit('foley-card-touch', T.SWAP + T.SWAP_LEN - 4, 0.7, R)
kit('whoosh-slow-soft', T.OPEN + 20, 0.4)
kit('whoosh-medium-soft', (T.TO_RITA.from + T.TO_RITA.to) / 2, 0.3)
kit('click-tap-medium', T.TAP, 0.8)
kit('notification-success-soft', T.TAP + 9, 0.5)
kit('reverse-whoosh-short-soft', T.CLOSE, 0.4)
kit('impact-heavy-firm', T.CLOSE, 0.85)
kit('impact-deep-soft', T.CLOSE, 0.4)
T.NUDGES.forEach((f, i) => kit('pop-small-in', f, 0.45, i ? R : L))
kit('whoosh-slow-soft', T.END + 18, 0.35)
kit('money-coin-spin', T.TAGLINE + 4, 0.3)

// --- Música ----------------------------------------------------------------------------------------------
level(1.35)
// Abertura: só marimba, a frase parte-se em duas com o ecrã.
for (const [n, m] of [[0, 62], [0.75, 66], [1.5, 69]]) marimba(n, m, 0.22)
level(1.05)
// Cada uma com a sua frase, no seu lado.
const hers = [[0, 74], [0.5, 73], [1, 69], [1.75, 66]]
const theirs = [[0, 67], [0.5, 69], [1, 71], [1.75, 74]]
const say = (from, phrase, pan, gain = 0.22) => phrase.forEach(([o, m]) => marimba(from + o, m, gain, pan))
const start = Math.round(beatOf(T.SOFIA))
const answer = Math.round(beatOf(T.RITA))
const tug = Math.round(beatOf(T.TUG))
const stop = Math.floor(beatOf(T.STRIKES[0]))
say(start, hers, L)
say(start + 2.5, hers.slice(0, 3), L, 0.17)
say(answer, theirs, R)
say(answer + 2.5, theirs.slice(0, 2), R, 0.17)
for (let n = start; n < tug; n++) {
  kick(n, n % 2 ? 0.3 : 0.55)
  if ((n - start) % 4 === 0) bass(n, n < answer ? 38 : 43, 0.9, 0.4)
  brush(n + 0.5, 0.12)
}
// "Quem tem razão?": as duas ao mesmo tempo, a apertar, e pára no "nenhuma".
for (let o = 0; tug + o < stop; o += 0.5) {
  marimba(tug + o, 74 - (o * 2) % 3, 0.18, L)
  marimba(tug + o + 0.25, 67 + (o * 2) % 3, 0.18, R)
  snap(tug + o + 0.25, 0.12 + o * 0.03)
}
level(1.3)
// As contas de cabeça: baixo e poucas notas.
const heads = Math.ceil(beatOf(T.SHRINK))
const swap = Math.floor(beatOf(T.SWAP))
for (let n = heads; n < swap; n++) {
  if ((n - heads) % 2 === 0) bass(n, (n - heads) % 8 < 4 ? 35 : 43, 0.8, 0.36)
  brush(n + 0.5, 0.14)
  if ((n - heads) % 4 === 3) snap(n, 0.22)
}
T.HOPS.forEach((f, i) => [0, 0.25].forEach((o, k) => marimba(near(f) + o, (i ? 66 : 69) + k * 5, 0.2, i ? L : R)))
level(0.76)
// A app: a batida entra inteira e as duas frases encaixam uma na outra.
const last = Math.floor(beatOf(T.END))
const close = near(T.CLOSE)
for (let n = swap; n < last; n++) {
  const bar = [38, 35, 43, 45][Math.floor((n - swap) / 4) % 4]
  if (Math.abs(n - close) > 0.6) {
    kick(n, n % 2 ? 0.34 : 0.7)
    if ((n - swap) % 2 === 0) bass(n, bar, 0.9, 0.42)
  }
  if ((n - swap) % 2) snap(n, 0.34)
  brush(n + 0.5, 0.16)
  brush(n + 0.75, 0.08, 0.6)
  const notes = { 38: [62, 66, 69], 35: [59, 62, 66], 43: [62, 67, 71], 45: [61, 64, 69] }[bar]
  marimba(n, notes[(n - swap) % 3], 0.17, L)
  marimba(n + 0.5, notes[(n - swap + 1) % 3] + 12, 0.14, R)
}
// O mesmo saldo dos dois lados: o mesmo acorde nos dois lados.
for (const pan of [L, R]) [62, 66, 69, 74].forEach((m, i) => marimba(close + i * 0.03, m, 0.17, pan))
bass(close, 38, 2, 0.5)
// Remate.
const end = near(T.END + 12)
kick(end, 0.8)
bass(end, 43, 1.4, 0.42)
;[67, 71, 74].forEach((m, i) => marimba(end + i * 0.25, m, 0.2, (i - 1) * 0.5))
const final = near(T.TAGLINE)
kick(final, 0.85)
bass(final, 38, 3.5, 0.5)
;[50, 62, 66, 69, 74, 78].forEach((m, i) => marimba(final + i * 0.045, m, 0.2, (i - 2.5) * 0.32))

write('duas', [[T.TAP, 0.6], [T.CLOSE, 0.55]])
