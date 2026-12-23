import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { languageInfo, setLanguage } from '../i18n'
import { setFormat } from '../lib/format'
import { applySettings, normalizeSettings } from '../lib/appSettings'
import { getOnboardingState } from '../lib/profileDb'
import { RELOCK_AFTER_MS, isAppLockEnabled, isUnlockedThisSession, lockApp } from '../lib/appLock'
import { readSaved, writeSaved } from '../lib/savedState'
import AppLockScreen from './AppLockScreen'
import { MascotSplash } from './MascotTile'

// Idioma, moeda e definições do perfil.
function applyProfile({ locale, currency, preferences }) {
  if (locale) {
    setLanguage(locale)
    setFormat({ locale: languageInfo(locale).locale, currency: currency ?? undefined })
  } else if (currency) {
    setFormat({ currency })
  }
  applySettings(normalizeSettings(preferences))
}

// Para utilizadores com sessão: aplica o perfil e manda quem ainda não fez o onboarding para
// /bem-vindo. Com o perfil guardado da última vez a app abre logo; o do servidor chega por trás e,
// se mudou (ex.: noutro aparelho), redesenha as páginas.
export default function ProtectedRoute() {
  const { user, loading } = useAuth()
  const userId = user?.id
  const location = useLocation()
  // Já houve sessão nesta página aberta? Quem sai volta a entrar no Registo; quem abriu uma ligação
  // sem sessão volta a essa página depois de entrar.
  const [hadUser, setHadUser] = useState(false)
  if (userId && !hadUser) setHadUser(true)
  const [profile, setProfile] = useState(() => {
    const saved = readSaved('profile')
    if (saved) applyProfile(saved)
    return saved // null = a carregar
  })
  const [version, setVersion] = useState(0)
  // Bloqueio com Face ID (lib/appLock.js): se está bloqueada lê-se do aparelho; isto só distingue
  // "acabou de abrir" de "voltou passado muito tempo".
  const [lockStage, setLockStage] = useState('opening') // 'opening' | 'open' | 'returned'

  useEffect(() => {
    if (!userId) return undefined
    let cancelled = false
    const before = readSaved('profile')
    getOnboardingState()
      .then((fresh) => {
        if (cancelled || JSON.stringify(fresh) === JSON.stringify(before)) return
        applyProfile(fresh)
        setProfile(fresh)
        if (fresh.onboarded) writeSaved('profile', fresh)
        if (before) setVersion((n) => n + 1)
      })
      .catch(() => {
        if (!cancelled) setProfile((current) => current ?? { onboarded: true })
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  useEffect(() => {
    let hiddenAt = null
    function onVisibilityChange() {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now()
      } else if (hiddenAt && Date.now() - hiddenAt > RELOCK_AFTER_MS && isAppLockEnabled(userId)) {
        lockApp()
        setLockStage('returned')
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [userId])

  if (loading) return <MascotSplash />
  if (!user) return <Navigate to="/login" replace state={hadUser ? null : { from: location.pathname + location.search }} />
  const locked = isAppLockEnabled(userId) && !isUnlockedThisSession(userId) && (
    <AppLockScreen onUnlocked={() => setLockStage('open')} />
  )
  // Ao abrir, nada se desenha antes de desbloquear; ao voltar, o que estava aberto fica por baixo.
  if (locked && lockStage !== 'returned') return locked
  if (!profile) return <MascotSplash />

  const onOnboarding = location.pathname === '/bem-vindo'
  const preview = new URLSearchParams(location.search).has('ensaio')
  if (!profile.onboarded && !onOnboarding) return <Navigate to="/bem-vindo" replace />
  if (profile.onboarded && onOnboarding && !preview) return <Navigate to="/" replace />

  return (
    <>
      <Outlet key={version} />
      {locked}
    </>
  )
}
