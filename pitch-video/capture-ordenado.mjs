// Ecrãs do vídeo "Para onde foi o ordenado?", na conta demo da Sofia.
// O mês é inventado (src/ordenado/mes.ts) e só existe aqui, no browser: as leituras são trocadas e as
// escritas nunca chegam à base de dados.
// Uso: app da `main` a correr (npx vite --port 5199 na raiz) e `node capture-ordenado.mjs`.
import { writeFileSync } from 'node:fs'
import { APP_URL, browser, env, login, settle } from './session.mjs'
import { COFFEE, LIMIT, MONTH, OLD_COFFEE } from './src/ordenado/mes.ts'

const marks = {}
const blocked = []
const answered = []
let categories = []
let accounts = []
let budgets = []
let recurring = []
let withCoffee = true
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const idOf = (list, name) => {
  const row = list.find((c) => c.name === name)
  if (!row) throw new Error(`não existe na conta demo: ${name}`)
  return row.id
}
const rows = () =>
  MONTH.filter((m) => withCoffee || m.name !== COFFEE.name).map((m, i) => ({
    id: id(i + 1), type: m.type ?? 'expense', amount: m.amount, note: m.name, occurred_on: m.day, occurred_time: null, created_at: `${m.day}T10:00:00Z`,
    account_id: idOf(accounts, 'Conta à Ordem'), accounts: { name: 'Conta à Ordem' }, group_id: null, refund_category_id: null, refund_of_transaction_id: null,
    category_id: m.category ? idOf(categories, m.category) : null, categories: m.category ? { name: m.category } : null,
  }))
const movement = (r) => ({ ...r, source: 'transaction', account_name: r.accounts.name, category_name: r.categories?.name ?? null, counts_as_expense: false, friend_id: null, friend_name: null, ledger_status: null, ledger_kind: null, counter_account_id: null, counter_account_name: null })

const mock = async (route) => {
  const request = route.request()
  const url = new URL(request.url())
  const table = url.pathname.split('/').pop()
  const list = (data, total = data.length) => route.fulfill({ status: 200, headers: { 'content-range': `0-${Math.max(0, data.length - 1)}/${total}`, 'access-control-expose-headers': 'content-range', 'access-control-allow-origin': '*' }, json: data })
  if (request.method() === 'OPTIONS') return route.fallback()
  if (request.method() === 'POST' && table === 'transactions') {
    answered.push('POST transactions')
    return route.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*' }, json: rows().find((r) => r.note === COFFEE.name) })
  }
  if (!['GET', 'HEAD'].includes(request.method()) && !url.pathname.includes('/rpc/list_')) {
    blocked.push(`${request.method()} ${url.pathname}`)
    return route.abort()
  }
  if (table === 'categories' || table === 'accounts') {
    const response = await route.fetch()
    const data = await response.json()
    if (Array.isArray(data) && data[0]?.name) {
      if (table === 'categories') categories = data
      else accounts = data
    }
    return route.fulfill({ response, json: data })
  }
  // Os movimentos levam os ids das contas e categorias: espera que a app os leia.
  while (['transactions', 'movements'].includes(table) && !(categories.length && accounts.length)) await new Promise((done) => setTimeout(done, 50))
  const dates = url.searchParams.getAll('occurred_on')
  const inside = (r) => dates.every((d) => (d.startsWith('gte.') ? r.occurred_on >= d.slice(4) : d.startsWith('lt.') ? r.occurred_on < d.slice(3) : true))
  if (table === 'transactions') return list(dates.length ? rows().filter(inside) : [])
  if (table === 'movements') {
    if (!url.searchParams.has('search_text')) return list(rows().filter(inside).map(movement).reverse())
    const found = { ...rows()[1], id: id(99), amount: OLD_COFFEE.amount, note: OLD_COFFEE.name, occurred_on: OLD_COFFEE.day, category_id: idOf(categories, 'Alimentação'), categories: { name: 'Alimentação' } }
    return list([found].filter(inside).map(movement))
  }
  if (table === 'budgets') return list(budgets)
  if (table === 'recurring_transactions') return list(recurring)
  if (['ledger_entries', 'transfers'].includes(table)) return list([])
  return route.fallback()
}

const { page } = await login(env.DEMO_EMAIL, (c) => c.route('**/rest/v1/**', mock))
const wait = async (ms = 500) => settle(page, ms)
const shot = async (name, boxes = {}) => {
  await page.evaluate(() => document.activeElement?.blur())
  await page.waitForTimeout(200)
  await page.screenshot({ path: `public/captures/ordenado-${name}.png` })
  for (const [key, locator] of Object.entries(boxes)) marks[key] = await locator.first().boundingBox({ timeout: 4000 })
}
const open = async (path) => {
  await page.goto(APP_URL + path)
  await wait()
}
const scrollTo = (locator, top) => locator.first().evaluate((el, t) => window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - t), top)

// --- Registo: vazio, preenchido e registado ------------------------------------------------------------------
withCoffee = false
await open('/')
const form = page.locator('form[data-draft]')
await shot('registo-vazio', { form })
await page.locator('#qe-type').getByText('Gasto', { exact: true }).click()
await page.locator('#qe-amount').fill(COFFEE.amount.toFixed(2).replace('.', ','))
await page.locator('#qe-note').fill(COFFEE.name)
await page.locator('#qe-category').selectOption({ label: COFFEE.category })
await page.locator('#qe-account').selectOption({ label: 'Conta à Ordem' })
await form.getByText('Hoje', { exact: true }).click()
await page.waitForTimeout(400)
await shot('registo-cheio', { registar: form.locator('button[type=submit]') })
withCoffee = true
await form.locator('button[type=submit]').click()
await page.waitForTimeout(900)
await shot('registado')

// --- Recorrentes: a renda por lançar ----------------------------------------------------------------------------
const rent = MONTH.find((m) => m.name === 'Renda do quarto')
recurring = [{ id: id(50), type: 'expense', amount: rent.amount, note: rent.name, day_of_month: 1, active: true, last_generated_month: null, created_at: '2026-10-01T10:00:00Z', account_id: idOf(accounts, 'Conta à Ordem'), accounts: { name: 'Conta à Ordem' }, category_id: idOf(categories, rent.category), categories: { name: rent.category } }]
await open('/')
const due = page.locator('section', { hasText: 'Renda do quarto' }).first()
await scrollTo(due, 200)
await shot('recorrente', { recorrente: due, lancar: page.getByRole('button', { name: 'Lançar', exact: true }) })
recurring = []

// --- Orçamentos: sem limite e com limite ------------------------------------------------------------------------
const food = page.locator('li', { hasText: LIMIT.category })
await open('/gestao/orcamentos')
await shot('sem-limite', { semLimite: food })
budgets = [{ id: id(60), category_id: idOf(categories, LIMIT.category), amount: LIMIT.amount }]
await open('/gestao/orcamentos')
await shot('limite', { limite: food })
budgets = []

// --- Pesquisa em todo o histórico ----------------------------------------------------------------------------------
await open('/')
const search = page.getByPlaceholder(/Pesquisar/)
await scrollTo(search, 120)
await shot('pesquisa-vazia', { campo: search })
await search.fill('café')
await scrollTo(search, 120)
await shot('pesquisa-cafe')
await search.fill('café maio')
await wait(900)
await scrollTo(search, 120)
await shot('pesquisa', { campoCheio: search, resultado: page.getByText(OLD_COFFEE.name, { exact: true }), quantos: page.getByText(/encontrado/) })

// --- Balanço ---------------------------------------------------------------------------------------------------------
await open('/balanco')
const total = page.getByText('Total', { exact: true })
await scrollTo(page.getByText('Por categoria'), 110)
await shot('categorias', { titulo: page.getByText('Por categoria'), total, ...Object.fromEntries([...new Set(MONTH.filter((m) => !m.type).map((m) => m.category))].map((c) => [`cat-${c}`, page.locator('main').getByText(c, { exact: true })])) })
console.log((await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 900))

console.log('bloqueadas:', blocked.join(', ') || 'nenhuma', '| respondidas aqui:', answered.join(', ') || 'nenhuma')
await browser.close()
writeFileSync('src/ordenado/marks.json', `${JSON.stringify(marks, null, 2)}\n`)
