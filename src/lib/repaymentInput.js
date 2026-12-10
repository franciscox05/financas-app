import { t } from '../i18n/index.js'
import { eur } from './format.js'

// Devolução maior que o saldo: o excedente passa a ser dívida do outro lado.
// Devolve o aviso informativo (não bloqueia) ou null se não ultrapassa.
export function overshootNote(kind, balance, amount) {
  const overshoot = Math.round(Math.abs(Number(amount)) * 100) - Math.round(Math.abs(Number(balance)) * 100)
  if (!(overshoot > 0)) return null
  const x = eur(overshoot / 100)
  return kind === 'repaid_to_me' ? t('rep.overOwesThem', { value: x }) : t('rep.overOwesYou', { value: x })
}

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
  const fallback = type === 'income' ? 'Outros Ganhos' : 'Outros Gastos'
  return ofType.find((c) => c.name === fallback)?.id ?? ofType[0]?.id ?? ''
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

// Categoria por defeito para uma devolução: "Devoluções"/"Empréstimos" (dedicadas); se o
// utilizador ainda não as tiver (criado antes desta categoria existir), cai em
// "Outros Ganhos"/"Outros Gastos"; por fim a primeira do tipo; senão ''.
export function defaultCategoryId(categories, kind) {
  const type = kind === 'repaid_to_me' ? 'income' : 'expense'
  const names = type === 'income' ? ['Devoluções', 'Outros Ganhos'] : ['Empréstimos', 'Outros Gastos']
  const ofType = categories.filter((c) => c.type === type)
  const flagged = ofType.find((c) => c.is_lending)
  if (flagged) return flagged.id
  for (const name of names) {
    const match = ofType.find((c) => c.name === name)
    if (match) return match.id
  }
  return ofType[0]?.id ?? ''
}
