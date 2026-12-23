import { useCallback, useState } from 'react'

// A última leitura de cada ecrã, guardada neste aparelho: ao abrir a app vê-se logo o que lá estava
// (também sem rede) enquanto se pede a versão nova. É por utilizador e sai ao terminar sessão.
const PREFIX = 'stingy.saved.'
let owner = null

// Chamado pelo AuthProvider antes de desenhar as páginas. Sem dono não se lê nem se guarda nada.
export function setSavedOwner(userId) {
  owner = userId ?? null
}

export function readSaved(name) {
  if (!owner) return null
  try {
    return JSON.parse(localStorage.getItem(`${PREFIX}${owner}.${name}`))
  } catch {
    return null
  }
}

export function writeSaved(name, value) {
  if (!owner) return
  const key = `${PREFIX}${owner}.${name}`
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Sem espaço ou sem localStorage: antes nada do que uma leitura antiga a passar por recente.
    try {
      localStorage.removeItem(key)
    } catch {
      // idem
    }
  }
}

export function clearSaved() {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key)
  } catch {
    // idem
  }
}

// `useState` que começa com o que ficou guardado e guarda o que recebe. O valor tem de caber em JSON.
export function useSavedState(name, initial = null) {
  const [value, setValue] = useState(() => readSaved(name) ?? initial)
  const save = useCallback(
    (next) => {
      setValue(next)
      writeSaved(name, next)
    },
    [name],
  )
  return [value, save]
}
