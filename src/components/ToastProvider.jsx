import { CELEBRATE_EVENT } from './BrandMark'
import Mascot from './Mascot'
import MascotTile from './MascotTile'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ToastContext } from '../context/toastContext'
import { t } from '../i18n'

const DURATION_MS = { success: 2400, info: 3500, error: 5500 }
// Toasts com uma ação (ex. "Desfazer") ficam mais tempo visíveis — a pessoa
// precisa de tempo para ler e decidir, não só para ler a confirmação.
const ACTION_DURATION_MS = 8000
const MAX_VISIBLE = 3
// Tem de acompanhar a duração de .toast-spot-out em index.css (200ms; .toast-out é 160ms e fica invisível até sair).
const EXIT_MS = 200

const DOT_CLASS = {
  success: 'bg-green-500',
  error: 'bg-red-500',
  info: 'bg-blue-500',
}

const MASCOT_MOTION = { success: 'cheer', error: 'oops' }

// Avisos de sucesso e de erro sem ação: cartão no centro do ecrã, com o
// mascote grande a reagir. Um toque em qualquer sítio fecha-o e chega na mesma ao que
// está por baixo. Com `{ compact: true }` vai para a barra de baixo.
const isSpotlight = (toast) => !toast.action && !toast.compact && Boolean(MASCOT_MOTION[toast.kind])

function SpotlightToast({ toast, onDismiss }) {
  const duration = DURATION_MS[toast.kind]
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), duration)
    return () => clearTimeout(timer)
  }, [toast.id, toast.stamp, duration, onDismiss])

  useEffect(() => {
    const close = () => onDismiss(toast.id)
    document.addEventListener('pointerdown', close, { once: true })
    return () => document.removeEventListener('pointerdown', close)
  }, [toast.id, toast.stamp, onDismiss])

  return (
    <li
      role={toast.kind === 'error' ? 'alert' : undefined}
      className={`${toast.leaving ? 'toast-spot-out' : 'toast-spot-in'} flex w-full max-w-72 flex-col items-center gap-3 rounded-[28px] bg-neutral-900/95 px-5 pt-5 pb-4 text-center shadow-2xl ring-1 ring-black/10 backdrop-blur dark:bg-neutral-800/95 dark:ring-white/10`}
    >
      <MascotTile size={96} motion={MASCOT_MOTION[toast.kind]} />
      <span className="text-sm leading-snug font-semibold text-neutral-50">{toast.message}</span>
    </li>
  )
}

function ToastItem({ toast, onDismiss }) {
  const duration = toast.action ? ACTION_DURATION_MS : DURATION_MS[toast.kind]

  // `stamp` muda quando o mesmo aviso é repetido: o relógio recomeça em vez de
  // empilhar um toast igual.
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), duration)
    return () => clearTimeout(timer)
  }, [toast.id, toast.stamp, duration, onDismiss])

  return (
    <li
      className={`${toast.leaving ? 'toast-out' : 'toast-in'} pointer-events-auto flex items-center gap-2.5 rounded-2xl bg-neutral-900/95 px-3.5 py-2.5 text-xs leading-snug text-neutral-50 shadow-lg ring-1 ring-black/10 backdrop-blur dark:bg-neutral-800/95 dark:ring-white/10`}
    >
      {MASCOT_MOTION[toast.kind] ? (
        // O mascote reage ao resultado: festa nos sucessos, abana a cabeça nos erros.
        <Mascot size={44} motion={MASCOT_MOTION[toast.kind]} className="-my-2 -ml-1 shrink-0" />
      ) : (
        <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${DOT_CLASS[toast.kind]}`} />
      )}
      <span className="min-w-0 flex-1">{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action.onClick()
            onDismiss(toast.id)
          }}
          className="shrink-0 font-semibold underline-offset-2 hover:underline"
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label={t('toast.close')}
        className="shrink-0 px-1 opacity-50 transition-opacity hover:opacity-100"
      >
        ✕
      </button>
    </li>
  )
}

export default function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const nextId = useRef(0)

  // Marca como "a sair" para dar tempo à animação, e só depois remove.
  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)))
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, EXIT_MS)
  }, [])

  const push = useCallback((kind, message, { action, compact = false } = {}) => {
    if (kind === 'success') window.dispatchEvent(new Event(CELEBRATE_EVENT))
    setToasts((prev) => {
      // Mesmo aviso já visível (ex. vários toques seguidos no sino): não
      // duplica, só renova o tempo de vida.
      const existing = prev.find((t) => !t.leaving && !action && !t.action && t.kind === kind && t.message === message)
      if (existing) {
        return prev.map((t) => (t.id === existing.id ? { ...t, stamp: t.stamp + 1 } : t))
      }
      const id = nextId.current++
      // Mantém no máximo MAX_VISIBLE; os mais antigos saem primeiro.
      return [...prev, { id, kind, message, action, compact, stamp: 0 }].slice(-MAX_VISIBLE)
    })
  }, [])

  const api = useMemo(
    () => ({
      success: (message, opts) => push('success', message, opts),
      error: (message, opts) => push('error', message, opts),
      info: (message, opts) => push('info', message, opts),
    }),
    [push],
  )

  const spotlight = toasts.filter(isSpotlight)
  const bar = toasts.filter((x) => !isSpotlight(x))

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ul
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-[30%] z-[70] mx-auto flex max-w-md flex-col items-center gap-3 px-6"
      >
        {spotlight.slice(-1).map((x) => (
          <SpotlightToast key={x.id} toast={x} onDismiss={dismiss} />
        ))}
      </ul>
      {/* aria-live: leitores de ecrã anunciam sem roubar o foco. Fica acima da
          barra de navegação (≈4.5rem) para nunca a tapar; com uma folha aberta passa para o topo
          (.toast-bar em index.css), senão tapava os botões dela. */}
      <ul
        aria-live="polite"
        className="toast-bar pointer-events-none fixed inset-x-0 z-[70] mx-auto flex max-w-md flex-col gap-2 px-4"
      >
        {bar.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={dismiss} />
        ))}
      </ul>
    </ToastContext.Provider>
  )
}
