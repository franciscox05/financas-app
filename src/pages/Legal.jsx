import Group from '../components/ui/Group'
import PageHeader from '../components/ui/PageHeader'
import { getLanguage, useT } from '../i18n'
import { LEGAL } from '../legal/content'

// Termos (/termos) e privacidade (/privacidade). O conteúdo vem de
// src/legal/content.js (provisório até o Francisco escrever o texto final).
export default function Legal({ doc }) {
  const t = useT()
  const lang = LEGAL[getLanguage()] ? getLanguage() : 'pt'
  const page = LEGAL[lang][doc]

  return (
    <div className="space-y-6">
      <PageHeader title={page.title} subtitle={`${t('legal.updated', { date: page.updated })} · ${t('legal.draft')}`} back="/definicoes" />

      {page.sections.map((s) => (
        <Group key={s.heading} header={s.heading}>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-label">
            {s.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Group>
      ))}
    </div>
  )
}
