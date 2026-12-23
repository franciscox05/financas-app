// Tira deste aparelho tudo o que a app lá guardou (ao apagar a conta): leituras, rascunhos, escolhas e
// o cadeado. A sessão tem chave própria e sai com o `signOut`.
export function forgetDevice() {
  for (const storage of [globalThis.localStorage, globalThis.sessionStorage]) {
    try {
      for (const key of Object.keys(storage)) {
        if (key.startsWith('stingy.') || key.startsWith('financasapp:')) storage.removeItem(key)
      }
    } catch {
      // sem armazenamento não há nada a tirar
    }
  }
}
