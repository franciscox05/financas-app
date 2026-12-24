// Browser com a app (telemóvel, retina, tema escuro) e login das utilizadoras demo.
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'

export const env = Object.fromEntries(
  readFileSync(new URL('./.env.demo', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => line.split('=')),
)
export const RITA_EMAIL = 'demo-rita@financasapp.com' // mesma password da Sofia (ver seed)
export const APP_URL = process.env.APP_URL ?? 'http://localhost:5199'
export const browser = await chromium.launch()

// `setup(context)` corre antes da primeira página: é aí que se trocam leituras e se bloqueiam escritas.
export async function login(email, setup) {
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
  await setup?.(context)
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  await page.goto(`${APP_URL}/login`)
  await page.fill('input[type=email]', email)
  await page.fill('input[type=password]', env.DEMO_PASSWORD)
  await page.click('button[type=submit]')
  await page.waitForURL(`${APP_URL}/`)
  return { context, page }
}

export const settle = async (page, ms = 1100) => {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(ms) // animações dos gráficos, folhas e do mascote
}
