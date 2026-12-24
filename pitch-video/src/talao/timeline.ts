// Tempos e textos do vídeo "Talão". Sem imports, para o talao-audio.mjs (node) ler os mesmos tempos.
export const FPS = 60
export const BEAT = 36 // 100 BPM
export const b = (beats: number) => Math.round(beats * BEAT)
export const DURATION = b(50)

// Narração: [início na gravação, fim na gravação, início no vídeo], em segundos. A gravação é uma só
// (public/voz/talao/narracao.wav) e cada linha é uma frase. É a voz que manda na animação.
export const VOICE: [number, number, number][] = [
  [0.3, 3.7, 0], // Pagaste o jantar a quatro? Agora és o banco!
  [4.1, 5.4, 3.61], // Quinze euros a cada um.
  [5.6, 6.75, 5.08], // E toca a cobrar!
  [7.5, 9.85, 7.58], // A Rita abre a app, vê a conta...
  [10, 10.7, 10.46], // E aceita!
  [11, 13.45, 12.36], // E o Miguel? Até ele devolveu!
  [13.72, 15.25, 15.36], // Pagou! Estão quites!
  [15.86, 20.5, 18.36], // E as contas do mês? Renda, ginásio, cafés...
  [21.1, 23, 23.7], // Tudo somado, ainda sobrou!
  [23.6, 26.43, 26.86], // Stingy. Contas certas entre amigos.
]
// Fotograma do vídeo em que se ouve o segundo `t` da gravação.
export const say = (t: number) => {
  const line = VOICE.find(([from, to]) => t >= from && t <= to)
  if (!line) throw new Error(`segundo ${t} fora das frases`)
  return Math.round((line[2] + t - line[0]) * FPS)
}

// Impressão: o cabeçalho sai linha a linha, depois uma parte por palavra ("quinze", "euros", "cada", "um").
export const HEADER_LINES = 9
export const HEADER_START = 0.3 // já está meio de fora no primeiro fotograma
export const PRINT_HEADER = { from: 0, to: b(3.6) }
export const PRINT_COUPONS = [say(4.19), say(4.5), say(4.79), say(5)]
export const PRINT_COUPON_LEN = 13
export const CUT = b(8)

// Rasgões: "toca", "cobrar" e mais dois no mesmo passo. O da Rita (o último) solta o cabeçalho.
export const TEARS = { miguel: say(5.92), joao: say(6.33), tu: b(10.33), header: b(11) }
export const TEAR_LEN = 20

export const TO_RITA = { from: b(12), to: b(13.4) }
export const DOCK = { from: say(9), to: say(9.68) } // "vê a conta"
export const TAP = say(10.34) // "aceita"
export const TO_MIGUEL = { from: b(20.6), to: b(22) }
export const PAYS = say(12.64) - 6 // cartão "Este dinheiro paga", em "devolveu"
export const STAMPS = [say(13.96), say(14.89)] // "pagou", "quites"
export const LIST = STAMPS[1] + 24
export const TO_MONTH = { from: b(31), to: b(32.4) }
// "Renda", "ginásio", "cafés"; o resto cai de seguida.
export const DROPS = [say(18.05), say(18.88), say(19.88), ...Array.from({ length: 6 }, (_, i) => say(20.3) + i * 9)]
export const BALANCE = say(21.4) // "somado"
export const TO_END = { from: b(43.4), to: b(44.8) }
export const UNROLL = { from: b(44.4), to: b(45.9) } // "Stingy"
export const UNROLL_REST = { from: say(24.92) - 10, to: say(24.92) + 28 } // "contas certas" (só em 9:16)

// Cada linha do título tem a sua entrada; saem juntas.
export const TITLES: { out: number; big?: boolean; above?: boolean; lines: { at: number; text: string }[] }[] = [
  { out: b(5.3), big: true, lines: [{ at: -30, text: 'Jantar para' }, { at: -30, text: 'quatro.' }, { at: say(2.17), text: 'Pagaste tu.' }] },
  { out: TEARS.header, above: true, lines: [{ at: say(4.15), text: '15,00 € a cada um' }] },
  { out: TO_MIGUEL.from - 3, lines: [{ at: say(7.65), text: 'A Rita confirma' }, { at: say(7.89), text: 'no telemóvel dela' }] },
  { out: TO_MONTH.from - 4, lines: [{ at: say(12.25), text: 'O Miguel devolveu.' }, { at: say(14.44), text: 'Estão quites.' }] },
  { out: TO_END.from - 4, lines: [{ at: say(16.7), text: 'E o mês inteiro,' }, { at: say(21.3), text: 'somado.' }] },
]

// Despesas e ordenado de dezembro no seed-demo.sql (é daqui que sai o Balanço).
export const MONTH: [string, string][] = [
  ['Renda do quarto', '350,00 €'],
  ['Ginásio', '29,99 €'],
  ['Café e pastel', '6,50 €'],
  ['Passe Navegante', '40,00 €'],
  ['Continente', '47,35 €'],
  ['Spotify', '12,99 €'],
  ['Lidl', '38,60 €'],
  ['Reforço ETF', '200,00 €'],
  ['Ordenado', '+1150,00 €'],
]
export const BILL: [string, string][] = [
  ['Combinado 24 peças', '32,00'],
  ['Gyozas', '8,50'],
  ['Temaki x2', '11,00'],
  ['Chá verde x4', '8,50'],
]
