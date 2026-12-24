// Demonstração: cada toque tem de estar à vista quando acontece, nos dois formatos. Uso: npm run check:demo
import { hiddenTaps } from './src/Demo'

for (const vertical of [true, false]) {
  const hidden = hiddenTaps(vertical)
  if (hidden.length) throw new Error(`${vertical ? '9:16' : '16:9'}, toques fora de vista: ${hidden.join('; ')}`)
}
console.log('toques à vista')
