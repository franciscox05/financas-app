import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HELP } from '../help/content.js'
import en from '../i18n/locales/en.js'
import pt from '../i18n/locales/pt.js'

// O guia cita os botões e campos entre aspas. Se um texto da app mudar, este teste diz onde o guia
// ficou para trás. As exceções são exemplos do que se escreve, não nomes de botões.
const EXAMPLES = {
  pt: ['Café', 'café', '>20', '25/12', 'maio 2025', 'café >2 maio', 'gas', 'Hoje, agora'],
  en: ['Coffee', 'coffee', '>20', '25/12', 'may 2025', 'coffee >2 may', 'gas', 'Today, now'],
}

const straight = (text) => text.replace(/’/g, "'")
const texts = (section) => [section.heading, section.when, ...section.steps, section.example ?? '', ...(section.notes ?? [])]

for (const [language, strings] of Object.entries({ pt, en })) {
  test(`o guia em ${language} só cita textos que existem na app`, () => {
    const app = Object.values(strings).map(straight)
    const page = HELP[language]
    const quoted = [...page.tips, ...page.sections.flatMap(texts)].flatMap((text) =>
      [...text.matchAll(/"([^"]+)"/g)].map((m) => straight(m[1]).replace(/…$/, '')),
    )
    const missing = quoted.filter((q) => !EXAMPLES[language].includes(q) && !app.some((text) => text.includes(q)))
    assert.deepEqual([...new Set(missing)], [])
  })
}

test('os dois idiomas do guia têm os mesmos temas e passos', () => {
  const shape = (page) => page.sections.map((s) => [s.steps.length, s.notes?.length ?? 0, Boolean(s.example)])
  assert.deepEqual(shape(HELP.pt), shape(HELP.en))
  assert.equal(HELP.pt.tips.length, HELP.en.tips.length)
})
