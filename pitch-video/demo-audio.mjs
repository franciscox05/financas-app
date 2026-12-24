// Som da demonstração em duas faixas, para o voz.mjs: a música em ciclo e os toques. Uso: node demo-audio.mjs
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { DURATION, FPS } from './src/demo/timeline.ts'

const SECONDS = DURATION / FPS
let at = 3 * FPS
const taps = []
for (const step of JSON.parse(readFileSync('src/demo-steps.json', 'utf8'))) {
  at += Math.round(step.hold * FPS)
  if (step.tap) taps.push(at - 4) // o mesmo instante de tapAt (Demo.tsx)
}
if (at + 4 * FPS !== DURATION) throw new Error(`a imagem tem ${at + 4 * FPS} fotogramas e o som ${DURATION}`)

const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args])
const out = ['-ar', '48000', '-ac', '2', '-c:a', 'pcm_f32le']
// 32 s da base a partir dos 10 s (compassos inteiros a 120 BPM), em ciclo.
ff(['-i', 'public/music/groove.wav', '-af', `aresample=48000,atrim=10:42,asetpts=N/SR/TB,aloop=-1:${32 * 48000},atrim=0:${SECONDS},volume=0.42,afade=t=out:st=${SECONDS - 1.5}:d=1.4`, ...out, 'public/music/demo-musica.wav'])
const delays = taps.map((f, i) => `[c${i}]adelay=${Math.round((f / FPS) * 1000)}:all=1[t${i}]`).join(';')
const names = (p) => taps.map((_, i) => `[${p}${i}]`).join('')
ff(['-i', 'public/sfx/tap.wav', '-filter_complex', `[0]aresample=48000,volume=0.5,asplit=${taps.length}${names('c')};${delays};${names('t')}amix=${taps.length}:normalize=0,apad=whole_dur=${SECONDS}`, ...out, 'public/music/demo-efeitos.wav'])
console.log('som', SECONDS.toFixed(2), 's,', taps.length, 'toques')
