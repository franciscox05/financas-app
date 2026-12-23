// Há alguma coisa escrita e por gravar? Recarregar a página (versão nova, mudança de dia) só pode
// acontecer quando não há. O formulário do Registo não conta (`data-draft`): guarda um rascunho.
// As ferramentas com trabalho a meio que não é texto (ex.: linhas de um extrato por importar) marcam-se
// com `data-unsaved`.
const touched = new Set()

function isTextField(el) {
  return el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !['checkbox', 'radio', 'range', 'color'].includes(el.type))
}

export function watchTyping() {
  document.addEventListener(
    'input',
    (e) => {
      if (isTextField(e.target)) touched.add(e.target)
    },
    true,
  )
}

export function hasUnsavedInput() {
  for (const el of touched) {
    if (!el.isConnected) touched.delete(el)
    else if (el.value !== '' && !el.closest('[data-draft], [role="search"]')) return true
  }
  return Boolean(document.querySelector('[role="dialog"], [data-unsaved]'))
}
