// Capturas da app (modo telemóvel, retina, tema escuro, o que usamos) com as utilizadoras demo.
// Uso: servidor da app a correr (npx vite --port 5199 na raiz) e depois `npm run capture`.
// Guarda também src/marks.json com a posição (px CSS) dos botões e blocos que o vídeo
// destaca, para os toques e os zooms baterem certo sem adivinhar coordenadas.
// Atenção: no fim a Rita ACEITA o sushi (muda a BD). Correr o seed-demo.sql antes de
// voltar a capturar. Opcional: APP_URL=..., SOFIA_ONLY=1 (só os ecrãs da Sofia, sem mexer
// na Rita; as posições dela em marks.json mantêm-se).
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const env = Object.fromEntries(
  readFileSync(new URL('./.env.demo', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => line.split('=')),
)
const RITA_EMAIL = 'demo-rita@financasapp.com' // mesma password da Sofia (ver seed)
const APP_URL = process.env.APP_URL ?? 'http://localhost:5199'
const OUT = 'public/captures'
mkdirSync(OUT, { recursive: true })
const marks = existsSync('src/marks.json') ? JSON.parse(readFileSync('src/marks.json', 'utf8')) : {}

const browser = await chromium.launch()

async function login(email) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    colorScheme: 'dark', // o tema da app segue o do sistema (contas demo sem preferência)
    locale: 'pt-PT',
    timezoneId: 'Europe/Lisbon',
    serviceWorkers: 'block',
  })
  // O browser headless não tem push: simula uma subscrição ativa para o sino
  // aparecer ligado (o estado real da app não é tocado).
  await context.grantPermissions(['notifications'], { origin: APP_URL })
  await context.addInitScript(() => {
    const fakeRegistration = { pushManager: { getSubscription: async () => ({ endpoint: 'demo' }) } }
    Object.defineProperty(Notification, 'permission', { get: () => 'granted' })
    if (window.ServiceWorkerContainer) {
      Object.defineProperty(ServiceWorkerContainer.prototype, 'ready', {
        get: () => Promise.resolve(fakeRegistration),
      })
    }
  })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  await page.goto(`${APP_URL}/login`)
  await page.fill('input[type=email]', email)
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${APP_URL}/`)
  return { context, page }
}

const settle = async (page, ms = 1100) => {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(ms) // animações dos gráficos, folhas e do mascote
}
const shotOf = (page) => async (name, targets = {}) => {
  await settle(page)
  // Tira o foco do campo para não sair o anel azul nem o cursor.
  await page.evaluate(() => document.activeElement?.blur())
  await page.waitForTimeout(150)
  for (const [key, locator] of Object.entries(targets)) {
    const box = await locator.first().boundingBox()
    if (!box) throw new Error(`sem posição: ${name}.${key}`)
    ;(marks[name] ??= {})[key] = Object.fromEntries(Object.entries(box).map(([k, v]) => [k, Math.round(v)]))
  }
  await page.screenshot({ path: `${OUT}/${name}.png` })
  console.log('captura', name)
}
const goOf = (page) => async (path) => {
  await page.goto(`${APP_URL}${path}`)
  await settle(page, 400)
}
// Põe o elemento a `top` px do topo do ecrã (a barra de baixo não o tapa).
const scrollTo = (locator, top) =>
  locator.first().evaluate((el, t) => {
    const sheet = el.closest('[role=dialog]')
    if (sheet) el.scrollIntoView({ block: 'center' })
    else window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - t)
  }, top)
const friendHref = (page, name) =>
  page.locator('a[href^="/dividas/"]', { hasText: name }).last().getAttribute('href')
const button = (page, name) => page.getByRole('button', { name })

// --- Sofia ---------------------------------------------------------------------
{
  const { context, page } = await login(env.DEMO_EMAIL)
  const shot = shotOf(page)
  const go = goOf(page)

  await go('/')
  await shot('registo')

  // Registo rápido: sushi de 60 € dividido com 3 amigos, antes e depois de "Dividir por igual".
  await page.locator('#quick-entry-amount').fill('60')
  await page.getByPlaceholder('Ex: supermercado').fill('Sushi com a malta')
  await button(page, 'Dividir com amigos?').click()
  const pickers = page.locator('select:has(option[value="__new__"])')
  await pickers.first().waitFor()
  for (const [i, name] of ['Rita Ferreira', 'João', 'Miguel'].entries()) {
    if (i > 0) await button(page, 'Adicionar pessoa').click()
    await pickers.nth(i).selectOption({ label: name })
  }
  // Escolher um amigo troca a categoria para "Empréstimos": repõe Alimentação.
  await page
    .locator('select', { has: page.locator('option', { hasText: 'Alimentação' }) })
    .first()
    .selectOption({ label: 'Alimentação' })
  await scrollTo(page.locator('#quick-entry-amount'), 200)
  const splitTargets = {
    amount: page.locator('#quick-entry-amount'),
    equal: button(page, 'Dividir por igual'),
    firstFriend: pickers.first(),
    lastFriend: pickers.nth(2),
  }
  await shot('dividir', splitTargets)
  await button(page, 'Dividir por igual').click()
  await shot('dividir-igual', splitTargets)

  // Dividir em partes: uma compra, duas categorias, uma parte é da Inês.
  await go('/')
  await page.locator('#quick-entry-amount').fill('42.30')
  await page.getByPlaceholder('Ex: supermercado').fill('Continente')
  await button(page, 'Dividir em partes').click()
  const amounts = page.locator('input[aria-label^="Valor da parte"]')
  // Campo numérico: seleciona tudo e escreve com vírgula, como no teclado do telemóvel.
  await amounts.first().click()
  await page.keyboard.press('Control+a')
  await amounts.first().pressSequentially('30,30')
  await button(page, 'Adicionar parte').click()
  const names = page.getByPlaceholder('O que foi')
  await names.nth(0).fill('Mercearia')
  await names.nth(1).fill('Ração do cão')
  const catSelects = page.locator('select:has(optgroup)')
  await catSelects.nth(1).selectOption({ label: 'Inês' })
  await scrollTo(amounts.first(), 300)
  await shot('partes', { first: amounts.first(), second: amounts.nth(1), person: catSelects.nth(1), ok: page.getByText(/Bate certo com/) })

  // Quando devolvem: o Miguel paga tudo e a app diz o que fica pago.
  await go('/dividas')
  const miguelHref = await friendHref(page, 'Miguel')
  await shot('amigos', { miguel: page.locator('a[href^="/dividas/"]', { hasText: 'Miguel' }).last() })
  await go(miguelHref)
  await scrollTo(button(page, /Devolveu-me/), 560) // senão fica por baixo da barra
  await shot('miguel', { repaid: button(page, /Devolveu-me/) })
  await button(page, /Devolveu-me/).click()
  const covers = page.getByText('Este dinheiro paga:')
  await covers.waitFor()
  await settle(page, 600)
  await shot('devolveu', { covers, amount: page.locator('#repayment-amount') })

  // Amigos: conta-corrente com a Rita (sushi à espera dela).
  await go('/dividas')
  const ritaHref = await friendHref(page, 'Rita Ferreira')
  await go(ritaHref)
  await shot('amigo-rita')

  await go('/balanco')
  await shot('balanco')

  await go('/patrimonio')
  await shot('patrimonio', { eye: button(page, 'Esconder valores') })
  await button(page, 'Esconder valores').click()
  await shot('patrimonio-privado')
  await button(page, 'Mostrar valores').click()

  // Tema: o interruptor das Definições passa a app inteira para claro (e volta).
  await go('/definicoes')
  const darkSwitch = page.getByRole('switch', { name: 'Modo escuro' })
  await shot('tema-escuro', { toggle: darkSwitch })
  await darkSwitch.click()
  await shot('tema-claro')
  await darkSwitch.click()
  await settle(page, 600)

  await context.close()
}

// --- Rita: recebe o pedido e aceita -------------------------------------------------
if (!process.env.SOFIA_ONLY) {
  const { context, page } = await login(RITA_EMAIL)
  const shot = shotOf(page)
  const go = goOf(page)

  await go('/dividas')
  await shot('rita-amigos')
  await go(await friendHref(page, 'Sofia Martins'))
  const sushi = page.getByText('Sushi com a malta', { exact: true })
  await scrollTo(sushi, 330)
  const y = await page.evaluate(() => window.scrollY)
  const accept = button(page, 'Aceitar').first()
  await shot('rita-sofia', { sushi, accept })
  if (process.env.NO_ACCEPT) {
    await context.close()
  } else {
    await accept.click()
    await page.getByText('Movimento aceite.').waitFor()
    await page.waitForTimeout(1200) // deixa o aviso assentar e o saldo atualizar
    await page.evaluate((top) => window.scrollTo(0, top), y)
    await shot('rita-sofia-aceite')
    await context.close()
  }
}

await browser.close()
writeFileSync('src/marks.json', `${JSON.stringify(marks, null, 2)}\n`)
