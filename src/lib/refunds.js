// Reembolso de uma compra (ex.: devolveste uma peça e a loja devolveu o dinheiro): é dinheiro
// que entra na conta, mas não é rendimento. Desce o gasto da categoria da compra (a que o
// ganho aponta em `refund_category_id`), no mês em que o dinheiro entra, e não conta como
// ganho do mês. Aqui vira um "gasto negativo" só para as somas, as categorias, o calendário
// e o relatório do Balanço e do Registo; a transação na conta continua a ser um ganho.
// `categories` = as tuas categorias (para o nome da categoria na lista).
export function applyRefunds(txs, categories = []) {
  const names = new Map(categories.map((c) => [c.id, c.name]))
  return (txs ?? []).map((tx) => {
    if (tx.type !== 'income' || !tx.refund_category_id) return tx
    return {
      ...tx,
      type: 'expense',
      amount: -Number(tx.amount),
      category_id: tx.refund_category_id,
      categories: { name: names.get(tx.refund_category_id) ?? tx.categories?.name },
      is_refund: true,
      synthetic: true, // não é uma transação ligada a amigos (ver LendingDetailModal)
      original: tx,
    }
  })
}

// Para o relatório: mostra o reembolso como o ganho que é na conta (a linha original),
// enquanto os totais já têm o gasto descontado.
export function restoreRefunds(txs) {
  return (txs ?? []).map((tx) => (tx.is_refund && tx.original ? tx.original : tx))
}
