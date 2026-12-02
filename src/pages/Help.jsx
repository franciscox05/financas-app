import { ChevronDown, ChevronLeft, Lightbulb } from 'lucide-react'
import { Link } from 'react-router-dom'
import Group from '../components/ui/Group'
import { focusRing } from '../components/ui/styles'
import { getLanguage, useT } from '../i18n'
import { HELP } from '../help/content'

// "Como usar a Stingy" (/ajuda, a partir de Definições). O texto vive em
// src/help/content.js. Dicas sempre à vista; cada tema abre ao tocar
// (<details>, sem estado), para a página não ficar um muro de texto.
export default function Help() {
  const t = useT()
  const page = HELP[getLanguage()] ?? HELP.pt

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Link
          to="/definicoes"
          className={`pressable -ml-2 inline-flex min-h-11 items-center gap-0.5 rounded-control pr-3 pl-1 text-[1.0625rem] text-accent ${focusRing}`}
        >
          <ChevronLeft size={24} strokeWidth={2.1} aria-hidden="true" /> {t('set.title')}
        </Link>
        <h1 className="px-1 text-[2rem] leading-tight font-bold tracking-tight text-label">{page.title}</h1>
        <p className="px-1 text-[0.9375rem] text-label-2">{page.intro}</p>
      </header>

      <Group header={page.tipsTitle}>
        <ul className="space-y-2.5">
          {page.tips.map((tip) => (
            <li key={tip} className="flex gap-2.5 text-[0.9375rem] leading-relaxed text-label">
              <Lightbulb size={17} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </Group>

      <div className="divide-y-[0.5px] divide-separator overflow-hidden rounded-group bg-surface">
        {page.sections.map((s) => (
          <details key={s.heading} className="group">
            <summary
              className={`flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[1.0625rem] font-medium text-label [&::-webkit-details-marker]:hidden ${focusRing}`}
            >
              {s.heading}
              <ChevronDown
                size={18}
                className="shrink-0 text-label-2 transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </summary>
            <div className="space-y-4 px-4 pb-5 text-[0.9375rem] leading-relaxed text-label">
              <p className="text-label-2">{s.when}</p>

              <div>
                <h3 className="mb-2 text-[0.8125rem] font-semibold tracking-wide text-label-2 uppercase">{page.labels.steps}</h3>
                <ol className="space-y-2.5">
                  {s.steps.map((step, i) => (
                    <li key={step} className="flex gap-3">
                      <span className="amount flex size-6 shrink-0 items-center justify-center rounded-full bg-accent/15 text-[0.8125rem] font-semibold text-accent">
                        {i + 1}
                      </span>
                      <span className="pt-px">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {s.example && (
                <div className="rounded-control bg-fill p-3">
                  <p className="mb-1 text-[0.8125rem] font-semibold text-label-2">{page.labels.example}</p>
                  <p>{s.example}</p>
                </div>
              )}

              {s.notes?.length > 0 && (
                <div>
                  <h3 className="mb-1.5 text-[0.8125rem] font-semibold tracking-wide text-label-2 uppercase">{page.labels.notes}</h3>
                  <ul className="list-disc space-y-1.5 pl-5">
                    {s.notes.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </details>
        ))}
      </div>
    </div>
  )
}
