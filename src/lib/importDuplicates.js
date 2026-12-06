import { normalize } from './categorySuggest.js'

// Importar extrato: que linhas do banco parecem já estar registadas na app.
//  - 'same': mesmo dia, tipo, valor e nota (nota normalizada);
//  - 'likely': mesmo dia, tipo e valor, mas nota diferente (ex. escreveste
//    "Café" e o banco diz "PAG CAFE CENTRAL").
// Um registo da app só "cobre" uma linha do banco: dois cafés de 0,65 € no
// extrato com um só registado dão um aviso e não dois. Um registo dividido em
// partes conta pelo total do grupo (é o que aparece no banco).
// `existing`: transações do período (com group_id quando divididas).
// `rows`: linhas do extrato { occurredOn, amount, type, note, invalid }.
// Devolve um array paralelo a `rows` com { level, match } (match = a nota do
// registo encontrado, para mostrar).
export function findDuplicates(existing, rows) {
  const cents = (v) => Math.round(Number(v) * 100)

  // Um "candidato" por registo (ou por grupo de partes).
  const groups = new Map()
  const candidates = []
  for (const t of existing) {
    if (t.group_id) {
      const g = groups.get(t.group_id)
      if (g) {
        g.cents += cents(t.amount)
        g.notes.push(t.note || '')
      } else {
        const c = { day: t.occurred_on, type: t.type, cents: cents(t.amount), notes: [t.note || ''], used: false }
        groups.set(t.group_id, c)
        candidates.push(c)
      }
    } else {
      candidates.push({ day: t.occurred_on, type: t.type, cents: cents(t.amount), notes: [t.note || ''], used: false })
    }
  }

  const out = rows.map(() => ({ level: null, match: null }))
  const take = (row, sameNote) => {
    const c = candidates.find(
      (x) =>
        !x.used &&
        x.day === row.occurredOn &&
        x.cents === cents(row.amount) &&
        (!x.type || !row.type || x.type === row.type) &&
        (!sameNote || x.notes.some((n) => normalize(n) === normalize(row.note || ''))),
    )
    if (c) c.used = true
    return c
  }

  // Primeiro as iguais (nota incluída), depois as de nota diferente, para uma
  // igual não ser "gasta" por uma parecida.
  rows.forEach((row, i) => {
    if (row.invalid) return
    const c = take(row, true)
    if (c) out[i] = { level: 'same', match: c.notes[0] || null }
  })
  rows.forEach((row, i) => {
    if (row.invalid || out[i].level) return
    const c = take(row, false)
    if (c) out[i] = { level: 'likely', match: c.notes[0] || null }
  })
  // Um só movimento do banco que está registado em DOIS na app, no mesmo dia: por exemplo uma
  // devolução com oferta (22,97 € de devolução + 2,03 € de ganho = os 25 € que o banco mostra).
  // Só soma pares e conta como "parece já registado".
  rows.forEach((row, i) => {
    if (row.invalid || out[i].level) return
    const want = cents(row.amount)
    const pool = candidates.filter(
      (x) => !x.used && x.day === row.occurredOn && (!x.type || !row.type || x.type === row.type),
    )
    for (let a = 0; a < pool.length; a++) {
      for (let b = a + 1; b < pool.length; b++) {
        if (pool[a].cents + pool[b].cents === want) {
          pool[a].used = true
          pool[b].used = true
          out[i] = { level: 'likely', match: [pool[a].notes[0], pool[b].notes[0]].filter(Boolean).join(' + ') || null }
          return
        }
      }
    }
  })
  return out
}
