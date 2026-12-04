// Toda a temporização do vídeo num só sítio (30 fps). A faixa de fundo corre a 120 BPM
// (1 batida = 15 frames), por isso os cortes caem em múltiplos de 0,5 s.
import marks from './marks.json'

export const FPS = 30
export const s = (seconds: number) => Math.round(seconds * FPS)

export const SCENES = {
  hook: { from: 0, to: s(4) },
  split: { from: s(4), to: s(10) },
  confirm: { from: s(10), to: s(17) },
  repay: { from: s(17), to: s(23) },
  parts: { from: s(23), to: s(29) },
  money: { from: s(29), to: s(43) },
  cta: { from: s(43), to: s(48) },
}
export const DURATION = SCENES.cta.to
export const MUSIC_DROP = SCENES.split.from
export const BEAT_FRAMES = 15

// Textos. `side`: lado do telemóvel em 16:9 (1 = direita); o texto vai para o outro.
export const CAPTIONS = [
  { from: SCENES.split.from, to: SCENES.split.to, side: 1, title: 'Pagaste o sushi?', sub: 'Um toque e cada um fica com a sua parte' },
  { from: SCENES.confirm.from, to: SCENES.confirm.to, side: -1, title: 'A Rita confirma', sub: 'Os dois veem a mesma conta' },
  { from: SCENES.repay.from, to: SCENES.repay.to, side: 1, title: 'Devolveram-te dinheiro?', sub: 'A Stingy mostra o que ficou pago' },
  { from: SCENES.parts.from, to: SCENES.parts.to, side: -1, title: 'Uma compra, várias partes', sub: 'A parte dos outros não é gasto teu' },
  { from: s(29), to: s(31.5), side: 1, title: 'Quem te deve', sub: 'Saldos de todos os amigos' },
  { from: s(31.5), to: s(34), side: 1, title: 'Como vai o mês', sub: 'Ganhos, gastos e o que sobra' },
  { from: s(34), to: s(36.5), side: 1, title: 'Tudo o que tens', sub: 'Banco, poupança e investimentos' },
  { from: s(36.5), to: s(39), side: 1, title: 'E só tu vês', sub: 'Um toque esconde todos os valores' },
  { from: s(39), to: s(43), side: 1, title: 'Claro ou escuro', sub: 'Um interruptor muda a app inteira' },
]

// Ecrãs do telemóvel. `how`: como entra (fade, push lateral à iOS, folha a subir).
// "rita-*" são capturas da conta da Rita: o telemóvel passa a ser o dela.
export const SCREENS: { from: number; src: string; how: 'fade' | 'push' | 'sheet' }[] = [
  { from: 0, src: 'dividir', how: 'fade' },
  { from: s(7), src: 'dividir-igual', how: 'fade' },
  { from: s(10.55), src: 'rita-amigos', how: 'fade' }, // troca a meio da volta do telemóvel
  { from: s(12.55), src: 'rita-sofia', how: 'push' },
  { from: s(14.5), src: 'rita-sofia-aceite', how: 'fade' },
  { from: s(17), src: 'miguel', how: 'push' },
  { from: s(18.5), src: 'devolveu', how: 'sheet' },
  { from: s(23), src: 'partes', how: 'push' },
  { from: s(29), src: 'amigos', how: 'push' },
  { from: s(31.5), src: 'balanco', how: 'push' },
  { from: s(34), src: 'patrimonio', how: 'push' },
  { from: s(37.3), src: 'patrimonio-privado', how: 'fade' },
  { from: s(39), src: 'tema-escuro', how: 'push' },
  { from: s(40.4), src: 'tema-claro', how: 'fade' },
  { from: s(41.9), src: 'tema-escuro', how: 'fade' },
]

type Box = { x: number; y: number; width: number; height: number }
const center = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 })
const union = (...boxes: Box[]): Box => {
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  return {
    x,
    y,
    width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
    height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
  }
}

// Toques, em px CSS da captura (posições medidas pela captura, ver marks.json).
export const TAPS: { at: number; x: number; y: number }[] = [
  { at: s(7), ...center(marks.dividir.equal) },
  { at: s(12.5), x: 195, y: -4 }, // notificação (por cima da área da captura)
  { at: s(14.4), ...center(marks['rita-sofia'].accept) },
  { at: s(18.4), ...center(marks.miguel.repaid) },
  { at: s(31.35), x: 117, y: 823 }, // separador Balanço
  { at: s(33.85), x: 195, y: 823 }, // separador Património
  { at: s(37.2), ...center(marks.patrimonio.eye) },
  { at: s(40.3), ...center(marks['tema-escuro'].toggle) },
  { at: s(41.8), ...center(marks['tema-escuro'].toggle) },
]

// Contornos que mostram para onde olhar.
const friendRows: Box = { x: 45, y: 581, width: 267, height: 148 }
export const HIGHLIGHTS: { from: number; to: number; box: Box }[] = [
  { from: s(7.2), to: s(9.6), box: friendRows },
  { from: s(15.2), to: s(16.7), box: { x: 30, y: 345, width: 330, height: 48 } }, // sushi já aceite
  { from: s(19.6), to: s(22.7), box: union(marks.devolveu.covers, { x: 32, y: 255, width: 326, height: 55 }) },
  { from: s(24), to: s(25.6), box: { x: 33, y: 288, width: 324, height: 122 } },
  { from: s(26), to: s(27.4), box: { x: 33, y: 418, width: 324, height: 164 } },
  { from: s(27.6), to: s(28.8), box: marks.partes.ok },
]

// Câmara sobre o telemóvel: zoom e ponto da captura que fica ao centro da atenção.
export const CAMERA: { at: number; zoom: number; x: number; y: number }[] = [
  { at: s(4), zoom: 1, x: 195, y: 422 },
  { at: s(5.4), zoom: 1, x: 195, y: 422 },
  { at: s(6.3), zoom: 1.42, x: 195, y: 660 }, // lista de amigos e "Dividir por igual"
  { at: s(9.5), zoom: 1.5, x: 195, y: 650 },
  { at: s(10), zoom: 1, x: 195, y: 422 },
  { at: s(11.2), zoom: 1, x: 195, y: 422 },
  { at: s(11.7), zoom: 1.4, x: 195, y: 90 }, // notificação
  { at: s(12.5), zoom: 1.4, x: 195, y: 90 },
  { at: s(13.3), zoom: 1.45, x: 195, y: 400 }, // "Está certo?"
  { at: s(14.7), zoom: 1.45, x: 195, y: 400 },
  { at: s(15.2), zoom: 1.35, x: 195, y: 340 }, // totais atualizados e sushi aceite
  { at: s(16.6), zoom: 1.35, x: 195, y: 340 },
  { at: s(17.2), zoom: 1, x: 195, y: 422 },
  { at: s(18.9), zoom: 1, x: 195, y: 422 },
  { at: s(19.8), zoom: 1.5, x: 195, y: 250 }, // "Este dinheiro paga"
  { at: s(22.5), zoom: 1.55, x: 195, y: 255 },
  { at: s(23.1), zoom: 1, x: 195, y: 422 },
  { at: s(23.5), zoom: 1, x: 195, y: 422 },
  { at: s(24.2), zoom: 1.45, x: 195, y: 360 },
  { at: s(25.6), zoom: 1.45, x: 195, y: 360 },
  { at: s(26.2), zoom: 1.45, x: 195, y: 490 },
  { at: s(27.4), zoom: 1.45, x: 195, y: 490 },
  { at: s(27.9), zoom: 1.5, x: 230, y: 590 },
  { at: s(28.6), zoom: 1.5, x: 230, y: 590 },
  { at: s(29.2), zoom: 1, x: 195, y: 422 },
  { at: s(29.6), zoom: 1, x: 195, y: 422 },
  { at: s(30.2), zoom: 1.3, x: 195, y: 320 }, // quem deve a quem
  { at: s(30.8), zoom: 1.3, x: 195, y: 320 },
  { at: s(31.25), zoom: 1, x: 195, y: 422 }, // abre para se ver o separador a ser tocado
  { at: s(32.05), zoom: 1, x: 195, y: 422 },
  { at: s(32.65), zoom: 1.35, x: 195, y: 330 }, // saldo do mês
  { at: s(33.25), zoom: 1.35, x: 195, y: 330 },
  { at: s(33.75), zoom: 1, x: 195, y: 422 },
  { at: s(34.55), zoom: 1, x: 195, y: 422 },
  { at: s(35.15), zoom: 1.3, x: 195, y: 300 }, // total e contas
  { at: s(36.2), zoom: 1.3, x: 195, y: 300 },
  { at: s(36.8), zoom: 1, x: 195, y: 422 },
  { at: s(37.5), zoom: 1, x: 195, y: 422 },
  { at: s(38.1), zoom: 1.3, x: 195, y: 300 }, // valores escondidos
  { at: s(38.7), zoom: 1.3, x: 195, y: 300 },
  { at: s(39.2), zoom: 1, x: 195, y: 422 },
  { at: s(39.5), zoom: 1, x: 195, y: 422 },
  { at: s(40), zoom: 1.2, x: 215, y: 390 }, // interruptor
  { at: s(40.45), zoom: 1.2, x: 215, y: 390 },
  { at: s(41), zoom: 1, x: 195, y: 422 }, // a app inteira em claro
  { at: s(43), zoom: 1, x: 195, y: 422 },
]

// Ângulo do telemóvel (graus). Fica quase de frente nos zooms, para o texto se ler.
export const ORBIT: { at: number; y: number; x: number }[] = [
  { at: s(4), y: -24, x: 8 },
  { at: s(5.4), y: -10, x: 4 },
  { at: s(6.3), y: -2, x: 1 },
  { at: s(9.5), y: -4, x: 1 },
  { at: s(11.7), y: 3, x: 1 },
  { at: s(16.6), y: 5, x: 1 },
  { at: s(17.4), y: -18, x: 6 },
  { at: s(19.8), y: -2, x: 1 },
  { at: s(22.5), y: -3, x: 1 },
  { at: s(23.3), y: 18, x: 6 },
  { at: s(24.2), y: 2, x: 1 },
  { at: s(28.6), y: 3, x: 1 },
  { at: s(29.5), y: -16, x: 6 },
  { at: s(30.2), y: -3, x: 1 },
  { at: s(31.3), y: -10, x: 4 },
  { at: s(32.65), y: -3, x: 1 },
  { at: s(34.2), y: -13, x: 5 },
  { at: s(35.15), y: -3, x: 1 },
  { at: s(36.9), y: -8, x: 3 },
  { at: s(38.1), y: -2, x: 1 },
  { at: s(39.3), y: -12, x: 5 },
  { at: s(40), y: -2, x: 1 },
  { at: s(43), y: -7, x: 2 },
]

// Volta de 360° na troca Sofia → Rita.
export const SPIN = { from: s(10), to: s(11.1) }

// Notificação no telemóvel da Rita — mesmo texto que o trigger ledger_entries_push envia.
export const NOTIFICATION = {
  from: s(11.25),
  to: s(12.6),
  title: 'Novo movimento',
  body: 'Sofia Martins registou um movimento contigo. Toca para confirmar.',
}

// Efeitos sonoros, cada um no frame da ação que acompanha (public/sfx).
export const SFX: { at: number; src: string; volume: number }[] = [
  { at: 2, src: 'pop', volume: 0.7 },
  { at: s(1.5), src: 'coin', volume: 0.6 },
  { at: s(2.7), src: 'riser', volume: 0.5 },
  { at: SCENES.split.from, src: 'impact', volume: 0.85 },
  { at: s(7), src: 'coin', volume: 0.7 },
  { at: s(7.15), src: 'share-1', volume: 0.55 },
  { at: s(7.3), src: 'share-2', volume: 0.55 },
  { at: s(7.45), src: 'share-3', volume: 0.55 },
  { at: SPIN.from, src: 'whoosh', volume: 0.6 },
  { at: NOTIFICATION.from + 2, src: 'notify', volume: 0.85 },
  { at: s(14.5), src: 'success', volume: 0.75 },
  { at: s(16.9), src: 'swish', volume: 0.5 },
  { at: s(18.5), src: 'swish', volume: 0.45 },
  { at: s(19.6), src: 'share-2', volume: 0.5 },
  { at: s(22.9), src: 'swish', volume: 0.5 },
  { at: s(24), src: 'share-1', volume: 0.45 },
  { at: s(26), src: 'share-2', volume: 0.45 },
  { at: s(27.6), src: 'success', volume: 0.5 },
  { at: s(28.9), src: 'swish', volume: 0.5 },
  { at: s(31.45), src: 'swish', volume: 0.4 },
  { at: s(33.95), src: 'swish', volume: 0.4 },
  { at: s(37.3), src: 'toggle', volume: 0.85 },
  { at: s(38.95), src: 'swish', volume: 0.45 },
  { at: s(40.4), src: 'toggle', volume: 0.8 },
  { at: s(41.9), src: 'toggle', volume: 0.7 },
  { at: s(42.4), src: 'riser', volume: 0.25 },
  { at: SCENES.cta.from, src: 'impact', volume: 0.75 },
  { at: SCENES.cta.from + 18, src: 'coin', volume: 0.55 },
]
