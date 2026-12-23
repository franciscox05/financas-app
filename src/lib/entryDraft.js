// Rascunho do formulário do Registo: o que está escrito e ainda não foi registado sobrevive a mudar de
// separador, a puxar para atualizar e a uma versão nova da app. Fica só neste aparelho, por pouco
// tempo, e sai ao registar ou ao terminar sessão.
const KEY = 'stingy.entryDraft'
const MAX_AGE_MS = 3 * 60 * 60 * 1000

export function saveEntryDraft(form, now = Date.now()) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ savedAt: now, form }))
  } catch {
    // sem localStorage (modo privado): sem rascunho
  }
}

export function loadEntryDraft(now = Date.now()) {
  try {
    const { savedAt, form } = JSON.parse(localStorage.getItem(KEY)) ?? {}
    return form && now - savedAt < MAX_AGE_MS ? form : null
  } catch {
    return null
  }
}

export function clearEntryDraft() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // idem
  }
}
