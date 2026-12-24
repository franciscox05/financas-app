import printerUrl from './printer.mp3'

// O som da impressora: uma gravação de uma impressora de talões (freesound.org/s/345056, domínio público).
// Desligado até a pessoa o ligar no talão. Se o aparelho não o conseguir tocar, o talão sai em silêncio.
const KEY = 'stingy.receiptSound'
let on = false
try {
  on = localStorage.getItem(KEY) === '1'
} catch {
  // sem localStorage (modo privado): a escolha só dura enquanto a app está aberta
}

export const isSoundOn = () => on

export function setSoundOn(next) {
  on = next
  try {
    localStorage.setItem(KEY, next ? '1' : '0')
  } catch {
    // idem
  }
}

let audio = null // { context, clip }
function load() {
  if (audio) return audio
  // No iPhone: respeita o botão do silêncio e não para a música que estiver a tocar.
  if (navigator.audioSession) navigator.audioSession.type = 'ambient'
  const context = new AudioContext()
  const clip = fetch(printerUrl)
    .then((res) => res.arrayBuffer())
    .then((data) => context.decodeAudioData(data))
  audio = { context, clip }
  return audio
}

// Toca enquanto o papel sai (`delay` e `duration` em ms, os da animação) e devolve a função que o cala.
// Se o ficheiro chegar tarde, entra a meio e acaba à mesma com o papel.
export function playPrinter({ delay, duration }) {
  const began = performance.now()
  let stop = () => {}
  let stopped = false
  async function play() {
    const { context, clip } = load()
    const [buffer] = await Promise.all([clip, context.resume()])
    const passed = performance.now() - began
    const wait = Math.max(0, delay - passed) / 1000
    const length = (delay + duration - passed) / 1000 - wait
    if (stopped || length < 0.15) return
    const start = context.currentTime + wait
    const source = new AudioBufferSourceNode(context, { buffer })
    const volume = new GainNode(context)
    source.connect(volume).connect(context.destination)
    volume.gain.setValueAtTime(1, start + length - 0.06)
    volume.gain.linearRampToValueAtTime(0, start + length)
    source.start(start, 0, length)
    stop = () => {
      volume.gain.cancelScheduledValues(0)
      volume.gain.setTargetAtTime(0, context.currentTime, 0.015)
      source.stop(context.currentTime + 0.08)
    }
  }
  play().catch(() => {
    audio = null // tenta de novo na próxima
  })
  return () => {
    stopped = true
    stop()
  }
}
