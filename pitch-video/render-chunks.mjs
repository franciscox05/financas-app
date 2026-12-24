// Render em blocos de 240 fotogramas (este PC fica sem RAM com o render inteiro de uma vez):
// vídeo mudo por blocos, som à parte, junta com ffmpeg e masteriza com master.mjs.
// Uso: node render-chunks.mjs <Composição> <nome> <largura:altura>
//      ex.: node render-chunks.mjs PitchVertical pitch-48s/stingy-tiktok-9x16 1080:1920
import { bundle } from '@remotion/bundler'
import { renderMedia, selectComposition } from '@remotion/renderer'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'

const [id, name, size] = process.argv.slice(2)
if (!id || !name || !size) throw new Error('Uso: node render-chunks.mjs <Composição> <nome> <largura:altura>')
const CHUNK = 240
// O "Talão" desenha em WebGL já ao dobro da resolução: escala 1 e placa gráfica (SCALE=1 GL=angle).
const scale = Number(process.env.SCALE ?? 2)
const chromiumOptions = process.env.GL ? { gl: process.env.GL } : {}
const dir = `out/raw/${name}-blocos`
rmSync(dir, { recursive: true, force: true })
mkdirSync(dir, { recursive: true })

const serveUrl = await bundle({ entryPoint: 'src/index.ts' })
// O bundle copia public/ inteiro (~0,5 GB) para o Temp e o Remotion não o apaga; no 'exit' também corre se o render falhar.
process.on('exit', () => rmSync(serveUrl, { recursive: true, force: true }))
const composition = await selectComposition({ serveUrl, id })
const total = composition.durationInFrames
const parts = []
for (let from = 0; from < total; from += CHUNK) {
  const to = Math.min(total, from + CHUNK) - 1
  const file = `${dir}/${String(parts.length).padStart(2, '0')}.mp4`
  await renderMedia({ serveUrl, composition, codec: 'h264', crf: 14, colorSpace: 'bt709', scale, chromiumOptions, concurrency: 2, muted: true, frameRange: [from, to], outputLocation: file })
  parts.push(file)
  console.log(`${id}: ${to + 1}/${total}`)
}
await renderMedia({ serveUrl, composition, codec: 'wav', chromiumOptions, concurrency: 2, outputLocation: `${dir}/audio.wav` })

writeFileSync(`${dir}/lista.txt`, parts.map((p) => `file '${p.split('/').pop()}'`).join('\n'))
const ffmpeg = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' })
ffmpeg(['-f', 'concat', '-safe', '0', '-i', `${dir}/lista.txt`, '-i', `${dir}/audio.wav`, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'pcm_s16le', `out/raw/${name}.mov`])
// master.mjs lê out/raw/<nome>.mp4: o contentor mov aceita PCM; passa-se a aac aqui sem perdas audíveis.
ffmpeg(['-i', `out/raw/${name}.mov`, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', `out/raw/${name}.mp4`])
execFileSync('node', ['master.mjs', name, size], { stdio: 'inherit' })
rmSync(dir, { recursive: true, force: true })
rmSync(`out/raw/${name}.mov`, { force: true })
