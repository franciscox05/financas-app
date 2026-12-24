// Masterização final com ffmpeg (tem de estar no PATH): o Remotion renderiza ao dobro da
// resolução (--scale=2) e aqui reduz-se para 1080p com lanczos — supersampling, para o
// ecrã da app dentro do telemóvel 3D ficar nítido. Também normaliza o volume para
// redes sociais (~-14 LUFS; o alvo pedido é mais alto porque uma passagem fica aquém) e gera uma versão leve (<10 MB) para Discord/WhatsApp.
// Uso: node master.mjs pitch-48s/stingy-16x9 1920:1080   (lê out/raw/<nome>.mp4; o nome leva a pasta; a versão leve vai para leve/)
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { basename, dirname } from 'node:path'

const [name, size] = process.argv.slice(2)
if (!name || !size) throw new Error('Uso: node master.mjs <nome> <largura:altura>')

const ffmpeg = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' })
const light = `out/${dirname(name)}/leve/${basename(name)}-discord.mp4`
mkdirSync(dirname(light), { recursive: true })
const audio = ['-af', 'loudnorm=I=-13.2:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000']
const video = (crf) => ['-fps_mode', 'cfr', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart']

ffmpeg(['-i', `out/raw/${name}.mp4`, '-vf', `scale=${size}:flags=lanczos:out_color_matrix=bt709`, ...video(16), ...audio, `out/${name}.mp4`])
ffmpeg(['-i', `out/${name}.mp4`, ...video(25), '-c:a', 'copy', light])
console.log('pronto', `out/${name}.mp4`, light)
