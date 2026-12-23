import { ChevronLeft } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { t } from '../i18n'
import { focusRing } from './ui/styles'

// Volta para onde se estava quando se veio de dentro da app (a mesma linha do Registo, o mesmo ponto da
// lista). `to` só serve quando a página foi aberta diretamente, sem histórico para trás.
export default function BackButton({ to }) {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <button
      type="button"
      onClick={() => (location.key === 'default' ? navigate(to, { replace: true }) : navigate(-1))}
      className={`pressable -ml-2 inline-flex min-h-11 items-center gap-0.5 rounded-control pr-3 pl-1 text-base text-accent ${focusRing}`}
    >
      <ChevronLeft size={24} strokeWidth={2.1} aria-hidden="true" /> {t('common.back')}
    </button>
  )
}
