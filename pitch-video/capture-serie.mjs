// Ecrãs dos episódios 2 e 3 de "Tens um amigo assim", na conta demo da Sofia.
// Só lê: qualquer escrita na base de dados é bloqueada; os cinco cafés do João são postos aqui, no browser.
// Uso: servidor da app a correr (npx vite --port 5199 na raiz) e `node capture-serie.mjs`.
import { writeFileSync } from 'node:fs'
import { APP_URL, browser, env, login, settle } from './session.mjs'

const COFFEES = ['2026-12-01', '2026-12-03', '2026-12-07', '2026-12-10', '2026-12-14']
const marks = {}
const blocked = []
// Bloqueio posto antes do login: nem o arranque da app escreve.
const { context, page } = await login(env.DEMO_EMAIL, (c) => c.route('**/rest/v1/**', (route) => {
  const request = route.request()
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method()) || request.url().includes('/rpc/list_')) return route.fallback()
  blocked.push(`${request.method()} ${new URL(request.url()).pathname}`)
  return route.abort()
}))
const shot = async (name, targets) => {
  await settle(page)
  await page.evaluate(() => document.activeElement?.blur())
  await page.waitForTimeout(150)
  await page.screenshot({ path: `public/captures/${name}.png` })
  for (const [key, locator] of Object.entries(targets)) marks[`${name}-${key}`] = await locator.first().boundingBox({ timeout: 4000 })
}
const scrollTo = (locator, top) => locator.first().evaluate((el, t) => window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - t), top)

// --- Episódio 3: a conta de 72 € por igual e depois em partes --------------------------------------------
{
  await page.goto(APP_URL)
  await settle(page, 400)
  const picks = page.locator('select[aria-label^="Categoria ou pessoa da parte"]')
  const amounts = page.locator('input[aria-label^="Valor da parte"]')
  const notes = page.getByPlaceholder('O que foi')
  await page.locator('#qe-type').getByRole('button', { name: 'Gasto' }).click()
  await page.locator('#qe-amount').fill('72')
  await page.locator('#qe-note').fill('Jantar')
  await page.locator('#qe-category').selectOption({ label: 'Alimentação' })
  await page.locator('#qe-account').selectOption({ label: 'Conta à Ordem' })
  await page.getByRole('button', { name: 'Hoje', exact: true }).click()
  await page.getByRole('button', { name: 'Dividir em partes' }).click()
  await picks.nth(1).waitFor()
  for (const [i, name] of ['Rita Ferreira', 'João', 'Miguel'].entries()) {
    if (i > 0) await page.getByRole('button', { name: 'Adicionar parte' }).click()
    await picks.nth(i + 1).selectOption({ label: name })
  }
  for (const [i, note] of ['Sushi', 'Vinho', 'Sobremesa', 'Água'].entries()) await notes.nth(i).fill(note)
  await page.getByRole('button', { name: 'Dividir por igual' }).click()
  const list = page.locator('ol').filter({ has: amounts.first() })
  await scrollTo(list, 100)
  await shot('agua-igual', { ultima: amounts.nth(3) })
  for (const [i, value] of ['24', '26', '20', '2'].entries()) await amounts.nth(i).fill(value)
  await scrollTo(list, 100)
  await shot('agua-partes', { lista: list, ultima: amounts.nth(3), certo: page.getByText(/Bate certo com/) })
  console.log('partes', await list.innerText().then((t) => t.replace(/\s+/g, ' ').slice(0, 200)))
}

// --- Episódio 2: cinco cafés pagos ao João -------------------------------------------------------------------
{
  await page.goto(`${APP_URL}/dividas`)
  await settle(page, 400)
  const href = await page.locator('a[href^="/dividas/"]', { hasText: 'João' }).last().getAttribute('href')
  const friend = href.split('/').pop()
  let count = 5
  let template
  await context.route('**/rest/v1/ledger_entries?**', async (route) => {
    const response = await route.fetch()
    const rows = await response.json()
    if (!Array.isArray(rows)) return route.fulfill({ response })
    if (route.request().url().includes('status.eq.pending')) return route.fulfill({ response, json: [] })
    template ??= rows[0]
    const coffees = COFFEES.slice(0, count).map((day, i) => ({ ...template, id: `00000000-0000-4000-8000-00000000000${i}`, friend_id: friend, kind: 'paid_for_them', amount: 1, note: 'Café', occurred_on: day, due_on: null, transaction_id: null, counterpart_id: null, status: 'confirmed', created_at: `${day}T09:00:00Z` }))
    await route.fulfill({ response, json: coffees.reverse() })
  })
  const card = page.locator('section', { hasText: 'Neste momento' })
  for (count = 1; count <= 5; count++) {
    await page.goto(APP_URL + href)
    await settle(page, 300)
    await scrollTo(card, 330)
    await shot(`trocos-${count}`, { saldo: card })
  }
  count = 5
  await page.addStyleTag({ content: 'body{padding-bottom:600px!important}' })
  await scrollTo(page.getByText('Café', { exact: true }), 200)
  await shot('trocos-lista', { primeiro: page.locator('li', { hasText: 'Café' }), segundo: page.locator('li', { hasText: 'Café' }).nth(1) })
  console.log('joão', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 700))
  console.log(Object.keys(template).join(' '))
}
console.log('escritas bloqueadas:', blocked.join(', ') || 'nenhuma')
await browser.close()
writeFileSync('src/serie-marks.json', `${JSON.stringify(marks, null, 2)}\n`)
