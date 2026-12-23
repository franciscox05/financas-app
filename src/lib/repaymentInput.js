import { otherCategoryId } from './categoryDefaults.js'

// Diferença entre o que foi devolvido e o que faltava, em euros.
//  - `owed`: o que faltava (a parte que é mesmo devolução);
//  - `extra` > 0: devolveu a mais (ex.: a avó deu 25 € por 22,97 € de compras);
//  - `short` > 0: devolveu a menos.
// Em cêntimos por dentro, para não dar 2,0300000001.
export function repaymentGap(balance, amount) {
  const owed = Math.round(Math.abs(Number(balance)) * 100)
  const paid = Math.round(Math.abs(Number(amount)) * 100)
  return {
    owed: owed / 100,
    extra: Math.max(0, paid - owed) / 100,
    short: Math.max(0, owed - paid) / 100,
  }
}

// Categoria para a diferença oferecida (o troco com que ficaste, ou o que
// ofereceste a mais): nunca uma categoria de empréstimo, porque a ideia é
// precisamente contar como ganho/gasto do mês. Ordem: a última usada para isto
// (`lastUsedId`), "Outros Ganhos"/"Outros Gastos", a primeira do tipo.
export function giftCategoryId(categories, type, lastUsedId = null) {
  const ofType = (categories ?? []).filter((c) => c.type === type && !c.is_lending)
  if (lastUsedId && ofType.some((c) => c.id === lastUsedId)) return lastUsedId
  return otherCategoryId(ofType, type)
}

// Categorias onde pode ficar o dinheiro de uma devolução ou de um empréstimo: só as de
// empréstimos/devoluções (is_lending) do tipo certo. Noutra categoria contava como ganho ou
// gasto do mês (o servidor também o recusa).
export function lendingCategories(categories, type) {
  return (categories ?? []).filter((c) => c.type === type && c.is_lending)
}

// Categoria por defeito entre as de `lendingCategories` (a que já estava escolhida, se ainda
// for válida; senão a primeira); '' se não houver nenhuma.
export function defaultLendingCategoryId(categories, type, currentId = '') {
  const options = lendingCategories(categories, type)
  if (currentId && options.some((c) => c.id === currentId)) return currentId
  return options[0]?.id ?? ''
}
