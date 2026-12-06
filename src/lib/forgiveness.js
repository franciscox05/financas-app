import { t } from '../i18n/index.js'
// Dívida perdoada nos totais do mês. Perdoar o que te devem (kind
// "repaid_to_me") é dinheiro que saiu e não volta: conta como gasto teu, no dia
// em que perdoas. Seres perdoado (kind "repaid_to_them") conta como ganho. O
// movimento não mexe em nenhuma conta, por isso aqui vira uma "transação de
// mentira" só para entrar nas somas e nas categorias do Balanço e do Registo.
// `entries` = movimentos com is_forgiveness (friendsDb listForgivenessInRange).
export function forgivenessAsTransactions(entries) {
  return (entries ?? []).map((e) => ({
    id: `forgive-${e.id}`,
    is_forgiveness: true,
    type: e.kind === 'repaid_to_me' ? 'expense' : 'income',
    amount: Number(e.amount),
    occurred_on: e.occurred_on,
    category_id: null,
    note: e.note ?? null,
    categories: { name: t('forgive.category') },
  }))
}
