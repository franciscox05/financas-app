import { Suspense, lazy, useEffect } from 'react'
import { MascotSplash } from './components/MascotTile'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import AppLayout from './components/AppLayout'
import ProtectedRoute from './components/ProtectedRoute'
import ToastProvider from './components/ToastProvider'
import { AuthProvider } from './context/AuthContext'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import { isRecoveryLink } from './lib/supabase'

// Carregamento por partes: o Registo (ecrã inicial) e o Login vão no arranque; o resto
// (gráficos, importadores, etc.) só quando é preciso. Antes ia tudo num ficheiro de 1,6 MB.
// Cada `import()` fica numa função para poder ser pedido antes da navegação (ver
// `preloadPages`), e o `lazy` reutiliza o mesmo pedido.
const pages = {
  Balance: () => import('./pages/Balance'),
  FriendLedger: () => import('./pages/FriendLedger'),
  Friends: () => import('./pages/Friends'),
  Manage: () => import('./pages/Manage'),
  ManageArea: () => import('./pages/ManageArea'),
  Onboarding: () => import('./pages/Onboarding'),
  NetWorth: () => import('./pages/NetWorth'),
  Profile: () => import('./pages/Profile'),
  Settings: () => import('./pages/Settings'),
  Help: () => import('./pages/Help'),
  Legal: () => import('./pages/Legal'),
  ResetPassword: () => import('./pages/ResetPassword'),
  Signup: () => import('./pages/Signup'),
  ForgotPassword: () => import('./pages/ForgotPassword'),
  YearStory: () => import('./pages/YearStory'),
}
const Balance = lazy(pages.Balance)
const FriendLedger = lazy(pages.FriendLedger)
const Friends = lazy(pages.Friends)
const Manage = lazy(pages.Manage)
const ManageArea = lazy(pages.ManageArea)
const Onboarding = lazy(pages.Onboarding)
const NetWorth = lazy(pages.NetWorth)
const Profile = lazy(pages.Profile)
const Settings = lazy(pages.Settings)
const Help = lazy(pages.Help)
const Legal = lazy(pages.Legal)
const ResetPassword = lazy(pages.ResetPassword)
const Signup = lazy(pages.Signup)
const ForgotPassword = lazy(pages.ForgotPassword)
const YearStory = lazy(pages.YearStory)

// Os cinco separadores: ficam montados depois de abertos (ver components/Pages.jsx).
const TABS = {
  '/': <Dashboard />,
  '/balanco': <Balance />,
  '/patrimonio': <NetWorth />,
  '/dividas': <Friends />,
  '/gestao': <Manage />,
}

// Depois do arranque, pede os separadores principais em segundo plano, para que trocar de
// separador continue instantâneo. Falhas aqui não importam: o `lazy` volta a pedir.
function preloadPages() {
  const run = () => {
    for (const load of [pages.Balance, pages.NetWorth, pages.Friends, pages.FriendLedger, pages.Manage, pages.ManageArea, pages.Profile]) {
      load().catch(() => {})
    }
  }
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 3000 })
  else setTimeout(run, 1500)
}

// Um link de recuperação que chegue a outra rota (ver isRecoveryLink) vai sempre parar à página
// de nova password — com a sessão temporária aberta, senão entrava-se na app sem a mudar.
// Só uma vez, ao abrir a app: depois de guardar a password, ir para "/" não pode voltar a cair aqui.
function RecoveryRedirect() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    if (isRecoveryLink && pathname !== '/nova-password') navigate('/nova-password', { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- de propósito, só no arranque
  }, [])
  return null
}

function LegalShell({ doc }) {
  return (
    <div className="mx-auto min-h-dvh max-w-2xl bg-canvas px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-10">
      <Legal doc={doc} />
    </div>
  )
}

function App() {
  useEffect(preloadPages, [])
  return (
    <AuthProvider>
      <ToastProvider>
      <BrowserRouter>
        <RecoveryRedirect />
        <Suspense fallback={<MascotSplash />}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/recuperar-password" element={<ForgotPassword />} />
          <Route path="/nova-password" element={<ResetPassword />} />
          {/* Termos e privacidade abrem sem sessão (a App Store pede um link público). */}
          <Route path="/termos" element={<LegalShell doc="terms" />} />
          <Route path="/privacidade" element={<LegalShell doc="privacy" />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/bem-vindo" element={<Onboarding />} />
            <Route path="/ano/:year" element={<YearStory />} />
            <Route element={<AppLayout tabs={TABS} />}>
              {Object.keys(TABS).map((path) => (
                <Route key={path} path={path} element={null} />
              ))}
              <Route path="/dividas/:friendId" element={<FriendLedger />} />
              <Route path="/gestao/:area" element={<ManageArea />} />
              <Route path="/perfil" element={<Profile />} />
              <Route path="/definicoes" element={<Settings />} />
              <Route path="/ajuda" element={<Help />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  )
}

export default App
