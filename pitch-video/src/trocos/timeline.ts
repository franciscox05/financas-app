// Tempos do episódio 2 de "Tens um amigo assim": o que nunca tem trocos. Sem imports (ver src/duas/timeline.ts).
export const FPS = 60
export const BEAT = 36 // 100 BPM
export const b = (beats: number) => Math.round(beats * BEAT)
export const DURATION = b(30)

// Narração: [início na gravação, fim na gravação, início no vídeo], em segundos (public/voz/trocos/narracao.wav).
export const VOICE: [number, number, number][] = [
  [0, 1.55, 0.3], // Tens um amigo que nunca tem trocos?
  [1.85, 4.1, 2.2], // Paga tu este café. O próximo pago eu!
  [4.3, 6.85, 4.9], // Mas o próximo... também pagas tu.
  [7.02, 9.7, 8.2], // Na Stingy, cada café fica apontado.
  [10, 12.25, 11.4], // Cinco cafés? Ele deve-te cinco euros!
  [12.6, 14.9, 14.6], // Stingy. Contas certas entre amigos.
]
export const say = (t: number) => {
  const line = VOICE.find(([from, to]) => t >= from && t <= to)
  if (!line) throw new Error(`segundo ${t} fora das frases`)
  return Math.round((line[2] + t - line[0]) * FPS)
}

export const ASK = say(1.95) // "paga tu"
export const PROMISE = say(3.04) // "o próximo pago eu"
export const AGAIN = say(4.74) // "mas o próximo..."
// Uma chávena por café pago: a primeira em "café", as outras a partir de "pagas tu".
export const CUPS = [say(2.5), say(6.02), say(6.02) + 18, say(6.02) + 36, say(6.02) + 54]
export const APP = say(7.5) // "na Stingy"
export const ROWS = [0, 1, 2, 3, 4].map((i) => say(8.4) + i * 11) // "cada café fica apontado"
export const TO_BALANCE = say(10.14) - 8 // "cinco cafés?"
export const COUNT = { from: say(10.34) + 4, to: say(11.65) } // o saldo sobe de 1 a 5 e chega em "cinco euros"
export const END = say(12.82) - 16 // "Stingy"
export const TAGLINE = say(13.6) // "contas certas"
