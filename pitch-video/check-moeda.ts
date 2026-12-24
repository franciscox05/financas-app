// "Segue a moeda": a câmara nunca pode perder a moeda. Lista os troços em que o centro dela sai do ecrã.
// Uso: npm run check:moeda (falha se passar de 10 fotogramas, fora a passagem gigante que esconde os valores).
import { cameraAt, coinAt, layoutOf, pathOf } from './src/moeda/Moeda'
import * as T from './src/moeda/timeline'

let bad = 0
for (const vertical of [true, false]) {
  const l = layoutOf(vertical)
  const steps = pathOf(l)
  let from = -1
  for (let f = T.SLIP; f <= T.HOME; f++) {
    const cam = cameraAt(f, l)
    const c = coinAt(f, steps, l.r)
    const [x, y] = [c.x - cam.x, c.y - cam.y]
    const out = x < 0 || x > l.W || y < 0 || y > l.H
    if (out && from < 0) from = f
    if (!out && from >= 0) {
      const giant = from >= T.HIDE[0] - 20 && f <= T.HIDE[1] + 60
      console.log(vertical ? '9:16' : '16:9', `${(from / 60).toFixed(2)}-${(f / 60).toFixed(2)} s fora do ecrã`, giant ? '(gigante)' : '')
      if (!giant && f - from > 10) bad++
      from = -1
    }
  }
}
if (bad) throw new Error(`${bad} troços sem a moeda`)
console.log('a moeda está sempre à vista')
