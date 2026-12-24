// Narração da demonstração. Sem imports, para o voz.mjs (node) a ler.
export const FPS = 30
export const DURATION = 2546 // metade de DEMO_DURATION (Demo.tsx, a 60 fps); o demo-audio.mjs confirma

// [início na gravação, fim na gravação, início no vídeo], em segundos (public/voz/demo/narracao.wav).
// A voz disse "Stingui" das duas vezes (narracao-original.wav): o "Stingy" da abertura veio da gravação de "agua"
// (12,60-13,12 s) e o do fecho da de "moeda" (22,73-23,37 s).
export const VOICE: [number, number, number][] = [
  [0, 1.4, 0.6], // É assim que funciona a Stingy.
  [1.95, 2.7, 3.3], // Pagaste a pizza?
  [3.03, 4.2, 5.85], // Quarenta e oito euros.
  [4.5, 6.87, 8.84], // Escolhes a categoria, a conta e o dia.
  [7.27, 9.34, 11.6], // Depois, divides em partes.
  [9.59, 10.3, 13.95], // A Rita...
  [10.3, 10.97, 15.3], // o João...
  [11.2, 11.67, 16.62], // e o Miguel.
  [12.44, 12.94, 17.6], // Por igual,
  [13.11, 14.6, 18.45], // dá doze euros a cada um.
  [15.19, 15.88, 22.02], // Registas...
  [16.27, 18.36, 24.5], // e fica na lista, com o que cada um te deve.
  [18.88, 21.32, 27.5], // No telemóvel da Rita, aparece o pedido.
  [21.67, 22.62, 31.5], // Ela vê a parte dela,
  [22.89, 23.46, 33], // e aceita.
  [24.07, 24.87, 35.5], // E escolhe a categoria.
  [25.55, 27.02, 39.1], // E quando o Miguel te paga?
  [27.53, 29.07, 43.3], // Tocas em "Devolveu-me"...
  [29.16, 31.59, 45.1], // e a app mostra as dívidas que ficam pagas.
  [32.23, 32.72, 48.6], // Guardas.
  [33.24, 33.84, 50.55], // Estão quites!
  [34.54, 37.3, 53.6], // O Lidl devolveu-te oito euros e cinquenta?
  [38.03, 39.37, 58.2], // Marcas como reembolso...
  [39.52, 40.32, 61.2], // e escolhes a compra.
  [40.81, 43.14, 65.3], // O gasto desce, e não conta como ganho.
  [44.1, 46.76, 67.95], // No Balanço, vês o que ganhaste e o que gastaste...
  [46.76, 47.78, 71.35], // categoria a categoria.
  [48.41, 50, 74.6], // No Património, está tudo o que tens.
  [50.27, 51.91, 77.4], // E um toque esconde os valores.
  [52.49, 53.15, 81.3], // Stingy.
  [53.21, 55.32, 82.15], // Instalas pelo browser, sem App Store.
]
