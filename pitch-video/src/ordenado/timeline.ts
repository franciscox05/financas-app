// Tempos e textos do vídeo "Para onde foi o ordenado?". Sem imports, para o ordenado-audio.mjs (node) ler os mesmos tempos.
export const FPS = 60
export const BEAT = 36 // 100 BPM
export const b = (beats: number) => Math.round(beats * BEAT)
const s = (seconds: number) => Math.round(seconds * FPS)
export const DURATION = b(49)

// Narração: [início na gravação, fim na gravação, início no vídeo], em segundos (public/voz/ordenado/narracao.wav).
// Entre as frases há espaço para se ouvir o papel: a impressora, o carimbo, o rolo e os talões.
export const VOICE: [number, number, number][] = [
  [0, 0.95, 0.35], // O ordenado entrou.
  [1.3, 2.5, 1.95], // E já foi?
  [3, 5.6, 3.75], // Renda, ginásio, supermercado...
  [5.9, 8.3, 7.7], // Na Stingy, registas num instante.
  [8.4, 10.2, 11], // O que se repete, lanças com um toque.
  [10.5, 13.1, 14.2], // Pões um limite, e vês quanto já gastaste.
  [13.35, 14.4, 17.7], // Aquele café de maio?
  [14.5, 16.05, 19.7], // Encontras logo.
  [16.12, 18.1, 22.1], // No fim do mês, está tudo arrumado.
  [18.5, 20.75, 25.9], // Stingy. Sabes para onde vai o dinheiro.
]
// Fotograma do vídeo em que se ouve o segundo `t` da gravação.
export const say = (t: number) => {
  const line = VOICE.find(([from, to]) => t >= from && t <= to)
  if (!line) throw new Error(`segundo ${t} fora das frases`)
  return Math.round((line[2] + t - line[0]) * FPS)
}

// 1. Impressora: o ordenado, uma linha por palavra ("renda", "ginásio", "supermercado") e o resto de seguida.
export const PRINT_HEADER = { from: 0, to: say(0.8) }
export const PRINT_LINES = [say(3.14), say(3.84), say(4.62)]
export const PRINT_LINE_LEN = 13
export const RUN = { from: s(5.95), to: s(7) }
export const CUT = s(7.04)
export const TEAR = s(7.12)
export const TEAR_LEN = 20

// 2. O café entra no Registo.
export const TO_PHONE = { from: s(7.42), to: s(8.3) }
export const DOCK = { from: say(6.62), to: say(7.2) } // "registas"
export const TAP = say(7.62) // "instante"

// 3. A renda, todos os meses.
export const TO_REPEAT = { from: s(10.25), to: s(11.05) }
export const RENTS = [say(8.5), say(8.72), say(8.96)] // "o que se repete"
export const DUE = say(9.12) // "lanças"
export const LAUNCH = say(9.86) // "toque"
export const STAMP = LAUNCH + 17

// 4. O limite.
export const TO_LIMIT = { from: s(13.35), to: s(14.15) }
export const LIMIT_SET = say(10.95) // "limite"
export const SPENT = { from: say(11.6), to: say(12.3) } // "vês quanto já gastaste"

// 5. O café de maio.
export const TO_SEARCH = { from: s(16.85), to: s(17.65) }
export const TYPE = [say(13.62), say(13.98)] // "café", "maio"
export const RUSTLE = { from: s(18.62), step: 5, len: 24 }
export const FOUND = say(14.62) // "encontras"
export const RESULT = say(15.24) // "logo"

// 6. O mês arrumado.
export const TO_MONTH = { from: s(21), to: s(21.8) }
export const DROPS = Array.from({ length: 9 }, (_, i) => s(21.75) + i * 10)
export const BALANCE = say(17.56) // "arrumado"

// 7. Fecho.
export const TO_END = { from: s(24.75), to: s(25.55) }
export const UNROLL = { from: s(25.35), to: s(26.25) } // "Stingy"
export const UNROLL_REST = { from: say(19.42) - 10, to: say(19.42) + 28 } // "sabes para onde" (só em 9:16)

export const LAST_WORD = say(20.3) // "dinheiro"

export const TITLES: { out: number; big?: boolean; lines: { at: number; text: string }[] }[] = [
  { out: RUN.from - 14, big: true, lines: [{ at: -30, text: 'Para onde foi' }, { at: -30, text: 'o ordenado?' }] },
  { out: TO_REPEAT.from - 4, lines: [{ at: say(6.6), text: 'Registas' }, { at: say(7.16), text: 'num instante' }] },
  { out: TO_LIMIT.from - 4, lines: [{ at: say(8.48), text: 'O que se repete,' }, { at: say(9.5), text: 'um toque' }] },
  { out: TO_SEARCH.from - 4, lines: [{ at: say(10.6), text: 'Pões um limite,' }, { at: say(11.58), text: 'vês quanto' }, { at: say(11.96), text: 'já gastaste' }] },
  { out: TO_MONTH.from - 4, lines: [{ at: say(13.44), text: 'Um café de maio?' }, { at: say(14.62), text: 'Encontras logo' }] },
  { out: TO_END.from - 4, lines: [{ at: say(16.24), text: 'Fim do mês,' }, { at: say(17.2), text: 'tudo arrumado' }] },
]
