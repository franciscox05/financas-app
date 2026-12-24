// Ecrãs da Sofia para "O talão" (Miguel devolve, Amigos com ele quites, Balanço) e para o episódio 1, "depois dou-te"
// (ficha do Miguel e a folha "Mais opções"). Os da Rita vêm do capture-duas.mjs.
// Só lê: as escritas são bloqueadas desde antes do login, e os saldos, dívidas e gastos são trocados aqui, no browser.
// Uso: app da `main` a correr (npx vite --port 5199 na raiz) e `node capture-talao.mjs`.
import { writeFileSync } from 'node:fs'
import { APP_URL, browser, env, login, settle } from './session.mjs'
import { MONTH } from './src/talao/timeline.ts'

const BALANCES = { Inês: 0, João: -20, Miguel: 27.5, 'Rita Ferreira': 30 }
const DEBTS = [['Uber para casa', 12.5, '2026-11-21'], ['Sushi com a malta', 15, '2026-12-09']]
// O mês do talão e as partes da Sofia nos dois jantares com amigos.
const SPENT = [...MONTH, ['Sushi com a malta', '15,00 €'], ['Jantar de aniversário', '15,00 €']]
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const friends = {}
const categories = {}
const blocked = []
const cors = { 'access-control-allow-origin': '*' }
const until = async (ready) => { while (!ready()) await new Promise((r) => setTimeout(r, 50)) }

const rows = () => SPENT.map(([name, amount], i) => {
  const income = amount.startsWith('+')
  const category = income ? 'Salário' : name === 'Reforço ETF' ? 'Investimentos' : 'Alimentação'
  return { id: id(i + 1), type: income ? 'income' : 'expense', amount: Number(amount.replace(/[+ €]/g, '').replace(',', '.')), note: name, occurred_on: '2026-12-09', occurred_time: null, created_at: '2026-12-09T10:00:00Z', account_id: null, accounts: null, group_id: null, refund_category_id: null, refund_of_transaction_id: null, category_id: categories[category], categories: { name: category } }
})
const mock = async (route) => {
  const request = route.request()
  const url = new URL(request.url())
  const table = url.pathname.split('/').pop()
  if (request.method() === 'OPTIONS') return route.fallback()
  // As funções list_* são leituras, apesar de irem por POST.
  if (!['GET', 'HEAD'].includes(request.method()) && !url.pathname.includes('/rpc/list_')) {
    blocked.push(`${request.method()} ${url.pathname}`)
    return route.abort()
  }
  const list = (json) => route.fulfill({ json, headers: { ...cors, 'content-range': `0-${Math.max(0, json.length - 1)}/${json.length}`, 'access-control-expose-headers': 'content-range' } })
  const all = async (keep) => {
    const response = await route.fetch()
    const data = await response.json()
    return route.fulfill({ response, json: Array.isArray(data) ? data.filter(keep) : data })
  }
  if (table === 'friends') return all((r) => r.name in BALANCES && (friends[r.name] = r.id))
  if (table === 'categories') return all((r) => (r.name ? (categories[r.name] = r.id) : true))
  if (table === 'friend_balances') {
    await until(() => friends.Miguel)
    return list(Object.entries(friends).map(([name, friend_id]) => ({ friend_id, balance: BALANCES[name] })))
  }
  if (table === 'ledger_entries') {
    if (request.url().includes('status.eq.pending') || !friends.Miguel || !request.url().includes(friends.Miguel)) return list([])
    return list(DEBTS.map(([note, amount, day], i) => ({ id: id(70 + i), friend_id: friends.Miguel, kind: 'paid_for_them', amount, note, occurred_on: day, due_on: null, settlement: null, transaction_id: null, created_at: `${day}T21:00:00Z`, status: 'confirmed', mirror_id: null, is_opening: false, is_forgiveness: false, hidden_from_feed: false, category_id: null, target_entry_id: null, is_loan: false })).reverse())
  }
  if (table === 'transactions') {
    await until(() => categories.Alimentação)
    const dates = url.searchParams.getAll('occurred_on')
    return list(dates.length && dates.every((d) => (d.startsWith('gte.') ? '2026-12-09' >= d.slice(4) : d.startsWith('lt.') ? '2026-12-09' < d.slice(3) : true)) ? rows() : [])
  }
  if (['movements', 'transfers', 'recurring_transactions', 'budgets'].includes(table)) return list([])
  return route.fallback()
}

const { page } = await login(env.DEMO_EMAIL, (c) => c.route('**/rest/v1/**', mock))
const marks = {}
const shot = async (name, boxes) => {
  await settle(page)
  await page.evaluate(() => document.activeElement?.blur())
  await page.waitForTimeout(200)
  await page.screenshot({ path: `public/captures/${name}.png` })
  for (const [key, locator] of Object.entries(boxes)) marks[key] = await locator.boundingBox({ timeout: 4000 })
}
const row = (name) => page.locator('a[href^="/dividas/"]', { hasText: name }).last()

await page.goto(`${APP_URL}/dividas`)
const href = await row('Miguel').getAttribute('href')
await page.goto(APP_URL + href)
const more = page.getByRole('button', { name: 'Mais opções' })
await more.waitFor()
await shot('miguel-ficha', { saldo: page.locator('section', { hasText: 'Neste momento' }).first(), mais: more })
await more.click()
const sheet = page.getByRole('dialog')
await shot('miguel-opcoes', { folha: sheet, whatsapp: sheet.getByText('WhatsApp').first().locator('xpath=ancestor::a[1]') })
await page.goto(APP_URL + href)
await page.getByRole('button', { name: /Devolveu-me/ }).click()
await shot('talao-devolveu', { paga: page.getByText('Este dinheiro paga:').locator('xpath=..') })
console.log('devolveu:', (await sheet.innerText()).replace(/\s+/g, ' ').slice(0, 260))

BALANCES.Miguel = 0
await page.goto(`${APP_URL}/dividas`)
await row('Miguel').getByText('Quites').waitFor()
await shot('amigos-quites', { amigos: page.locator('ul', { hasText: 'Miguel' }).last(), quites: row('Miguel') })
await page.goto(`${APP_URL}/balanco`)
await shot('talao-balanco', { balanco: page.getByText('Saldo do mês', { exact: true }).locator('xpath=ancestor::section[1]') })
console.log('balanço:', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 200))
console.log('amigos:', Object.keys(friends).join(', '), '| escritas bloqueadas:', blocked.join(', ') || 'nenhuma')
await browser.close()
writeFileSync('src/talao/marks.json', `${JSON.stringify(marks, null, 2)}\n`)
