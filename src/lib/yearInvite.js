// Com menos registos do que isto não há ano para contar.
export const MIN_RECORDS = 15

// Quando se propõe ver o ano no topo do Registo. Em dezembro o ano ainda corre ("até agora"); em janeiro já
// é a versão final, por isso o convite volta uma vez, mesmo a quem abriu ou fechou o de dezembro.
const DECEMBER = 11
const JANUARY = 0
const key = (year, now) => `stingy.year.${year}.${now.getFullYear() > year ? 'final' : 'open'}`

// O ano `year` já se pode ver? Antes de dezembro ainda não há ano que contar.
export function yearReady(year, now = new Date()) {
  return year < now.getFullYear() || (year === now.getFullYear() && now.getMonth() === DECEMBER)
}

// O ano a propor agora, ou null fora da época ou se já foi aberto ou fechado.
export function yearToInvite(now = new Date()) {
  const month = now.getMonth()
  if (month !== DECEMBER && month !== JANUARY) return null
  const year = month === DECEMBER ? now.getFullYear() : now.getFullYear() - 1
  try {
    return localStorage.getItem(key(year, now)) ? null : year
  } catch {
    return null
  }
}

// Há registos que cheguem para valer a pena propor? `history`: os mais recentes, com `occurred_on`.
export function hasYear(history, year) {
  return history.filter((tx) => tx.occurred_on.startsWith(`${year}-`)).length >= MIN_RECORDS
}

export function markYearSeen(year, now = new Date()) {
  try {
    localStorage.setItem(key(year, now), '1')
  } catch {
    // sem armazenamento: o convite volta a aparecer, não é grave
  }
}
