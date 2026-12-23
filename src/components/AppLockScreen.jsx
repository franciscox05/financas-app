import { ScanFace } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import MascotTile from './MascotTile'
import { useAuth } from '../context/AuthContext'
import { useT } from '../i18n'
import { unlockApp } from '../lib/appLock'
import { primaryButton, textButton } from './ui/styles'

// Ecrã de bloqueio: aparece ao abrir a app, ou ao voltar a ela passado algum tempo, quando o
// bloqueio está ligado. Fica por cima de tudo (folhas e avisos incluídos), e o que está por baixo não
// se alcança com o teclado nem com o VoiceOver.
// Tenta logo o Face ID; se a pessoa cancelar, fica o botão para tentar outra
// vez e a saída por "Entrar com a password" (termina sessão).
export default function AppLockScreen({ onUnlocked }) {
  const t = useT()
  const { user, signOut } = useAuth()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const tried = useRef(false)
  const screenRef = useRef(null)

  useLayoutEffect(() => {
    const covered = new Set()
    function cover() {
      for (const el of document.body.children) {
        if (el === screenRef.current || el.inert) continue
        el.inert = true
        covered.add(el)
      }
    }
    cover()
    // Uma folha que abra entretanto (ex.: a resposta de um pedido) também fica tapada.
    const observer = new MutationObserver(cover)
    observer.observe(document.body, { childList: true })
    screenRef.current.focus()
    return () => {
      observer.disconnect()
      for (const el of covered) el.inert = false
    }
  }, [])

  async function attempt() {
    setBusy(true)
    setError('')
    try {
      if (await unlockApp(user.id)) onUnlocked()
      else setError(t('lock.failed'))
    } catch {
      setError(t('lock.failed'))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (tried.current) return
    tried.current = true
    attempt()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só uma vez, ao abrir
  }, [])

  return createPortal(
    <main
      ref={screenRef}
      tabIndex={-1}
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-6 overflow-y-auto bg-canvas px-6 text-center outline-none"
    >
      <MascotTile size={128} motion="enter" className="shadow-[var(--shadow-raised)]" />
      <div>
        <h1 className="text-2xl leading-tight font-bold tracking-tight text-label">{t('lock.title')}</h1>
        <p className="mt-1 text-sm text-label-2">{t('lock.body')}</p>
      </div>
      <div className="w-full max-w-xs space-y-2">
        <button type="button" onClick={attempt} disabled={busy} className={`${primaryButton} flex w-full items-center justify-center gap-2`}>
          <ScanFace size={20} aria-hidden="true" />
          {t('lock.unlock')}
        </button>
        {error && (
          <p role="alert" className="text-xs text-negative">
            {error}
          </p>
        )}
        <button type="button" onClick={signOut} className={`${textButton} w-full`}>
          {t('lock.password')}
        </button>
      </div>
    </main>,
    document.body,
  )
}
