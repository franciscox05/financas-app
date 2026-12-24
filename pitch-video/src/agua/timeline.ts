// Tempos do episódio 3 de "Tens um amigo assim": o que só bebe água. Sem imports (ver src/duas/timeline.ts).
export const FPS = 60
export const BEAT = 36 // 100 BPM
export const b = (beats: number) => Math.round(beats * BEAT)
export const DURATION = b(30)

// Narração: [início na gravação, fim na gravação, início no vídeo], em segundos (public/voz/agua/narracao.wav).
export const VOICE: [number, number, number][] = [
  [0, 1.6, 0.3], // Tens um amigo que só bebe água?
  [1.85, 4.62, 2.3], // Os outros pedem sushi, vinho e sobremesa.
  [4.7, 8.05, 5.6], // E no fim... a conta divide-se por igual!
  [8.3, 11.9, 9.6], // Na Stingy, divides em partes. E ele só paga a água!
  [12.5, 15, 14.6], // Stingy. Contas certas entre amigos.
]
export const say = (t: number) => {
  const line = VOICE.find(([from, to]) => t >= from && t <= to)
  if (!line) throw new Error(`segundo ${t} fora das frases`)
  return Math.round((line[2] + t - line[0]) * FPS)
}

// A conta de 72 €: o que cada um pediu. O Miguel é o amigo da água e já lá está quando o vídeo começa.
export const GUESTS = [
  { name: 'Tu', dish: 'sushi', amount: 24, at: say(2.62) },
  { name: 'Rita', dish: 'vinho', amount: 26, at: say(3.38) },
  { name: 'João', dish: 'sobremesa', amount: 20, at: say(3.98) },
  { name: 'Miguel', dish: 'agua', amount: 2, at: -60 },
] as const
export const SHARE = 18 // 72 € a dividir por quatro
export const OTHERS = say(1.95) // "os outros"
export const BILL = say(6.5) // "a conta"
export const EQUAL = say(7.62) // "igual"
export const APP = say(8.6) // "na Stingy"
export const PARTS = say(10.06) // "em partes"
export const BACK = say(10.72) // "e ele"
export const WATER = say(11.45) // "água"
export const END = say(12.62) - 16 // "Stingy"
export const TAGLINE = say(13.55) // "contas certas"
