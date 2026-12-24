// Versão narrada de um vídeo: junta a voz (public/voz/<nome>/narracao.wav) ao som e à imagem já feitos.
// Não volta a renderizar: copia o vídeo de out/<nome>/sem-voz/ para out/<nome>/ e só refaz o som.
// Uso: node voz.mjs <talao|duas|...>   (depois de <nome>-audio.mjs e dos dois renders)
//
// Regra da mistura: a música fica sempre no mesmo volume baixo e os efeitos descem em cada fala, para o
// conjunto andar MARGIN dB abaixo da voz. A voz não leva compressão nem saturação; só há um limitador no fim, para os picos.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'

const name = process.argv[2]
if (!name) throw new Error('Uso: node voz.mjs <nome do vídeo>')
const T = await import(`./src/${name}/timeline.ts`)

const SR = 48000
const N = Math.round((T.DURATION / T.FPS) * SR)
const MARGIN = 13 // dB entre a voz e tudo o resto, durante as falas
const BASE = 0.44 // efeitos fora das falas: nunca mais altos do que a voz
const VOICE_RMS = 0.11 // nível de cada fala antes do ganho final

const ff = (args, options = {}) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { maxBuffer: 1 << 29, ...options })
const decode = (file, channels, filter) => {
  const raw = ff(['-i', file, ...(filter ? ['-af', filter] : []), '-ac', String(channels), '-ar', String(SR), '-f', 'f32le', '-'])
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
}
const encode = (data, channels, file) => ff(['-f', 'f32le', '-ar', String(SR), '-ac', String(channels), '-i', '-', '-c:a', 'pcm_f32le', file], { input: Buffer.from(data.buffer, data.byteOffset, data.byteLength) })
const db = (v) => 20 * Math.log10(v + 1e-9)

// --- Voz ---------------------------------------------------------------------------------------
// Uma gravação só; as frases e o sítio de cada uma estão em VOICE (timeline.ts).
const take = decode(`public/voz/${name}/narracao.wav`, 1, 'highpass=f=75')
const voice = new Float32Array(N)
const spans = []
for (const [k, [start, end, at]] of T.VOICE.entries()) {
  const line = String(k + 1).padStart(2, '0')
  const data = take.subarray(Math.round(start * SR), Math.round(end * SR))
  const peak = data.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  // Volume medido só onde há voz (blocos de 20 ms acima de -30 dB do pico).
  let power = 0, count = 0
  for (let i = 0; i + 960 < data.length; i += 960) {
    let p = 0
    for (let j = i; j < i + 960; j++) p += data[j] ** 2
    if (p / 960 > (peak * 0.03) ** 2) { power += p; count += 960 }
  }
  const gain = VOICE_RMS / Math.sqrt(power / count)
  const from = Math.round(at * SR)
  const length = data.length
  if (spans.length && from < spans.at(-1).to) throw new Error(`a fala ${line} começa antes de a anterior acabar (${(spans.at(-1).to / SR).toFixed(2)} s)`)
  if (from + length > N) throw new Error(`a fala ${line} passa do fim do vídeo`)
  for (let i = 0; i < length; i++) voice[from + i] += data[i] * gain * Math.min(1, i / 300, (length - i) / 2400)
  spans.push({ line, from, to: from + length })
}

// --- Música sempre no volume baixo que tem debaixo da voz; só os efeitos descem em cada fala ------------
const music = decode(`public/music/${name}-musica.wav`, 2)
const fx = decode(`public/music/${name}-efeitos.wav`, 2)
const rmsBetween = (get, from, to) => {
  let p = 0
  for (let i = from; i < to; i++) p += get(i)
  return Math.sqrt(p / (to - from))
}
const bedPower = (i) => ((music[i * 2] + fx[i * 2]) ** 2 + (music[i * 2 + 1] + fx[i * 2 + 1]) ** 2) / 2
const ride = new Float32Array(N).fill(1)
const DOWN = 0.14 * SR
const UP = 0.3 * SR
for (const s of spans) {
  // O pior meio segundo da base dentro da fala tem de respeitar a margem, não só a média.
  let worst = 0
  for (let i = s.from; i < s.to; i += SR / 10) worst = Math.max(worst, rmsBetween(bedPower, i, Math.min(N, i + SR / 2)))
  s.gain = Math.min(1, (VOICE_RMS * 10 ** (-MARGIN / 20)) / (worst * BASE))
  for (let i = Math.max(0, Math.round(s.from - DOWN)); i < Math.min(N, s.to + UP); i++) {
    const t = i < s.from ? (s.from - i) / DOWN : i > s.to ? (i - s.to) / UP : 0
    const smooth = t * t * (3 - 2 * t)
    ride[i] = Math.min(ride[i], s.gain ** (1 - smooth))
  }
}
// Média das descidas, em dB, pesada pela duração de cada fala.
const spoken = spans.reduce((sum, s) => sum + s.to - s.from, 0)
const MUSIC = BASE * 10 ** (spans.reduce((sum, s) => sum + db(s.gain) * (s.to - s.from), 0) / spoken / 20)
console.log(`música sempre a ${db(MUSIC).toFixed(1)} dB (nas falas estava entre ${db(BASE * Math.min(...spans.map((s) => s.gain))).toFixed(1)} e ${db(BASE * Math.max(...spans.map((s) => s.gain))).toFixed(1)})`)
const mix = new Float32Array(N * 2)
const bed = new Float32Array(N * 2)
for (let i = 0; i < N; i++) for (const ch of [0, 1]) {
  bed[i * 2 + ch] = music[i * 2 + ch] * MUSIC + fx[i * 2 + ch] * ride[i] * BASE
  mix[i * 2 + ch] = bed[i * 2 + ch] + voice[i]
}
encode(voice, 1, `public/music/${name}-so-voz.wav`)
encode(bed, 2, `public/music/${name}-base.wav`)
encode(mix, 2, `public/music/${name}-narrado.wav`)

for (const s of spans) {
  const v = rmsBetween((i) => voice[i] ** 2, s.from, s.to)
  const b = rmsBetween((i) => (bed[i * 2] ** 2 + bed[i * 2 + 1] ** 2) / 2, s.from, s.to)
  console.log(s.line, `${(s.from / SR).toFixed(2)}-${(s.to / SR).toFixed(2)} s`, `voz ${(db(v) - db(b)).toFixed(1)} dB acima da base`)
}

// --- Volume final: um só ganho para o filme todo (sem normalização dinâmica) e limitador de picos -------
const report = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', `public/music/${name}-narrado.wav`, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr
const lufs = Number(report.match(/"input_i" : "(-?[\d.]+)"/)[1])
// -16 LUFS: a voz tem picos altos e mais volume obrigava o limitador a esmagá-la.
const lift = -16 - lufs
console.log(`volume ${lufs} LUFS, subo ${lift.toFixed(1)} dB`)
mkdirSync(`out/${name}/leve`, { recursive: true })
for (const format of ['9x16', '16x9']) {
  const silent = `out/${name}/sem-voz`
  if (!existsSync(`${silent}/stingy-${name}-${format}.mp4`)) {
    console.log(`sem render ${format}, salto`)
    continue
  }
  const file = `stingy-${name}-voz-${format}`
  const out = `out/${name}/${file}`
  ff(['-i', `public/music/${name}-narrado.wav`, '-i', `${silent}/stingy-${name}-${format}.mp4`, '-map', '1:v', '-map', '0:a', '-af', `volume=${lift}dB,aresample=192000,alimiter=limit=0.86:attack=5:release=80:level=disabled,aresample=48000`, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-t', String(N / SR), '-movflags', '+faststart', `${out}.mp4`])
  ff(['-i', `${out}.mp4`, '-i', `${silent}/leve/stingy-${name}-${format}-discord.mp4`, '-map', '1:v', '-map', '0:a', '-c', 'copy', '-movflags', '+faststart', `out/${name}/leve/${file}-discord.mp4`])
  console.log('pronto', `${out}.mp4`)
}
