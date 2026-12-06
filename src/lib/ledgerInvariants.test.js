import test from 'node:test'
import assert from 'node:assert/strict'
import { balanceOf, entryStates, openItems, paymentCoverage } from './ledgerMath.js'
import { forgivenessByDebtDate } from './forgiveness.js'

// Gerador pseudo-aleatório com semente fixa, para o teste ser repetível.
function rng(seed) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}
const KINDS = ['paid_for_them', 'paid_for_me', 'repaid_to_me', 'repaid_to_them']
const cents = (v) => Math.round(v * 100)

function randomHistory(rand) {
  const n = 1 + Math.floor(rand() * 9)
  const out = []
  for (let i = 0; i < n; i++) {
    const kind = KINDS[Math.floor(rand() * 4)]
    out.push({
      id: `e${i}`,
      kind,
      amount: (1 + Math.floor(rand() * 5000)) / 100,
      occurred_on: `2026-${String(1 + Math.floor(rand() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rand() * 28)).padStart(2, '0')}`,
      created_at: String(i).padStart(4, '0'),
      note: `n${i}`,
      is_forgiveness: (kind === 'repaid_to_me' || kind === 'repaid_to_them') && rand() < 0.3,
      // Metade dos pagamentos escolhe uma dívida (às vezes inexistente ou do lado errado).
      target_entry_id: (kind === 'repaid_to_me' || kind === 'repaid_to_them') && rand() < 0.5 ? `e${Math.floor(rand() * 10)}` : null,
    })
  }
  return out
}

test('invariantes: o que falta pagar bate sempre com o saldo (3000 histórias)', () => {
  const rand = rng(12345)
  for (let run = 0; run < 3000; run++) {
    const h = randomHistory(rand)
    const bal = cents(balanceOf(h))
    const { owesMe, iOwe } = openItems(h)
    const sum = (l) => l.reduce((s, i) => s + cents(i.left), 0)
    assert.equal(sum(owesMe) - sum(iOwe), bal, `saldo ≠ filas (história ${run})`)

    // Estado de cada dívida: left nunca passa do total; pago + perdoado + falta = total
    for (const [id, s] of entryStates(h)) {
      const e = h.find((x) => x.id === id)
      assert.ok(cents(s.left) >= 0 && cents(s.left) <= cents(e.amount), `left fora de [0,total] (${run})`)
      assert.equal(cents(s.paid) + cents(s.forgiven) + cents(s.left), cents(e.amount), `pago+perdoado+falta ≠ total (${run})`)
      assert.equal(s.settled, cents(s.left) === 0)
    }

    // O que cada pagamento cobre nunca passa do valor do pagamento
    for (const [id, covers] of paymentCoverage(h)) {
      const e = h.find((x) => x.id === id)
      const total = covers.reduce((s, c) => s + cents(c.amount), 0)
      assert.ok(total <= cents(e.amount), `pagamento cobre mais do que vale (${run})`)
    }

    // O perdão nunca é maior do que os perdões registados, e as datas existem
    const forgiven = forgivenessByDebtDate(h)
    const registered = h.filter((e) => e.is_forgiveness).reduce((s, e) => s + cents(e.amount), 0)
    assert.equal(forgiven.reduce((s, f) => s + cents(f.amount), 0), registered, `perdão distribuído ≠ registado (${run})`)
    assert.ok(forgiven.every((f) => /^\d{4}-\d{2}-\d{2}$/.test(f.occurred_on)))
  }
})
