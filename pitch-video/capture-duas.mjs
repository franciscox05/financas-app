// Ecrãs do vídeo "Duas versões": a mesma conta vista pela Sofia e pela Rita, antes e depois de a Rita aceitar o sushi.
// Só lê: qualquer escrita na base de dados é bloqueada e o estado do sushi vem trocado aqui, no browser.
// Uso: servidor da app a correr (npx vite --port 5199 na raiz) e `node capture-duas.mjs`.
import { writeFileSync } from 'node:fs'
import { APP_URL, RITA_EMAIL, browser, env, login, settle } from './session.mjs'

// Jantar de aniversário (30 €), devolução (15 €) e sushi (15 €): faltam 30 €. A conta demo tem mais
// movimentos (vídeo de demonstração), que não entram nesta história.
const DATES = ['2026-11-14', '2026-11-28', '2026-12-09']
const marks = {}
await Promise.all([['sofia', env.DEMO_EMAIL, 'Rita Ferreira'], ['rita', RITA_EMAIL, 'Sofia Martins']].map(async ([who, email, friend]) => {
  const blocked = []
  let sushi = 'confirmed'
  // Bloqueio posto antes do login: nem o arranque da app escreve.
  const { context, page } = await login(email, (c) => c.route('**/rest/v1/**', (route) => {
    const request = route.request()
    // As funções list_* são leituras, apesar de irem por POST.
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method()) || request.url().includes('/rpc/list_')) return route.fallback()
    blocked.push(`${request.method()} ${new URL(request.url()).pathname}`)
    return route.abort()
  }))
  await context.route('**/rest/v1/ledger_entries?**', async (route) => {
    // Depois de aceite não há pendentes: sem isto ficava um 1 vermelho no separador Amigos.
    if (sushi === 'confirmed' && route.request().url().includes('status.eq.pending')) return route.fulfill({ json: [], headers: { 'access-control-allow-origin': '*' } })
    const response = await route.fetch()
    const rows = await response.json()
    await route.fulfill({ response, json: Array.isArray(rows) ? rows.filter((r) => DATES.includes(r.occurred_on)).map((r) => (r.occurred_on === DATES[2] ? { ...r, status: sushi } : r)) : rows })
  })
  await page.goto(`${APP_URL}/dividas`)
  await settle(page, 400)
  const href = await page.locator('a[href^="/dividas/"]', { hasText: friend }).last().getAttribute('href')
  const shoot = async (name, targets) => {
    await page.goto(APP_URL + href)
    await settle(page)
    // Espaço a mais no fim, para a linha do sushi ficar à mesma altura antes e depois de aceite.
    await page.addStyleTag({ content: 'body{padding-bottom:600px!important}' })
    for (const [part, find, top, anchor = find] of targets) {
      await anchor.evaluate((el, t) => window.scrollTo(0, t === null ? 0 : window.scrollY + el.getBoundingClientRect().top - t), top)
      await page.waitForTimeout(250)
      await page.screenshot({ path: `public/captures/duas-${name}-${part}.png` })
      marks[`${name}-${part}`] = await find.boundingBox({ timeout: 4000 })
    }
    console.log(name, '|', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 700))
  }
  const card = page.locator('section', { hasText: 'Neste momento' }).first()
  const list = page.getByText('Sushi com a malta', { exact: true }).first()
  const row = page.locator('li', { hasText: 'Sushi com a malta' }).first()
  sushi = 'pending'
  await shoot(`${who}-antes`, [['lista', who === 'rita' ? page.getByRole('button', { name: 'Aceitar' }).first() : list, 330, list]])
  marks[`${who}-antes-linha`] = await row.boundingBox()
  sushi = 'confirmed'
  await shoot(who, [['saldo', card, null], ['lista', list, 330]])
  marks[`${who}-linha`] = await row.boundingBox()
  console.log(who, 'escritas bloqueadas:', blocked.join(', ') || 'nenhuma')
  await context.close()
}))
await browser.close()
writeFileSync('src/duas/marks.json', `${JSON.stringify(marks, null, 2)}\n`)
