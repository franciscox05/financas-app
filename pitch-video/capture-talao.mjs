// Único ecrã que o vídeo "Talão" precisa e as outras capturas não têm: Amigos com o Miguel quites.
// Só lê: qualquer escrita na base de dados é bloqueada e os saldos vêm trocados aqui, no browser.
// Uso: servidor da app a correr (npx vite --port 5199 na raiz) e `node capture-talao.mjs`.
import { APP_URL, browser, env, login, settle } from './session.mjs'

const BALANCES = { Inês: 0, João: -20, Miguel: 0, 'Rita Ferreira': 30 }

const { context, page } = await login(env.DEMO_EMAIL)
const blocked = []
await context.route('**/rest/v1/**', async (route) => {
  const request = route.request()
  // As funções list_* são leituras, apesar de irem por POST.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method()) && !request.url().includes('/rpc/list_')) {
    blocked.push(`${request.method()} ${new URL(request.url()).pathname}`)
    return route.abort()
  }
  return route.fallback()
})
const friends = {}
await context.route('**/rest/v1/friends?**', async (route) => {
  const response = await route.fetch()
  const rows = await response.json()
  // Só os quatro amigos do vídeo, mesmo que a conta demo tenha mais.
  const kept = Array.isArray(rows) ? rows.filter((r) => r.name in BALANCES) : rows
  if (Array.isArray(kept)) for (const r of kept) friends[r.name] = r.id
  await route.fulfill({ response, json: kept })
})
await context.route('**/rest/v1/friend_balances?**', async (route) => {
  const response = await route.fetch()
  while (Object.keys(friends).length === 0) await new Promise((r) => setTimeout(r, 50))
  await route.fulfill({ response, json: Object.entries(friends).map(([name, id]) => ({ friend_id: id, balance: BALANCES[name] })) })
})

await page.goto(`${APP_URL}/dividas`)
const row = page.locator('a[href^="/dividas/"]', { hasText: 'Miguel' }).last()
await row.getByText('Quites').waitFor()
await settle(page)
await page.screenshot({ path: 'public/captures/amigos-quites.png' })
const box = await row.boundingBox()
console.log('captura amigos-quites', JSON.stringify(box), 'amigos:', Object.keys(friends).join(', '), 'escritas bloqueadas:', blocked.join(', ') || 'nenhuma')
await browser.close()
