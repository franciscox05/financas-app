import { t } from '../i18n/index.js'
// "Ele pagou por mim": o que um amigo pagou por ti é consumo teu, por isso conta
// nos Gastos do mês, no dia do movimento e na categoria que escolheste (sem
// categoria, fica em "Pago por amigos"). Não tem transação (o dinheiro saiu da
// conta dele), por isso vira uma "transação de mentira" só para as somas e para
// as categorias do Balanço e do Registo. Quando lhe pagas, o pagamento (categoria
// de empréstimos) não conta outra vez: já foi gasto aqui.
// `entries` = movimentos paid_for_me que contam; `categories` = as tuas categorias.
export function owedExpensesAsTransactions(entries, categories = []) {
  const names = new Map(categories.map((c) => [c.id, c.name]))
  return (entries ?? []).map((e) => {
    const known = e.category_id && names.has(e.category_id)
    return {
      id: `owed-${e.id}`,
      synthetic: true,
      is_owed_expense: true,
      type: 'expense',
      amount: Number(e.amount),
      occurred_on: e.occurred_on,
      category_id: known ? e.category_id : null,
      note: e.note ?? null,
      categories: { name: known ? names.get(e.category_id) : t('owed.category') },
    }
  })
}
