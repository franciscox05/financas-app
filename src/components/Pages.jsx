import { Activity, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigationType } from 'react-router-dom'
import ErrorBoundary from './ErrorBoundary'

// Posição do scroll de cada página: um separador volta a abrir onde estava, e "Voltar" também. Uma
// página aberta de novo começa em cima.
function useScrollPositions(tabs) {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()
  const positions = useRef(new Map())
  const current = useRef(pathname)

  useEffect(() => {
    const onScroll = () => positions.current.set(current.current, window.scrollY)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useLayoutEffect(() => {
    if (current.current === pathname) return
    current.current = pathname
    const keep = pathname in tabs || navigationType === 'POP'
    window.scrollTo(0, (keep && positions.current.get(pathname)) || 0)
  }, [pathname, navigationType, tabs])
}

// As páginas dos separadores (`tabs`: { caminho: elemento }) ficam montadas depois de abertas a primeira
// vez: voltar a um separador é instantâneo, com o que lá estava, e os dados atualizam-se por trás
// (o <Activity> pára os efeitos das escondidas e volta a corrê-los ao mostrá-las). As outras páginas
// abrem de novo de cada vez. Mudar `resetKey` recomeça todas.
export default function Pages({ tabs, resetKey }) {
  const { pathname } = useLocation()
  const [visited, setVisited] = useState([])
  const isTab = pathname in tabs
  if (isTab && !visited.includes(pathname)) setVisited([...visited, pathname])
  useScrollPositions(tabs)

  return (
    <>
      {visited.map((path) => (
        <Activity key={path} mode={path === pathname ? 'visible' : 'hidden'}>
          <Page resetKey={resetKey}>{tabs[path]}</Page>
        </Activity>
      ))}
      {!isTab && (
        <Page key={pathname} resetKey={resetKey}>
          <Outlet />
        </Page>
      )}
    </>
  )
}

function Page({ resetKey, children }) {
  return (
    <div className="space-y-6">
      <ErrorBoundary key={resetKey}>
        {/* As páginas carregam por partes (App.jsx); enquanto o pedaço chega fica vazio por baixo das
            barras. Normalmente é instantâneo: App.jsx pede-as todas logo a seguir ao arranque. */}
        <Suspense fallback={null}>{children}</Suspense>
      </ErrorBoundary>
    </div>
  )
}
