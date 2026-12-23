// Tempos e textos do vídeo "Talão". Sem imports, para o talao-audio.mjs (node) ler os mesmos tempos.
export const FPS = 60
export const BEAT = 36 // 100 BPM
export const b = (beats: number) => Math.round(beats * BEAT)
export const DURATION = b(50)

// Impressão: o cabeçalho sai linha a linha, depois uma parte por meia batida.
export const HEADER_LINES = 9
export const HEADER_START = 0.3 // já está meio de fora no primeiro fotograma
export const PRINT_HEADER = { from: 0, to: b(3.6) }
export const PRINT_COUPONS = [b(5), b(5.5), b(6), b(6.5)]
export const PRINT_COUPON_LEN = 13
export const CUT = b(7.25)

// Rasgões, um por batida. O da Rita (o último) solta o cabeçalho.
export const TEARS = { miguel: b(8), joao: b(9), tu: b(10), header: b(11) }
export const TEAR_LEN = 20

export const TO_RITA = { from: b(12), to: b(13.4) }
export const DOCK = { from: b(14.75), to: b(16.25) }
export const TAP = b(20)
export const TO_MIGUEL = { from: b(23.25), to: b(24.65) }
export const PAYS = b(25.75) // cartão "Este dinheiro paga"
export const STAMPS = [b(28), b(29)]
export const LIST = b(30)
export const TO_MONTH = { from: b(33.6), to: b(35) }
export const DROPS = Array.from({ length: 9 }, (_, i) => b(34.5 + i * 0.5))
export const BALANCE = b(40)
export const TO_END = { from: b(43.4), to: b(44.8) }
export const UNROLL = { from: b(44.4), to: b(46) }

// Cada linha do título tem a sua entrada; saem juntas.
export const TITLES: { out: number; big?: boolean; lines: { at: number; text: string }[] }[] = [
  { out: b(4.6), big: true, lines: [{ at: -30, text: 'Jantar para' }, { at: -30, text: 'quatro.' }, { at: b(1.8), text: 'Pagaste tu.' }] },
  { out: b(11), lines: [{ at: b(5), text: '15,00 € a cada um' }] },
  { out: b(23.2), lines: [{ at: b(13), text: 'A Rita confirma' }, { at: b(13.3), text: 'no telemóvel dela' }] },
  { out: b(33.5), lines: [{ at: b(24.4), text: 'O Miguel devolveu.' }, { at: b(29), text: 'Estão quites.' }] },
  { out: b(43.3), lines: [{ at: b(34.7), text: 'E o mês inteiro,' }, { at: BALANCE, text: 'somado.' }] },
]

// Despesas e ordenado de dezembro no seed-demo.sql (é daqui que sai o Balanço).
export const MONTH: [string, string][] = [
  ['Renda do quarto', '350,00 €'],
  ['Passe Navegante', '40,00 €'],
  ['Continente', '47,35 €'],
  ['Spotify', '12,99 €'],
  ['Ginásio', '29,99 €'],
  ['Lidl', '38,60 €'],
  ['Café e pastel', '6,50 €'],
  ['Reforço ETF', '200,00 €'],
  ['Ordenado', '+1150,00 €'],
]
export const BILL: [string, string][] = [
  ['Combinado 24 peças', '32,00'],
  ['Gyozas', '8,50'],
  ['Temaki x2', '11,00'],
  ['Chá verde x4', '8,50'],
]
