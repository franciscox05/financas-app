// O percurso de uma pessoa nova, do registo à conta apagada, num só teste: cada passo parte do que o
// anterior deixou. No fim não pode haver erros na consola nem pedidos falhados.
import { expect, test } from '@playwright/test'

const PASSWORD = 'Teste-Local-2026'
const PAGES = [
  '/', '/balanco', '/patrimonio', '/dividas', '/gestao', '/gestao/contas', '/gestao/categorias', '/gestao/orcamentos',
  '/gestao/recorrentes', '/gestao/regras', '/gestao/corrigir', '/gestao/historico', '/gestao/extrato',
  '/perfil', '/definicoes', '/ajuda', '/termos', '/privacidade', `/ano/${new Date().getFullYear()}`,
]

test('percurso completo', async ({ page }) => {
  const problems = []
  let expectingErrors = false
  page.on('pageerror', (e) => problems.push(`erro: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error' && !expectingErrors) problems.push(`consola: ${m.text()}`)
  })
  page.on('response', (r) => {
    if (r.status() >= 400 && !expectingErrors) problems.push(`${r.status()} ${r.request().method()} ${r.url()}`)
  })

  const email = `ecra-${Date.now()}@teste.local`
  const button = (name, scope = page) => scope.getByRole('button', { name, exact: true }) // exact não conta nas expressões
  const dialog = page.getByRole('dialog').last()
  const submit = dialog.locator('button[type=submit]')
  const main = page.getByRole('main')
  const movement = (text) => main.getByRole('button', { name: new RegExp(text) })
  // Só as opções a seguir a "Escolher...", que é a primeira de cada lista enquanto não se escolhe.
  const register = async (amount, note) => {
    await button('Gasto', page.locator('#qe-type')).click()
    await page.locator('#qe-amount').fill(amount)
    await page.locator('#qe-note').fill(note)
    await page.locator('#qe-category').selectOption({ index: 1 })
    await page.locator('#qe-account').selectOption({ index: 1 })
    await button('Hoje', page.locator('#qe-day')).click()
    await button('Registar').click()
  }

  // Abre o talão, confere-o por extenso e partilha a imagem. No Linux o Chrome não sabe partilhar.
  await page.addInitScript(() => {
    window.shared = []
    navigator.canShare = () => true
    navigator.share = async ({ files }) => window.shared.push([files[0].type, files[0].size > 10_000])
  })
  const receipt = async (scope, text) => {
    await button(/^Ver talão/, scope).click()
    await expect(dialog.getByRole('img').first()).toHaveAccessibleName(text)
    await button('Partilhar', dialog).click()
    await expect.poll(() => page.evaluate(() => window.shared.splice(0))).toEqual([['image/png', true]])
    await button('Fechar', dialog).click()
  }

  await test.step('criar conta e configurar', async () => {
    await page.goto('/signup')
    await page.locator('input[autocomplete=name]').fill('Pessoa Nova')
    await page.locator('input[type=email]').fill(email)
    await page.locator('input[type=password]').first().fill(PASSWORD)
    await page.locator('button[type=submit]').click()
    await button('Vamos a isso').click()
    await button('Continuar').click() // idioma e moeda
    await button('Continuar').click() // para que serve
    await page.getByPlaceholder('Saldo de hoje').first().fill('850,50')
    await button('Continuar').click() // contas
    await button('Continuar').click() // categorias
    await button('Começar').click()
    await expect(page.locator('#qe-amount')).toBeVisible()
  })

  await test.step('registar, corrigir, apagar e desfazer', async () => {
    const form = page.locator('form[data-draft]')
    const nothingChosen = async () => {
      for (const id of ['amount', 'note', 'category', 'account']) await expect(page.locator(`#qe-${id}`)).toHaveValue('')
      await expect(form.locator('[aria-pressed=true]')).toHaveCount(0)
    }
    await nothingChosen()
    await button('Registar').click() // nada vem escolhido, e sem escolher tudo não grava
    for (const id of ['type', 'amount', 'note', 'category', 'account', 'day']) await expect(page.locator(`#qe-${id}-error`)).toBeVisible()
    await register('12,50', 'Padaria')
    await expect(movement('Padaria')).toContainText('12,50')
    await nothingChosen()

    await movement('Padaria').click()
    await page.locator('#modal-amount').fill('13,75')
    await button('Guardar', dialog).click()
    await expect(movement('Padaria')).toContainText('13,75')

    await movement('Padaria').click()
    await receipt(dialog, /Padaria.*13,75.*Gasto: 13,75.€$/)
    await button(/^Apagar/, dialog).click()
    await button(/^Apagar/, dialog).click()
    await expect(movement('Padaria')).toHaveCount(0)
    await button('Desfazer').click()
    await expect(movement('Padaria')).toHaveCount(1)
  })

  await test.step('a resposta perde-se: carregar outra vez não grava a dobrar', async () => {
    expectingErrors = true
    let lost = false
    await page.route('**/rest/v1/transactions?*', async (route) => {
      if (lost || route.request().method() !== 'POST') return route.fallback()
      lost = true
      await route.fetch() // o servidor grava, mas a app não chega a saber
      await route.abort()
    })
    await register('4', 'Café')
    await expect(page.getByRole('alert')).toContainText('Sem ligação à internet')
    await button('Registar').click()
    await expect(page.locator('#qe-amount')).toHaveValue('')
    await expect(movement('Café')).toHaveCount(1)
    await page.unrouteAll()
    expectingErrors = false
  })

  await test.step('emprestar a um amigo e ficar quites', async () => {
    await page.goto('/dividas')
    await button(/Adicionar amigo/).first().click()
    await page.getByLabel('Nome').fill('João')
    await submit.click()
    await main.getByRole('link', { name: /João/ }).click()

    await button(/Nova dívida/).click()
    await page.locator('#expense-amount').fill('50')
    await page.locator('#expense-note').fill('Bilhetes')
    await submit.click()
    await expect(main).toContainText('50,00')
    await receipt(main, /João deve.*Bilhetes: 50,00.*Falta pagar: 50,00/)

    // O talão só deste movimento, com o som ligado: o ficheiro existe e não há erros.
    await button(/^Bilhetes.*Ver talão$/, main).click()
    await expect(dialog.getByRole('img').first()).toHaveAccessibleName(/^Bilhetes.*João: 50,00.*Total: 50,00.€$/)
    const recording = page.waitForResponse((r) => r.url().endsWith('.mp3') && r.headers()['content-type'].startsWith('audio/'))
    await button('Som da impressora', dialog).click()
    await recording
    await button('Fechar', dialog).click()

    // Devolve 60 €: 50 € são a dívida e 10 € ficam para mim.
    await button(/Devolveu/).click()
    await page.locator('#repayment-amount').fill('60')
    await expect(page.locator('#repayment-gift-category')).toBeVisible()
    await submit.click()
    await expect(main).toContainText('Estão quites')
    await receipt(main, /Contas com João.*Bilhetes: 50,00.*Total: 50,00.*Pago$/)
  })

  await test.step('o talão do mês bate com o Balanço', async () => {
    await page.goto('/balanco')
    await receipt(main, /Gastos: 17,75.*Ganhos: 10,00.*Gastei a mais: 7,75/)
  })

  await test.step('o talão de um dia traz os movimentos todos e o saldo', async () => {
    await main.locator('[aria-current=date]').click()
    await page.getByRole('button', { name: 'Ver talão', exact: true }).click()
    await expect(dialog.getByRole('img').first()).toHaveAccessibleName(/Café: -4,00.*Saldo do dia: -7,75/)
    await button('Fechar', dialog).click()
  })

  await test.step('todas as páginas abrem e cabem no ecrã', async () => {
    for (const path of PAGES) {
      await page.goto(path)
      await expect(page).toHaveURL(new RegExp(`${path}$`))
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      await page.waitForLoadState('networkidle')
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      expect(overflow, `${path} passa para fora do ecrã`).toBeLessThanOrEqual(0)
    }
  })

  await test.step('os números batem certo', async () => {
    // 850,50 - 13,75 - 4,00 - 50,00 + 50,00 + 10,00
    await page.goto('/patrimonio')
    await expect(main).toContainText(/842,75/)
  })

  await test.step('sair, entrar e apagar a conta', async () => {
    await page.goto('/perfil')
    await button('Terminar sessão').click()
    await button('Terminar sessão', dialog).click()
    await expect(page).toHaveURL(/\/login$/)
    await page.locator('input[type=email]').fill(email)
    await page.locator('input[type=password]').fill(PASSWORD)
    await page.locator('button[type=submit]').click()
    await expect(page.locator('#qe-amount')).toBeVisible()

    await page.goto('/definicoes')
    await button('Apagar a minha conta').click()
    await dialog.getByRole('textbox').fill('APAGAR')
    expectingErrors = true // ao sair, a conta já não existe no servidor
    await button('Apagar para sempre', dialog).click()
    await expect(page).toHaveURL(/\/login$/)
  })

  expect(problems).toEqual([])
})
