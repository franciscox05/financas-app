// Tempos do pitch "Segue a moeda". Sem imports, para o moeda-audio.mjs e o voz.mjs (node) lerem os mesmos tempos.
export const FPS = 60
export const BEAT = 36 // 100 BPM
export const b = (beats: number) => Math.round(beats * BEAT)
const s = (seconds: number) => Math.round(seconds * FPS)
export const DURATION = b(68)

// Narração: [início na gravação, fim na gravação, início no vídeo], em segundos (public/voz/moeda/narracao.wav).
export const VOICE: [number, number, number][] = [
  [0.25, 1.02, 0.35], // Forreta?
  [1.42, 2.7, 1.45], // Com orgulho!
  [2.73, 3.9, 3.45], // Segue esta moeda.
  [4.32, 4.86, 5.45], // Um café?
  [5.32, 6.5, 7.2], // Registas num instante.
  [6.97, 7.88, 10], // Um jantar a quatro?
  [8.26, 9.92, 11.6], // Cada um fica com a sua parte.
  [10, 11.08, 15.1], // Pões um limite...
  [11.4, 12.72, 16.85], // e a barra vai enchendo.
  [13.15, 15.4, 19.95], // No fim do mês, sabes para onde foi tudo.
  [15.7, 17.14, 23.95], // E vês tudo o que tens.
  [17.8, 18.64, 26.5], // Alguém a espreitar?
  [18.83, 19.4, 28], // Escondes!
  [19.8, 20.56, 30.3], // De dia, claro.
  [20.97, 22.1, 32.2], // À noite, escuro.
  [22.68, 23.42, 35.2], // Stingy.
  [23.75, 25.49, 36.6], // As tuas contas, ao cêntimo.
]
// Fotograma do vídeo em que se ouve o segundo `t` da gravação.
export const say = (t: number) => {
  const line = VOICE.find(([from, to]) => t >= from && t <= to)
  if (!line) throw new Error(`segundo ${t} fora das frases`)
  return Math.round((line[2] + t - line[0]) * FPS)
}

// A câmara só anda quando a moeda muda de sítio, e chega com ela: [saída, chegada]. Rever com npm run check:moeda.
export const MOVES = { registo: [s(4.4), s(5.4)], jantar: [s(8.95), s(9.75)], limite: [s(14.9), s(15.85)], mes: [s(19.3), s(20.3)], tudo: [s(23.3), s(24.3)], tema: [s(28.9), s(29.7)], fim: [s(34.25), s(35.25)] } as const

// 1. A moeda foge ao guaxinim.
export const SLIP = say(2.86) // "segue"
// 2. Salta de campo em campo: valor, nota, categoria, conta, dia e, em "instante", Registar.
export const HITS = [s(5.4), s(5.95), s(6.42), s(6.84), s(7.26), say(5.96)]
export const PRESS = HITS[5]
export const REBOUND = PRESS + 32 // segundo salto no botão, para ganhar balanço
// 3. Parte-se em quatro: "quatro", e cada parte cai na sua palavra.
export const SPLIT = say(7.62)
export const SHARES = [say(8.3), say(8.64), say(8.98), say(9.24)]
export const LEAVE = s(14.25)
// 4. O limite.
export const LIMIT = say(10.56)
export const FILL = [say(11.62), say(12.62)] // "barra vai enchendo"
// 5. O mês: uma moeda por categoria.
export const POUR = s(18.75)
export const CATS = Array.from({ length: 6 }, (_, i) => s(20.3) + i * 14)
export const CAT_ROLL = 34
// 6. O que tens, e escondê-lo.
export const LIFT = s(23.1)
export const TOTAL = say(16.5) // "tudo"
export const PEEK = say(17.84)
export const HIDE = [say(18.86) - 6, say(18.86) + 36]
// 7. Claro e escuro: a moeda é o botão.
export const DOCK = s(30.02)
export const DAY = say(20.24)
export const NIGHT = say(21.12) // "noite": em "escuro" o ecrã já tem de estar escuro
export const DARK = say(21.68)
// 8. Volta às mãos dele.
export const DROP = s(33.78)
export const HOME = say(22.74) + 4
export const TAGLINE = say(23.8)
export const LAST_WORD = say(24.96)
