import BackButton from '../BackButton'

// Título grande no topo de cada ecrã (estilo iOS). O título pequeno na barra de cima aparece sozinho
// quando este sai do ecrã (ver AppLayout). `trailing` leva a ação do ecrã (ex.: "+" em Amigos), ao lado do
// título; `back` é o endereço para onde volta quem abriu a página diretamente.
export default function PageHeader({ title, subtitle, trailing, back }) {
  return (
    <header>
      {back && (
        <div className="mb-1">
          <BackButton to={back} />
        </div>
      )}
      <div className="flex min-h-11 items-center justify-between gap-3 px-1">
        <h1 className="min-w-0 truncate text-3xl font-bold tracking-tight text-label">{title}</h1>
        {trailing && <div className="flex shrink-0 items-center gap-1">{trailing}</div>}
      </div>
      {subtitle && <p className="mt-1 px-1 text-sm text-label-2">{subtitle}</p>}
    </header>
  )
}
