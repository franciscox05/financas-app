// Controlo segmentado: uma calha neutra e a opção escolhida como uma pastilha
// elevada. A cor NÃO identifica a opção escolhida (isso é a pastilha) — o
// `tone` opcional de cada opção só pinta o texto dela quando está ativa
// ('negative' para Gasto, 'positive' para Ganho, 'accent' para Transferência).
//
// A calha tem 44 px de altura para o alvo de toque; a pastilha fica com 36.
// As opções crescem por igual a partir da largura do seu texto (flex-auto), em
// vez de colunas iguais: com três opções, "Transferência" não cabia num terço
// do cartão num iPhone e ficava cortada.
const TONE = {
  neutral: 'text-label',
  accent: 'text-accent',
  positive: 'text-positive',
  negative: 'text-negative',
}

// Com um `value` que não está nas opções (ex.: '') nenhuma fica marcada.
export default function Segmented({ options, value, onChange, label, disabled = false, className = '', ...props }) {
  return (
    <div
      role="group"
      aria-label={label}
      {...props}
      className={`flex min-h-11 gap-1 rounded-control bg-fill p-1 ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            className={`relative min-w-0 flex-auto rounded-[0.5625rem] px-2 text-sm transition-[background-color,color,box-shadow] duration-200 ease-apple after:absolute after:inset-x-0 after:-inset-y-1 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:opacity-50 motion-reduce:transition-none ${
              active
                ? `bg-surface-raised font-semibold shadow-[0_1px_3px_rgb(0_0_0/0.12),0_0_0_0.5px_rgb(0_0_0/0.04)] ${TONE[opt.tone ?? 'neutral']}`
                : 'font-medium text-label-2'
            }`}
          >
            <span className="block truncate">{opt.label}</span>
          </button>
        )
      })}
    </div>
  )
}
