// Versão narrada do "Talão": junta as falas (public/voz/talao) ao som e à imagem já feitos.
// Não volta a renderizar: copia o vídeo de out/stingy-talao-<formato>.mp4 e só refaz o som.
// Uso: node talao-voz.mjs   (depois de talao-audio.mjs e dos dois renders)
// Falas: um .wav por linha em public/voz/talao (1a, 1b, 2, 3, 4a, 4b, 5a, 5b, 6a, 6b; textos no README).
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import * as T from './src/talao/timeline.ts'

const SR = 48000
const N = Math.round((T.DURATION / T.FPS) * SR)
const sec = (frame) => frame / T.FPS
// Cada fala entra com a sua linha no ecrã; depois das pancadas (carimbo, Balanço), nunca por cima.
const LINES = [
  ['1a', 0.2],
  ['1b', sec(T.TITLES[0].lines[2].at) + 0.45],
  ['2', sec(T.PRINT_COUPONS[0]) + 0.15],
  ['3', sec(T.b(13)) + 0.2],
  ['4a', sec(T.b(24.4)) + 0.1],
  ['4b', sec(T.STAMPS[1]) + 0.2],
  ['5a', sec(T.b(34.7)) + 0.15],
  ['5b', sec(T.BALANCE) + 0.3],
  ['6a', sec(T.UNROLL.from) + 0.05],
  ['6b', sec(T.UNROLL.to) + 0.1],
]
const ff = (args, options = {}) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { maxBuffer: 1 << 28, ...options })

const voice = new Float32Array(N)
let previousEnd = 0
for (const [name, start] of LINES) {
  const raw = ff(['-i', `public/voz/talao/${name}.wav`, '-af', 'highpass=f=85,equalizer=f=3200:t=q:w=1:g=2.5', '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'])
  const data = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
  // Corta o silêncio das pontas e nivela todas as falas pelo mesmo volume.
  const peak = data.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  let a = data.findIndex((v) => Math.abs(v) > peak * 0.02)
  let z = data.length - 1
  while (Math.abs(data[z]) < peak * 0.02) z--
  a = Math.max(0, a - 480)
  z = Math.min(data.length, z + 2400)
  let power = 0
  for (let i = a; i < z; i++) power += data[i] ** 2
  const gain = 0.16 / Math.sqrt(power / (z - a))
  const from = Math.round(start * SR)
  if (from < previousEnd) throw new Error(`a fala ${name} começa antes de a anterior acabar`)
  if (from + z - a > N) throw new Error(`a fala ${name} passa do fim do vídeo`)
  for (let i = a; i < z; i++) voice[from + i - a] = Math.tanh(data[i] * gain * 1.1) * Math.min(1, (i - a) / 240, (z - i) / 1200)
  previousEnd = from + z - a
  console.log(name, start.toFixed(2), '->', (previousEnd / SR).toFixed(2))
}
mkdirSync('public/music', { recursive: true })
ff(['-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', 'public/music/talao-so-voz.wav'], { input: Buffer.from(voice.buffer) })

const mix = '[1:a]aformat=channel_layouts=stereo,asplit[v][k];[0:a][k]sidechaincompress=threshold=0.02:ratio=5:attack=25:release=320:makeup=1[m];[m][v]amix=inputs=2:normalize=0,loudnorm=I=-13.6:TP=-1.5:LRA=11,aresample=48000'
for (const format of ['9x16', '16x9']) {
  const out = `out/stingy-talao-voz${process.env.TESTE ? '-TESTE' : ''}-${format}`
  ff(['-i', 'public/music/talao.wav', '-i', 'public/music/talao-so-voz.wav', '-i', `out/stingy-talao-${format}.mp4`, '-filter_complex', `${mix}[a]`, '-map', '2:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-t', String(N / SR), '-movflags', '+faststart', `${out}.mp4`])
  ff(['-i', `${out}.mp4`, '-i', `out/stingy-talao-${format}-discord.mp4`, '-map', '1:v', '-map', '0:a', '-c', 'copy', '-movflags', '+faststart', `${out}-discord.mp4`])
  console.log('pronto', `${out}.mp4`)
}
