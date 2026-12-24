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
  { from: SCENES.parts.from, to: SCENES.parts.to, side: -1, title: 'Uma compra, várias partes', sub: 'Cada parte conta na sua categoria' },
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
// Alvo de um toque: centro e tamanho da caixa medida (o contorno segue a forma do botão).
const target = (b: Box, r?: number) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height, r })

// Toques, em px CSS da captura (posições medidas pela captura, ver marks.json).
export const TAPS: { at: number; x: number; y: number; w?: number; h?: number; r?: number }[] = [
  { at: s(7), ...target(marks.dividir.equal) },
  { at: s(12.5), x: 195, y: 25, w: 372, h: 78, r: 24 }, // notificação (desenhada pelo Phone, por cima da captura)
  { at: s(14.4), ...target(marks['rita-sofia'].accept) },
  { at: s(18.4), ...target(marks.miguel.repaid) },
  // Separadores: um círculo à volta do ícone em vez da caixa inteira do separador.
  { at: s(31.35), x: marks.amigos.tabBalanco.x + marks.amigos.tabBalanco.width / 2, y: 812, w: 56, h: 44, r: 22 },
  { at: s(33.85), x: marks.amigos.tabPatrimonio.x + marks.amigos.tabPatrimonio.width / 2, y: 812, w: 56, h: 44, r: 22 },
  { at: s(37.2), ...target(marks.patrimonio.eye, 22) },
  { at: s(40.3), ...target(marks['tema-escuro'].toggle, 15.5) },
  { at: s(41.8), ...target(marks['tema-escuro'].toggle, 15.5) },
]

// Contornos que mostram para onde olhar (caixas medidas pela captura).
const amounts = marks['dividir-igual']
const inset = (b: Box): Box => ({ ...b, x: b.x + 6, width: b.width - 12 })
export const HIGHLIGHTS: { from: number; to: number; box: Box }[] = [
  { from: s(7.3), to: s(9.6), box: { ...amounts.firstAmount, height: amounts.lastAmount.y + amounts.lastAmount.height - amounts.firstAmount.y } }, // os quatro 15,00 €
  { from: s(15.2), to: s(16.7), box: inset(marks['rita-sofia-aceite'].sushi) }, // sushi aceite, com categoria
  { from: s(20.2), to: s(22.7), box: marks.devolveu.covers }, // "Este dinheiro paga"
  { from: s(24), to: s(25.6), box: marks.partes.first },
  { from: s(26), to: s(27.4), box: marks.partes.second },
  { from: s(27.6), to: s(28.8), box: marks.partes.ok },
]

// Curva com que a câmara chega a cada chave (ver EASES no Phone): 'whip' é uma chicotada
// rápida entre dois pontos, 'linear' um avanço lento e constante durante uma pausa.
export type Ease = 'inOut' | 'out' | 'in' | 'linear' | 'whip'

// Câmara sobre o telemóvel: zoom e ponto da captura que fica ao centro da atenção.
// Cada cena tem um movimento seu, e só se volta ao plano geral quando um separador
// em baixo tem de se ver ou na troca de telemóvel.
export const CAMERA: { at: number; zoom: number; x: number; y: number; ease?: Ease }[] = [
  { at: s(4), zoom: 1, x: 195, y: 422 },
  { at: s(5), zoom: 1, x: 195, y: 422 },
  // Dividir: entra na primeira parte e desce a lista até ao botão, recua para ver os 15 €.
  { at: s(5.7), zoom: 1.38, x: 195, y: 250, ease: 'out' },
  { at: s(6.55), zoom: 1.38, x: 215, y: 600 },
  { at: s(6.85), zoom: 1.45, x: 225, y: 690, ease: 'out' },
  { at: s(7.6), zoom: 1.12, x: 170, y: 400, ease: 'whip' },
  { at: s(9.6), zoom: 1.2, x: 170, y: 380, ease: 'linear' },
  { at: s(10), zoom: 1, x: 195, y: 422, ease: 'in' },
  // Rita: cai com a notificação, desliza até ao Aceitar, chicotada para o resultado.
  { at: s(11.2), zoom: 1, x: 195, y: 422 },
  { at: s(11.9), zoom: 1.38, x: 195, y: 110, ease: 'out' },
  { at: s(12.6), zoom: 1.4, x: 195, y: 110, ease: 'linear' },
  { at: s(13.3), zoom: 1.4, x: 150, y: 400 },
  { at: s(14.3), zoom: 1.5, x: 140, y: 420, ease: 'linear' },
  { at: s(15), zoom: 1.3, x: 195, y: 300, ease: 'whip' },
  { at: s(16.7), zoom: 1.36, x: 195, y: 310, ease: 'linear' },
  // Devolução: chicotada para o saldo do Miguel, desliza ao botão, recua com a folha e avança.
  { at: s(17.4), zoom: 1.45, x: 195, y: 400, ease: 'whip' },
  { at: s(18), zoom: 1.45, x: 255, y: 473 },
  { at: s(18.4), zoom: 1.5, x: 265, y: 488, ease: 'out' },
  { at: s(19.2), zoom: 1.08, x: 195, y: 380 },
  { at: s(19.7), zoom: 1.08, x: 195, y: 380 },
  { at: s(20.3), zoom: 1.5, x: 195, y: 381, ease: 'out' },
  { at: s(22.6), zoom: 1.62, x: 195, y: 381, ease: 'linear' },
  { at: s(23.1), zoom: 1, x: 195, y: 422, ease: 'whip' },
  // Partes: sem zoom; o telemóvel inclina de um lado para o outro e os contornos guiam.
  { at: s(23.6), zoom: 1.1, x: 195, y: 450, ease: 'out' },
  { at: s(28.8), zoom: 1.1, x: 195, y: 450 },
  // Amigos: começa perto dos totais e recua até se ver a lista e o separador.
  { at: s(29.2), zoom: 1.5, x: 195, y: 225, ease: 'whip' },
  { at: s(30.9), zoom: 1, x: 195, y: 422 },
  // Balanço: avanço descentrado para o saldo, chicotada para baixo até ao separador.
  { at: s(31.6), zoom: 1, x: 195, y: 422 },
  { at: s(32.2), zoom: 1.45, x: 130, y: 320, ease: 'out' },
  { at: s(33.2), zoom: 1.5, x: 135, y: 320, ease: 'linear' },
  { at: s(33.7), zoom: 1.3, x: 195, y: 700, ease: 'whip' },
  // Património: sobe ao total, vai até ao olho, valores escondidos.
  { at: s(34.1), zoom: 1.3, x: 195, y: 700 },
  { at: s(34.8), zoom: 1.35, x: 195, y: 240, ease: 'whip' },
  { at: s(36.6), zoom: 1.42, x: 215, y: 200, ease: 'linear' },
  { at: s(37.05), zoom: 1.5, x: 240, y: 120, ease: 'out' },
  { at: s(38.6), zoom: 1.5, x: 230, y: 140, ease: 'linear' },
  // Tema: plano geral, a app inteira muda; avanço lento por baixo das trocas.
  { at: s(39.1), zoom: 1, x: 195, y: 422 },
  { at: s(42.8), zoom: 1.1, x: 195, y: 422, ease: 'linear' },
]

// Ângulo do telemóvel (graus; z é o rolar). Quase de frente nos zooms, para o texto se ler.
// Não acompanha o zoom: cada cena tem a sua inclinação.
export const ORBIT: { at: number; y: number; x: number; z?: number; ease?: Ease }[] = [
  { at: s(4), y: -24, x: 8 },
  { at: s(5), y: -10, x: 4 },
  { at: s(5.7), y: -3, x: 1, ease: 'out' },
  { at: s(6.6), y: 4, x: 1 },
  { at: s(7.6), y: -6, x: 2, ease: 'whip' },
  { at: s(9.6), y: -3, x: 1 },
  { at: s(11.2), y: 2, x: 1 },
  { at: s(12.6), y: 4, x: 1 },
  { at: s(14.3), y: -2, x: 1 },
  { at: s(16.7), y: 3, x: 1 },
  { at: s(17.4), y: -4, x: 1, ease: 'whip' },
  { at: s(19.2), y: -12, x: 4, z: -2 },
  { at: s(20.3), y: -2, x: 1, z: 0 },
  { at: s(22.6), y: -3, x: 1 },
  { at: s(23.6), y: 18, x: 5, z: 1.5, ease: 'out' },
  { at: s(26.2), y: 2, x: 2, z: 0 },
  { at: s(28.8), y: -16, x: 5, z: -1.5 },
  { at: s(29.2), y: -3, x: 1, z: 0, ease: 'whip' },
  { at: s(30.9), y: -9, x: 3 },
  { at: s(32.2), y: -2, x: 1 },
  { at: s(33.7), y: 6, x: 2, ease: 'whip' },
  { at: s(34.8), y: -2, x: 1 },
  { at: s(37.05), y: -1, x: 0 },
  { at: s(39.1), y: -14, x: 5, z: -1 },
  { at: s(41), y: 10, x: 3, z: 1 },
  { at: s(43), y: -6, x: 2, z: 0 },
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
