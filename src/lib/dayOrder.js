// Ordem manual dos movimentos dentro de um dia (arrastar no Registo).
//
// A lista mostra o dia do mais recente (topo) para o mais antigo, por `sort_at`
// (vista `movements`): hora indicada > `manual_sort_at` > momento do registo.
//
// Regras:
//  - só se arrastam movimentos SEM hora (transações e transferências). Os que
//    têm hora ficam presos à hora, por isso um das 15h nunca passa para baixo
//    de um das 14h; os movimentos de amigos sem transação também ficam fixos;
//  - só dentro do mesmo dia (a data nunca muda ao arrastar).
//
// `planDayOrder` recebe as linhas do dia na NOVA ordem (topo primeiro) e
// devolve o `manual_sort_at` de cada linha móvel: valores espaçados por igual
// entre os vizinhos fixos de cima e de baixo, para a ordem ficar exatamente a
// que se vê no ecrã.

const MINUTE = 60 * 1000

export function isMovable(row) {
  return (row.source === 'transaction' || row.source === 'transfer') && !row.occurred_time
}

const ms = (iso) => new Date(iso).getTime()

export function planDayOrder(rows) {
  // Os fixos têm de continuar do maior para o menor (nunca deviam trocar, mas
  // confirma-se aqui em vez de confiar só na interface).
  const anchors = rows.filter((r) => !isMovable(r))
  for (let i = 1; i < anchors.length; i++) {
    if (ms(anchors[i].sort_at) > ms(anchors[i - 1].sort_at)) return { error: 'timed' }
  }

  const updates = []
  let segment = []
  let upper = null // sort_at (ms) do fixo acima do segmento atual

  function flush(lower) {
    const k = segment.length
    if (k === 0) return
    let values
    if (upper !== null && lower !== null) {
      const step = (upper - lower) / (k + 1)
      values = segment.map((_, i) => Math.round(upper - step * (i + 1)))
    } else if (lower !== null) {
      values = segment.map((_, i) => lower + (k - i) * MINUTE)
    } else if (upper !== null) {
      values = segment.map((_, i) => upper - (i + 1) * MINUTE)
    } else {
      const base = ms(`${segment[0].occurred_on}T12:00:00Z`)
      values = segment.map((_, i) => base + (k - i) * MINUTE)
    }
    segment.forEach((row, i) => {
      updates.push({ id: row.id, source: row.source, manual_sort_at: new Date(values[i]).toISOString() })
    })
    segment = []
  }

  for (const row of rows) {
    if (isMovable(row)) {
      segment.push(row)
    } else {
      flush(ms(row.sort_at))
      upper = ms(row.sort_at)
    }
  }
  flush(null)
  return { updates }
}

// Aplica as atualizações às linhas (para mostrar logo a nova ordem, antes de o
// servidor responder).
export function applyDayOrder(rows, updates) {
  const byId = new Map(updates.map((u) => [`${u.source}:${u.id}`, u.manual_sort_at]))
  return rows.map((r) => {
    const v = byId.get(`${r.source}:${r.id}`)
    return v ? { ...r, sort_at: v, manual_sort_at: v } : r
  })
}

// Partes do mesmo registo (mesmo group_id) andam juntas ao ordenar: no dia
// viram um só bloco, na posição da primeira parte, com `parts` (todas, pela
// ordem atual) e o total. `unbundleParts` desfaz os blocos depois de largar.
// As partes têm sempre a mesma hora (ou nenhuma), por isso o bloco é móvel ou
// fixo como um todo.
export function bundleParts(dayRows) {
  const byGroup = new Map()
  for (const r of dayRows) {
    if (r.group_id) byGroup.set(r.group_id, [...(byGroup.get(r.group_id) ?? []), r])
  }
  const seen = new Set()
  const out = []
  for (const r of dayRows) {
    const parts = r.group_id ? byGroup.get(r.group_id) : null
    if (!parts || parts.length < 2) {
      out.push(r)
      continue
    }
    if (seen.has(r.group_id)) continue
    seen.add(r.group_id)
    const cents = parts.reduce((s, p) => s + Math.round(Number(p.amount) * 100), 0)
    out.push({ ...r, amount: cents / 100, parts })
  }
  return out
}

export function unbundleParts(items) {
  return items.flatMap((item) => item.parts ?? [item])
}

// Agrupa linhas (já ordenadas) por dia, mantendo a ordem.
export function groupByDay(rows) {
  const days = []
  for (const row of rows) {
    const last = days[days.length - 1]
    if (last && last.day === row.occurred_on) last.rows.push(row)
    else days.push({ day: row.occurred_on, rows: [row] })
  }
  return days
}
