// Tempos do vídeo "Duas versões". Sem imports, para o duas-audio.mjs e o voz.mjs (node) lerem os mesmos tempos.
export const FPS = 60
export const BEAT = 36 // 100 BPM
export const b = (beats: number) => Math.round(beats * BEAT)
export const DURATION = b(50)

// Narração: [início na gravação, fim na gravação, início no vídeo], em segundos (public/voz/duas/narracao.wav).
// É a voz que manda na animação.
export const VOICE: [number, number, number][] = [
  [0, 1.95, 0.3], // A mesma conta, duas versões.
  [2.05, 5.15, 2.6], // A Sofia jura que são quarenta e cinco euros.
  [5.3, 7.25, 6], // A Rita jura que são quinze!
  [7.35, 8.8, 8.4], // Quem tem razão?
  [9.15, 10.22, 10.3], // Nenhuma das duas!
  [10.24, 12.95, 11.9], // A Sofia esqueceu-se do que a Rita já devolveu.
  [13.1, 14.95, 15], // E a Rita esqueceu-se do sushi!
  [15.1, 18, 17.25], // Na Stingy, as duas veem a mesma conta.
  [18.5, 21.6, 21], // A Rita confirma... e são trinta euros.
  [21.7, 23.2, 24.5], // Nem mais, nem menos!
  [23.3, 25.62, 26.7], // Stingy. Contas certas entre amigos.
]
// Fotograma do vídeo em que se ouve o segundo `t` da gravação.
export const say = (t: number) => {
  const line = VOICE.find(([from, to]) => t >= from && t <= to)
  if (!line) throw new Error(`segundo ${t} fora das frases`)
  return Math.round((line[2] + t - line[0]) * FPS)
}

export const SPLIT = say(1.02) // "duas versões": o ecrã parte-se em dois
export const SOFIA = say(2.4)
export const HERS = say(3.95) // "quarenta e cinco"
export const RITA = say(5.46)
export const THEIRS = say(6.75) // "quinze"
export const TUG = say(7.46) // "quem tem razão?": a linha é puxada de um lado para o outro
export const STRIKES = [say(9.29), say(9.8)] // "nenhuma", "duas"
export const SHRINK = say(10.24) - 22 // os números dão lugar às contas
export const HOLES = [say(10.96), say(13.67)] // "esqueceu-se"
export const HOPS = [say(12.42), say(14.42)] // "devolveu", "sushi": a peça que falta à outra
export const SWAP = say(16.54) // "as duas": cada uma recebe a peça da outra
export const SWAP_LEN = 34
export const OPEN = say(17.22) // "mesma conta": as metades abrem e aparece a app
export const TO_RITA = { from: say(18.5) - 6, to: say(18.95) - 4 }
export const TAP = say(19.02) // "confirma"
export const CLOSE = say(20.77) // "trinta": as metades fecham com o mesmo saldo dos dois lados
export const NUDGES = [say(21.8), say(22.28)] // "nem mais", "nem menos"
export const END = say(23.38) - 14 // "Stingy"
export const TAGLINE = say(24.29) // "contas certas"

// O que cada uma tem na cabeça. `gone`: a peça de que se esqueceu.
export const ITEMS: [string, string][] = [
  ['Jantar', '30,00 €'],
  ['Sushi', '+15,00 €'],
  ['Devolvido', '−15,00 €'],
]
export const FORGOT = { sofia: 2, rita: 1 }
