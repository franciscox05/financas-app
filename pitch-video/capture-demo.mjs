// Demo passo a passo: usa a app de verdade com as contas demo e guarda um ecrã por passo
// (escrever, tocar, esperar a resposta), com a posição de cada toque.
// Uso: servidor da app a correr e depois `node capture-demo.mjs`.
// ESCREVE nas contas demo (um gasto dividido, uma aceitação, uma devolução).
// Correr o seed-demo.sql repõe tudo.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { APP_URL, RITA_EMAIL, browser, env, login, settle } from './session.mjs'

const OUT = 'public/demo'
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
const steps = []
const NOTE = 'Pizza de sábado'

const recorder = (page, who) => {
  let chapter
  // hold: segundos no ecrã. fade: transição suave (ecrã novo); sem fade é corte (escrever).
  const frame = async (hold, { fade = true, wait = 700 } = {}) => {
    if (wait) await settle(page, wait)
    const src = `demo/${String(steps.length).padStart(3, '0')}.png`
    await page.screenshot({ path: `public/${src}` })
    steps.push({ src, who, chapter, hold, fade })
  }
  // Marca o toque no último ecrã gravado e só depois toca.
  const tap = async (locator) => {
    const box = await locator.boundingBox()
    if (!box) throw new Error('sem posição para tocar')
    // Centro e caixa do alvo: o efeito de toque contorna o botão em vez de o tapar.
    steps.at(-1).tap = {
      x: Math.round(box.x + box.width / 2),
      y: Math.round(box.y + box.height / 2),
      w: Math.round(box.width),
      h: Math.round(box.height),
    }
    await locator.click()
  }
  const type = async (locator, text, chunk = 1) => {
    await tap(locator)
    await frame(0.35, { fade: false, wait: 150 })
    for (let i = 0; i < text.length; i += chunk) {
      await locator.pressSequentially(text.slice(i, i + chunk))
      await frame(0.13, { fade: false, wait: 0 })
    }
    await frame(0.7, { fade: false, wait: 200 })
  }
  const scrollTo = (locator, top) =>
    locator.evaluate((el, t) => {
      if (el.closest('[role=dialog]')) el.scrollIntoView({ block: 'center' })
      else window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - t)
    }, top)
  const go = async (path) => {
    await page.goto(`${APP_URL}${path}`)
    await settle(page, 600)
  }
  return { frame, tap, type, scrollTo, go, chapter: (id) => (chapter = id) }
}

const sofia = await login(env.DEMO_EMAIL)
const rita = await login(RITA_EMAIL)
const S = recorder(sofia.page, 'Sofia')
const R = recorder(rita.page, 'Rita')
const button = (page, name, exact = false) => page.getByRole('button', { name, exact }).first()
const friend = (page, name) => page.locator('a[href^="/dividas/"]', { hasText: name }).last()
const tab = (page, path) => page.locator(`nav a[href="${path}"]`).last()

// 1. Registar o gasto
let p = sofia.page
await S.go('/')
S.chapter('registar')
await S.frame(2.4)
// O formulário está abaixo da dobra: sobe primeiro, para o toque cair dentro do ecrã.
await S.scrollTo(p.locator('#quick-entry-amount'), 330)
await S.frame(1)
await S.type(p.locator('#quick-entry-amount'), '48')
await S.type(p.getByPlaceholder('Ex: supermercado'), NOTE, 2)

// 2. Dividir com amigos: em partes, a primeira é a da Sofia e herda a categoria.
S.chapter('dividir')
const category = p.locator('select', { has: p.locator('option', { hasText: 'Alimentação' }) }).first()
await S.tap(category)
await category.selectOption({ label: 'Alimentação' })
await S.frame(1)
await S.tap(button(p, 'Dividir em partes'))
const picks = p.locator('select[aria-label^="Categoria ou pessoa da parte"]')
await picks.nth(1).waitFor()
const parts = p.locator('ol').filter({ has: p.locator('input[aria-label^="Valor da parte"]') })
// Cada parte precisa de descrição para gravar; escreve-se sem gravar cada letra.
const partNotes = p.getByPlaceholder('O que foi')
await partNotes.first().fill('Pizza')
await S.scrollTo(parts, 120)
await S.frame(1.6)
for (const [i, name] of ['Rita Ferreira', 'João', 'Miguel'].entries()) {
  if (i > 0) {
    await S.tap(button(p, 'Adicionar parte'))
    await S.scrollTo(parts, 120)
    await S.frame(0.5, { wait: 250 })
  }
  await S.tap(picks.nth(i + 1))
  await picks.nth(i + 1).selectOption({ label: name })
  await partNotes.nth(i + 1).fill('Pizza')
  await S.frame(0.9, { wait: 300 })
}
const equal = button(p, 'Dividir por igual')
await S.scrollTo(equal, 600)
await S.frame(0.8)
await S.tap(equal)
await S.frame(2.8)
const submit = button(p, 'Registar', true)
await S.scrollTo(submit, 560)
await S.frame(1.2)
await S.tap(submit)
await p.waitForTimeout(900)
await S.frame(2.2)
await p.getByText(/em \d partes/).waitFor({ state: 'hidden' })
const entry = p.getByText(NOTE).first()
await entry.waitFor()
await S.scrollTo(entry, 300)
await S.frame(2.8)

// 3. A Rita confirma
p = rita.page
await R.go('/dividas')
R.chapter('confirmar')
await R.frame(3)
await R.tap(friend(p, 'Sofia Martins'))
// Do lado da Rita aparece a descrição da parte dela, não o nome do registo.
const pizza = p.getByText('Pizza', { exact: true }).first()
await pizza.waitFor()
await settle(p, 500)
await R.scrollTo(pizza, 330)
await R.frame(3)
const y = await p.evaluate(() => window.scrollY)
await R.tap(button(p, 'Aceitar'))
await p.getByText('Movimento aceite.').waitFor()
await p.waitForTimeout(600)
await p.evaluate((top) => window.scrollTo(0, top), y)
await R.frame(1.6, { wait: 500 })
await p.getByText('Movimento aceite.').waitFor({ state: 'hidden' })
await p.evaluate((top) => window.scrollTo(0, top), y)
await R.frame(1.4)
// Depois de aceitar, a Rita escolhe a categoria do gasto (senão fica "Sem categoria").
const ritaCategory = p.locator('select', { has: p.locator('option', { hasText: 'Alimentação' }) }).first()
await R.tap(ritaCategory)
await ritaCategory.selectOption({ label: 'Alimentação' })
await R.frame(2.4, { wait: 900 })

// 4. Quando devolvem
p = sofia.page
await S.go('/dividas')
S.chapter('receber')
await S.frame(3)
await S.tap(friend(p, 'Miguel'))
const repaid = button(p, /Devolveu-me/)
await repaid.waitFor()
await settle(p, 500)
await S.scrollTo(repaid, 540)
await S.frame(2.4)
await S.tap(repaid)
const covers = p.getByText('Este dinheiro paga:')
await covers.waitFor()
await S.frame(3.6)
const note = p.locator('[role=dialog] input[type=text]:not(#repayment-amount)').first()
await S.scrollTo(note, 0)
await S.frame(1)
await S.type(note, 'MB Way', 2)
const save = p.locator('[role=dialog] button[type=submit]')
await S.scrollTo(save, 0)
await S.frame(1.2)
await S.tap(save)
await save.waitFor({ state: 'detached' })
const quits = p.getByText('Estão quites').first()
await quits.waitFor()
await S.scrollTo(quits, 360)
await S.frame(1.4)
await p.getByText('Devolução guardada.').waitFor({ state: 'hidden' })
await S.frame(2.4)

// 5. Reembolso de uma compra: desce o gasto da categoria em vez de contar como ganho.
await S.go('/')
S.chapter('reembolso')
await S.frame(1.8)
await S.scrollTo(p.locator('#quick-entry-amount'), 330)
await S.frame(0.8)
await S.tap(button(p, 'Ganho', true))
await S.frame(1)
const refundToggle = button(p, 'É o reembolso de uma compra?')
await S.tap(refundToggle)
const refundCategory = p.locator('select', { has: p.locator('option', { hasText: 'Escolhe a categoria da compra' }) })
await refundCategory.waitFor()
await S.frame(0.8)
// O valor vai primeiro: escolher a compra só preenche o valor se estiver vazio.
await S.type(p.locator('#quick-entry-amount'), '8.5')
await S.type(p.getByPlaceholder('Ex: supermercado'), 'Devolução Lidl', 2)
await S.tap(refundCategory)
await refundCategory.selectOption({ label: 'Alimentação' })
const refundPurchase = p.locator('select', { has: p.locator('option', { hasText: 'Não escolher uma compra' }) })
await refundPurchase.waitFor()
await S.frame(1.2)
await S.tap(refundPurchase)
await refundPurchase.selectOption(await refundPurchase.locator('option', { hasText: 'Lidl' }).first().getAttribute('value'))
await S.frame(1.8)
const refundSubmit = button(p, 'Registar', true)
await S.scrollTo(refundSubmit, 560)
await S.frame(1)
await S.tap(refundSubmit)
await p.getByText(/Ganho de .* registado/).waitFor()
await S.frame(2.4, { wait: 900 })
await p.getByText(/Ganho de .* registado/).waitFor({ state: 'hidden' })

// 6. O mês e o património
S.chapter('balanco')
await S.tap(tab(p, '/balanco'))
await p.waitForURL(/balanco/)
await p.evaluate(() => window.scrollTo(0, 0))
await S.frame(3.6, { wait: 1300 })
await p.evaluate(() => window.scrollTo(0, 520))
await S.frame(3.2)
S.chapter('patrimonio')
await S.tap(tab(p, '/patrimonio'))
await p.waitForURL(/patrimonio/)
await p.evaluate(() => window.scrollTo(0, 0))
await S.frame(3.4, { wait: 1300 })
await S.tap(button(p, 'Esconder valores'))
await S.frame(3)
await button(p, 'Mostrar valores').click()

await browser.close()
writeFileSync('src/demo-steps.json', `${JSON.stringify(steps, null, 1)}\n`)
console.log('passos', steps.length, 'segundos', steps.reduce((t, s) => t + s.hold, 0).toFixed(1))
