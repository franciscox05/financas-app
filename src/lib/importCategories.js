import { otherCategoryId } from './categoryDefaults.js'
import { applyCategoryRules } from './categoryRules.js'

// As importações só dão categorias normais: numa de empréstimos o movimento ficava fora dos ganhos e
// gastos e sem amigo nenhum.
export function importableCategories(categories) {
  return categories.filter((c) => !c.is_lending)
}

// Categoria com que uma linha importada começa: a de uma regra, a sugerida (`suggest`, opcional) ou
// "Outros".
export function startingCategoryId({ categories, rules, type, note, suggest }) {
  const usable = importableCategories(categories)
  const valid = (id) => (usable.some((c) => c.id === id) ? id : '')
  return valid(applyCategoryRules(note, type, rules)) || valid(suggest?.(note, type)) || otherCategoryId(usable, type)
}
