// Tempos do episódio 1 da série "Tens um amigo assim": o "depois dou-te". Sem imports (ver src/duas/timeline.ts).
export const FPS = 60
export const BEAT = 36 // 100 BPM
export const b = (beats: number) => Math.round(beats * BEAT)
export const DURATION = b(32)

// Narração: [início na gravação, fim na gravação, início no vídeo], em segundos (public/voz/depois/narracao.wav).
export const VOICE: [number, number, number][] = [
  [0, 2.5, 0.3], // Tens um amigo que diz sempre: depois dou-te?
  [2.78, 4.4, 3], // Depois do jantar.
  [4.42, 5.86, 4.9], // Depois do fim de semana.
  [5.87, 7.25, 6.6], // Depois das férias...
  [7.3, 9.55, 8.7], // Na Stingy, vês quanto falta.
  [9.7, 11.6, 11.3], // E lembrá-lo é só um toque!
  [12.02, 14.6, 15.9], // Stingy. Contas certas entre amigos.
]
export const say = (t: number) => {
  const line = VOICE.find(([from, to]) => t >= from && t <= to)
  if (!line) throw new Error(`segundo ${t} fora das frases`)
  return Math.round((line[2] + t - line[0]) * FPS)
}

// A conversa: uma mensagem por cada "depois", com os dias a passar.
export const LATERS = [say(1.34), say(3.04), say(4.44), say(5.9)]
export const TYPING = say(7.1) // "...": fica a escrever e desiste
export const APP = say(7.62) // "na Stingy"
export const AMOUNT = say(8.86) // "quanto falta"
export const TO_BUTTON = { from: say(9.8), to: say(10.6) }
export const TAP = say(11.06) // "toque"
export const BACK = TAP + 16 // o telemóvel sai e a mensagem cai na conversa
export const REPLY = BACK + 16
export const PAID = REPLY + 96
export const END = say(12.1) - 16 // "Stingy"
export const TAGLINE = say(12.94) // "contas certas"
