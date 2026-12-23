import en from '../i18n/locales/en.js'
import pt from '../i18n/locales/pt.js'

// Nomes de "Outros Gastos"/"Outros Ganhos" em todos os idiomas: as categorias são criadas no idioma
// escolhido no arranque da conta e não mudam de nome se o idioma da app mudar depois.
const OTHER_NAMES = {
  expense: [pt, en].map((d) => d['cat.otherExpense'].toLowerCase()),
  income: [pt, en].map((d) => d['cat.otherIncome'].toLowerCase()),
}

// Categoria de recurso para um gasto ou ganho sem categoria conhecida: "Outros …" ou, se não
// existir, a primeira do tipo. Nunca uma de empréstimos (contava fora dos ganhos e gastos).
export function otherCategoryId(categories, type) {
  const own = (categories ?? []).filter((c) => c.type === type && !c.is_lending)
  const named = own.find((c) => OTHER_NAMES[type]?.includes(String(c.name).trim().toLowerCase()))
  return named?.id ?? own[0]?.id ?? ''
}
