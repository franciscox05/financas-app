// Folha de contacto para rever o desenho sem renderizar o vídeo todo.
// Uso: node stills.mjs <Pitch|PitchVertical> <saida.png> <segundos...>
import { bundle } from '@remotion/bundler'
import { renderStill, selectComposition } from '@remotion/renderer'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'

const [id, out, ...times] = process.argv.slice(2)
const dir = `out/stills-${id}`
rmSync(dir, { recursive: true, force: true })
mkdirSync(dir, { recursive: true })
const serveUrl = await bundle({ entryPoint: 'src/index.ts' })
const composition = await selectComposition({ serveUrl, id })
for (const [i, t] of times.entries()) {
  await renderStill({ serveUrl, composition, frame: Math.round(t * composition.fps), output: `${dir}/${String(i).padStart(3, '0')}.png`, scale: Number(process.env.SCALE ?? 0.4), chromiumOptions: { gl: 'angle' } })
}
const cols = Number(process.env.COLS ?? (composition.width > composition.height ? 4 : 6))
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${dir}/%03d.png`, '-vf', `tile=${cols}x${Math.ceil(times.length / cols)}:padding=6:color=red`, '-frames:v', '1', out])
console.log('folha', out)
