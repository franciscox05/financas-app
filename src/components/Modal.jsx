import { X } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import { dangerButton, focusRing, secondaryButton } from './ui/styles'

// Folhas abertas, da mais antiga para a mais recente: só a de cima responde ao Escape e ao Tab, e a
// página por baixo só volta a andar quando fecha a última.
const openSheets = []
let previousOverflow = ''

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

// Base partilhada por todos os popups da app (confirmações, detalhe de
// transação, etc.) — um overlay + folha a subir de baixo no telemóvel
// (centrada em ecrãs maiores). Substitui o <dialog> nativo: num aparelho
// real (iPhone, PWA) estava a abrir "em linha" no conteúdo, sem escurecer
// o fundo nem flutuar por cima — showModal() não se comportava como modal.
//
// Desenha-se diretamente no <body>: dentro da página herdava a margem do
// `space-y-*` e acabava 32 px acima do fundo, com a barra de separadores à vista.
//
// Traz o botão de fechar no canto; `closeButton={false}` tira-o quando a folha já tem "Cancelar".
export default function Modal({ open, onClose, labelledBy, label, closeButton = true, children }) {
  if (!open) return null
  return createPortal(
    <Sheet onClose={onClose} labelledBy={labelledBy} label={label} closeButton={closeButton}>
      {children}
    </Sheet>,
    document.body,
  )
}

function Sheet({ onClose, labelledBy, label, closeButton, children }) {
  const sheetRef = useRef(null)
  const editedRef = useRef(new Set()) // campos em que se mexeu
  const askingId = useId()
  // Fechar (botão, tocar fora ou Escape) com alterações por guardar: pergunta antes de as deitar fora.
  const [asking, setAsking] = useState(false)

  // Só conta o que ainda está por guardar: um campo que já saiu do ecrã (formulário gravado ou
  // cancelado) ou que voltou a ficar vazio não tem nada a perder.
  const dismiss = useCallback(() => {
    const unsaved = [...editedRef.current].some((field) => field.isConnected && field.value !== '')
    if (unsaved) setAsking(true)
    else onClose()
  }, [onClose])

  const escapeRef = useRef(dismiss)
  useEffect(() => {
    escapeRef.current = asking ? () => setAsking(false) : dismiss
  }, [asking, dismiss])

  useEffect(() => {
    const sheet = sheetRef.current
    const token = {}
    const cameFrom = document.activeElement
    if (openSheets.length === 0) {
      previousOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
    }
    openSheets.push(token)
    // Quem já pediu o foco (autoFocus) fica com ele; senão vai para a folha, sem abrir o teclado.
    if (!sheet.contains(document.activeElement)) sheet.focus({ preventScroll: true })

    // [data-autosave] = o que grava logo ao mudar.
    function onInput(e) {
      if (e.target.type !== 'search' && !e.target.closest('[data-autosave]')) editedRef.current.add(e.target)
    }
    function onKeyDown(e) {
      if (openSheets[openSheets.length - 1] !== token || sheet.closest('[inert]')) return
      if (e.key === 'Escape') {
        e.preventDefault()
        escapeRef.current()
        return
      }
      if (e.key !== 'Tab') return
      const items = [...sheet.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null)
      const first = items[0] ?? sheet
      const last = items[items.length - 1] ?? sheet
      const active = document.activeElement
      if (e.shiftKey && (active === first || active === sheet || !sheet.contains(active))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (active === last || !sheet.contains(active))) {
        e.preventDefault()
        first.focus()
      }
    }
    sheet.addEventListener('input', onInput)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      sheet.removeEventListener('input', onInput)
      document.removeEventListener('keydown', onKeyDown)
      openSheets.splice(openSheets.indexOf(token), 1)
      if (openSheets.length === 0) document.body.style.overflow = previousOverflow
      // De volta ao botão que abriu a folha; a um campo de texto não, que abria o teclado.
      if (cameFrom instanceof HTMLElement && cameFrom.isConnected && !cameFrom.matches('input, textarea, select')) {
        cameFrom.focus({ preventScroll: true })
      }
    }
  }, [])

  return (
    <div
      className="modal-overlay fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss()
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-label={labelledBy ? undefined : label}
        tabIndex={-1}
        className="modal-sheet relative max-h-[88dvh] w-full overflow-y-auto rounded-t-[1.75rem] bg-surface p-5 text-label outline-none pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl sm:max-w-sm sm:rounded-[1.75rem] sm:pb-5"
      >
        <div
          aria-hidden="true"
          className="mx-auto -mt-2 mb-3 h-[5px] w-9 shrink-0 rounded-full bg-fill-strong sm:hidden"
        />
        {closeButton && (
          // Fica no canto mesmo com o conteúdo a andar por baixo.
          <div className="sticky top-5 z-10 h-0">
            <button
              type="button"
              onClick={dismiss}
              aria-label={t('common.close')}
              className={`pressable absolute -top-4 -right-3 grid size-11 place-items-center rounded-full ${focusRing}`}
            >
              <span className="grid size-8 place-items-center rounded-full bg-fill-strong text-label-2 backdrop-blur-md">
                <X size={18} strokeWidth={2.5} aria-hidden="true" />
              </span>
            </button>
          </div>
        )}
        {children}
        {asking && (
          <div className="fixed inset-0 z-10 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby={askingId}
              className="modal-sheet w-full rounded-t-[1.75rem] bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl sm:max-w-sm sm:rounded-[1.75rem] sm:pb-5"
            >
              <p id={askingId} className="text-lg leading-tight font-bold tracking-tight text-label">
                {t('sheet.discardQ')}
              </p>
              <div className="mt-4 flex gap-2">
                <button type="button" autoFocus onClick={() => setAsking(false)} className={`${secondaryButton} flex-1`}>
                  {t('sheet.keepEditing')}
                </button>
                <button type="button" onClick={onClose} className={`${dangerButton} flex-1`}>
                  {t('sheet.discard')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
