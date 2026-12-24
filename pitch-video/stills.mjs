// Folha de contacto para rever o desenho sem renderizar o vídeo todo.
// Uso: node stills.mjs <Pitch|PitchVertical> <saida.png> <segundos...>
//  ou: node stills.mjs <Pitch|PitchVertical> <saida.png> <de>-<até>/<passo>   (uma só página: muito mais rápido nos vídeos 3D)
import { bundle } from '@remotion/bundler'
import { renderFrames, renderStill, selectComposition } from '@remotion/renderer'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'

const [id, out, ...times] = process.argv.slice(2)
const dir = `out/stills-${id}${process.env.TAG ?? ''}` // TAG: duas folhas do mesmo vídeo ao mesmo tempo
rmSync(dir, { recursive: true, force: true })
mkdirSync(dir, { recursive: true })
const serveUrl = await bundle({ entryPoint: 'src/index.ts' })
// O bundle copia public/ inteiro (~0,5 GB) para o Temp e o Remotion não o apaga; no 'exit' também corre se o render falhar.
process.on('exit', () => rmSync(serveUrl, { recursive: true, force: true }))
const composition = await selectComposition({ serveUrl, id })
const common = { serveUrl, composition, scale: Number(process.env.SCALE ?? 0.4), chromiumOptions: { gl: 'angle' } }
const range = times[0].match(/^([\d.]+)-([\d.]+)\/([\d.]+)$/)
if (range) {
  const [from, to, step] = range.slice(1).map((s) => Math.round(s * composition.fps))
  await renderFrames({ ...common, inputProps: {}, outputDir: dir, imageFormat: 'png', concurrency: 1, muted: true, frameRange: [from, Math.min(to, composition.durationInFrames - 1)], everyNthFrame: step, onStart: () => {}, onFrameUpdate: () => {} })
} else {
  for (const [i, t] of times.entries()) await renderStill({ ...common, frame: Math.round(t * composition.fps), output: `${dir}/${String(i).padStart(3, '0')}.png` })
}
const files = readdirSync(dir).sort()
files.forEach((f, i) => renameSync(`${dir}/${f}`, `${dir}/${String(i).padStart(3, '0')}.png`))
const cols = Number(process.env.COLS ?? (composition.width > composition.height ? 4 : 6))
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${dir}/%03d.png`, '-vf', `tile=${cols}x${Math.ceil(files.length / cols)}:padding=6:color=red`, '-frames:v', '1', out])
console.log('folha', out, files.length)
