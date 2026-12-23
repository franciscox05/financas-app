export function normalize(text) {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

// Palavras que não dizem o que foi comprado: "Pão com queijo" e "Jantar com Ana" não são a mesma coisa.
const COMMON_WORDS = new Set(
  ('com sem para por pelo pela pelos pelas uma uns umas dos das nos nas aos que mais meu minha meus minhas seu sua ' +
    'este esta esse essa isto dia mes ano hoje ontem compra compras pagamento conta ' +
    'the and for with from off out this that day month year today purchase payment').split(' '),
)

function words(text) {
  return [...new Set(normalize(text).split(/[^\p{L}\p{N}]+/u))].filter((w) => w.length >= 3 && !COMMON_WORDS.has(w))
}

// Heurística partilhada: entre as transações do mesmo tipo com nota, a que tem mais palavras em
// comum com a nota escrita (>=3 letras, sem acentos); em empate, a mais recente. Não usa nenhum
// serviço externo — só o histórico do próprio utilizador, por isso "aprende" com o que ele já
// registou antes.
function findBestMatch(note, type, transactions) {
  const noteWords = words(note)
  if (noteWords.length === 0) return null
  let best = null
  for (const tx of transactions) {
    if (tx.type !== type || !tx.note || !tx.category_id) continue
    const shared = words(tx.note).filter((w) => noteWords.includes(w)).length
    if (shared === 0) continue
    if (!best || shared > best.shared || (shared === best.shared && tx.occurred_on > best.tx.occurred_on)) {
      best = { tx, shared }
    }
  }
  return best?.tx ?? null
}

/** Sugere uma categoria com base em transações passadas com nota semelhante. */
export function suggestCategoryId(note, type, transactions) {
  return findBestMatch(note, type, transactions)?.category_id ?? null
}

/**
 * Sugere um valor com base na transação passada mais recente com a MESMA nota ("Gasóleo" é quase
 * sempre o mesmo valor). Só parecida não chega: "Jantar" não custa o mesmo que "Jantar de anos".
 */
export function suggestAmount(note, type, transactions) {
  const wanted = normalize(note)
  if (!wanted) return null
  let latest = null
  for (const tx of transactions) {
    if (tx.type !== type || !tx.note || normalize(tx.note) !== wanted) continue
    if (!latest || tx.occurred_on > latest.occurred_on) latest = tx
  }
  return latest ? Number(latest.amount) : null
}
