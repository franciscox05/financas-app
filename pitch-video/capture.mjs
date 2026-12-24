// Capturas da app (modo telemóvel, retina, tema escuro, o que usamos) com as utilizadoras demo.
// Uso: servidor da app a correr (npx vite --port 5199 na raiz) e depois `npm run capture`.
// Guarda também src/marks.json com a posição (px CSS) dos botões e blocos que o vídeo
// destaca, para os toques e os zooms baterem certo sem adivinhar coordenadas.
// Atenção: no fim a Rita ACEITA o sushi (muda a BD). Correr o seed-demo.sql antes de
// voltar a capturar. Opcional: APP_URL=..., SOFIA_ONLY=1 (só os ecrãs da Sofia, sem mexer
// na Rita; as posições dela em marks.json mantêm-se).
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { APP_URL, RITA_EMAIL, browser, env, login, settle } from './session.mjs'

const OUT = 'public/captures'
mkdirSync(OUT, { recursive: true })
const marks = existsSync('src/marks.json') ? JSON.parse(readFileSync('src/marks.json', 'utf8')) : {}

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

  // Registo rápido: sushi de 60 € em partes (a da Sofia e uma por amigo), antes e depois
  // de "Dividir por igual". A categoria escolhe-se antes: a primeira parte herda-a.
  // Nenhum campo vem preenchido: é preciso escolher todos.
  const fill = async (amount, note) => {
    await page.locator('#qe-type').getByRole('button', { name: 'Gasto' }).click()
    await page.locator('#qe-amount').fill(amount)
    await page.locator('#qe-note').fill(note)
    await page.locator('#qe-category').selectOption({ label: 'Alimentação' })
    await page.locator('#qe-account').selectOption({ label: 'Conta à Ordem' })
    await page.getByRole('button', { name: 'Hoje', exact: true }).click()
  }
  const picks = page.locator('select[aria-label^="Categoria ou pessoa da parte"]')
  const amounts = page.locator('input[aria-label^="Valor da parte"]')
  await fill('60', 'Sushi com a malta')
  await button(page, 'Dividir em partes').click()
  await picks.nth(1).waitFor()
  await amounts.first().fill('60') // senão a app põe o que falta na parte seguinte
  for (const [i, name] of ['Rita Ferreira', 'João', 'Miguel'].entries()) {
    if (i > 0) await button(page, 'Adicionar parte').click()
    await picks.nth(i + 1).selectOption({ label: name })
  }
  // Cada parte precisa de descrição para se poder gravar.
  for (let i = 0; i < 4; i++) await page.getByPlaceholder('O que foi').nth(i).fill('Sushi')
  const equal = button(page, 'Dividir por igual')
  // A lista inteira de partes e o botão têm de caber acima da barra de baixo.
  await scrollTo(page.locator('ol').filter({ has: amounts.first() }), 86)
  const splitTargets = {
    parts: page.locator('ol').filter({ has: amounts.first() }),
    equal,
    firstFriend: picks.nth(1),
    lastFriend: picks.nth(3),
    firstAmount: amounts.first(),
    lastAmount: amounts.nth(3),
  }
  await shot('dividir', splitTargets)
  await equal.click()
  await shot('dividir-igual', splitTargets)

  // Dividir em partes: uma compra, duas categorias.
  await go('/')
  await button(page, 'Não dividir').click() // o Registo guarda o rascunho
  await fill('42.30', 'Continente')
  await button(page, 'Dividir em partes').click()
  await picks.nth(1).waitFor()
  // Campo numérico: seleciona tudo e escreve com vírgula, como no teclado do telemóvel.
  await amounts.first().click()
  await page.keyboard.press('Control+a')
  await amounts.first().pressSequentially('30,30')
  const names = page.getByPlaceholder('O que foi')
  await names.nth(0).fill('Mercearia')
  await names.nth(1).fill('Ração do cão')
  await amounts.nth(1).fill('12')
  await picks.nth(1).selectOption({ label: 'Outros Gastos' })
  await scrollTo(amounts.first(), 300)
  await shot('partes', { first: page.locator('ol > li', { has: amounts }).first(), second: page.locator('ol > li', { has: amounts }).nth(1), ok: page.getByText(/Bate certo com/) })

  // Quando devolvem: o Miguel paga tudo e a app diz o que fica pago.
  await go('/dividas')
  const miguelHref = await friendHref(page, 'Miguel')
  const tab = (path) => page.locator(`nav a[href="${path}"]`).last()
  await shot('amigos', {
    miguel: page.locator('a[href^="/dividas/"]', { hasText: 'Miguel' }).last(),
    tabBalanco: tab('/balanco'),
    tabPatrimonio: tab('/patrimonio'),
  })
  await go(miguelHref)
  await shot('miguel', { repaid: button(page, /Devolveu-me/) })
  await button(page, /Devolveu-me/).click()
  const covers = page.getByText('Este dinheiro paga:')
  await covers.waitFor()
  await settle(page, 600)
  await shot('devolveu', { covers: covers.locator('xpath=..') })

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
  // Folga em baixo: sem ela a página encolhe ao aceitar e a lista salta.
  await page.addStyleTag({ content: 'body{padding-bottom:600px!important}' })
  await scrollTo(sushi, 330)
  const y = await page.evaluate(() => window.scrollY)
  const accept = button(page, 'Aceitar').first()
  await shot('rita-sofia', { sushi, accept })
  if (process.env.NO_ACCEPT) {
    await context.close()
  } else {
    await accept.click()
    await page.getByText('Movimento aceite.').waitFor()
    // O aviso tapa a lista: espera que desapareça e que o saldo atualize.
    await page.getByText('Movimento aceite.').waitFor({ state: 'hidden' })
    await page.evaluate((top) => window.scrollTo(0, top), y)
    await shot('rita-sofia-aceite', { sushi: page.locator('li', { hasText: 'Sushi com a malta' }) })
    await context.close()
  }
}

await browser.close()
writeFileSync('src/marks.json', `${JSON.stringify(marks, null, 2)}\n`)
