import { ChevronLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import Group from '../components/ui/Group'
import { focusRing } from '../components/ui/styles'
import { getLanguage, useT } from '../i18n'
import { LEGAL } from '../legal/content'

// Termos (/termos) e privacidade (/privacidade). O conteúdo vem de
// src/legal/content.js (provisório até o Francisco escrever o texto final).
export default function Legal({ doc }) {
  const t = useT()
  const navigate = useNavigate()
  const lang = LEGAL[getLanguage()] ? getLanguage() : 'pt'
  const page = LEGAL[lang][doc]

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <button
          type="button"
          // aberto por link direto não há histórico: "/" leva ao Registo ou ao login
          onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))}
          className={`pressable -ml-2 inline-flex min-h-11 items-center gap-0.5 rounded-control pr-3 pl-1 text-[1.0625rem] text-accent ${focusRing}`}
        >
          <ChevronLeft size={24} strokeWidth={2.1} aria-hidden="true" /> {t('legal.back')}
        </button>
        <h1 className="px-1 text-[2rem] leading-tight font-bold tracking-tight text-label">{page.title}</h1>
        <p className="px-1 text-[0.8125rem] text-label-2">
          {t('legal.updated', { date: page.updated })} · {t('legal.draft')}
        </p>
      </header>

      {page.sections.map((s) => (
        <Group key={s.heading} header={s.heading}>
          <ul className="list-disc space-y-2 pl-5 text-[0.9375rem] leading-relaxed text-label">
            {s.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Group>
      ))}
    </div>
  )
}
