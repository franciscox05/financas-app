// Conta que vem escolhida nas folhas de amigos, nos recorrentes e nas importações: a última usada para
// esse tipo de registo (neste aparelho) e só depois a primeira da lista. Com várias contas, a primeira
// obrigava a trocar quase sempre. No Registo não vem nenhuma: escolhe-se sempre (ver entryForm.js).
const KEY = 'stingy.lastAccount.'

export function rememberAccount(type, id) {
  try {
    if (id) localStorage.setItem(KEY + type, id)
  } catch {
    // sem localStorage (modo privado): fica a primeira da lista
  }
}

function lastAccount(type) {
  try {
    return localStorage.getItem(KEY + type)
  } catch {
    return null
  }
}

// `preferredId` (opcional) ganha a tudo: ao corrigir um movimento, a conta é a que ele já tinha.
export function defaultAccountId(accounts, type, preferredId = null) {
  const valid = (id) => Boolean(id) && accounts.some((a) => a.id === id)
  if (valid(preferredId)) return preferredId
  const last = lastAccount(type)
  return valid(last) ? last : (accounts[0]?.id ?? '')
}
