// Ao abrir um ecrã, várias partes pedem a mesma coisa ao mesmo tempo (contas, amigos, movimentos de
// amigos). Leituras iguais ainda a caminho partilham uma só resposta. Uma gravação corta isso: o que
// se ler depois dela tem de ir buscar dados novos.
const inFlight = new Map()

export async function sharedFetch(input, init = {}) {
  const url = String(input?.url ?? input)
  const isRead = url.includes('/rest/v1/') && ['GET', 'HEAD'].includes(init.method ?? 'GET')
  if (!isRead) {
    try {
      return await fetch(input, init)
    } finally {
      inFlight.clear()
    }
  }
  const key = JSON.stringify([init.method ?? 'GET', url, [...new Headers(init.headers)]])
  let read = inFlight.get(key)
  if (!read) {
    read = fetch(input, init)
    inFlight.set(key, read)
    const done = () => {
      if (inFlight.get(key) === read) inFlight.delete(key)
    }
    read.then(done, done)
  }
  return (await read).clone()
}
