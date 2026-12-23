import { RefreshCw, UserCircle2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { onAvatarChanged } from '../lib/avatarEvents'
import { today } from '../lib/dates'
import { clearAccountsAndCategoriesCache } from '../lib/db'
import { refreshLiveData, subscribeLiveUpdates } from '../lib/liveUpdates'
import { getAvatarPath } from '../lib/profileDb'
import { supabase } from '../lib/supabase'
import { hasUnsavedInput } from '../lib/typing'
import { usePullToRefresh } from '../lib/usePullToRefresh'
import BottomNav from './BottomNav'
import BrandMark from './BrandMark'
import ConnectionBanner from './ConnectionBanner'
import NotificationToggle from './NotificationToggle'
import Pages from './Pages'
import PrivacyToggle from './PrivacyToggle'
import { getLanguage, t, useT } from '../i18n'

// Nome da página no separador do browser.
const TITLES = {
  '/': 'nav.register',
  '/balanco': 'nav.balance',
  '/patrimonio': 'nav.networth',
  '/dividas': 'nav.friends',
  '/gestao': 'nav.manage',
  '/perfil': 'nav.profile',
  '/definicoes': 'set.title',
  '/ajuda': 'set.help',
}

// A partir de quantos px de scroll aparece a linha por baixo do topo.
const LARGE_TITLE_SCROLL = 44

export default function AppLayout({ tabs }) {
  const { user } = useAuth()
  const location = useLocation()
  // Subscreve o idioma: ao mudar, as barras redesenham-se e as páginas recomeçam
  // (a `resetKey` inclui o idioma), com os textos novos.
  useT()
  const [scrolled, setScrolled] = useState(false)
  const language = getLanguage()

  useEffect(() => {
    const key = TITLES[location.pathname] ?? TITLES[`/${location.pathname.split('/')[1]}`]
    document.title = key ? `${t(key)} · Stingy` : 'Stingy'
  }, [location.pathname, language])

  // Só guarda um booleano (passou ou não o limiar), por isso o scroll não
  // provoca renders a cada frame — só quando o estado muda de facto.
  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > LARGE_TITLE_SCROLL)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [location.pathname])

  const [avatarPath, setAvatarPath] = useState(null)
  // Incrementar recomeça todas as páginas do zero (ver Pages.jsx).
  const [reloadKey, setReloadKey] = useState(0)
  const contentRef = useRef(null)
  const indicatorRef = useRef(null)
  const { refreshing, armed } = usePullToRefresh(
    () => {
      clearAccountsAndCategoriesCache()
      refreshLiveData() // as páginas voltam a ler os dados sem perder o mês nem os filtros escolhidos
    },
    { contentRef, indicatorRef },
  )
  const pullReady = refreshing || armed

  // Pedidos e movimentos chegam ao vivo; ao voltar à app (iOS suspende o websocket em segundo
  // plano) volta-se a ligar e recarrega-se o que se perdeu. `visibilitychange` sozinho não é
  // fiável numa PWA iOS suspensa há muito tempo — `pageshow` cobre a restauração do bfcache e
  // `focus` cobre voltar de outra app/aba sem um `visibilitychange` claro.
  // Voltar à app dispara os três, por isso junta-se tudo num só recarregamento. `online` é o mesmo
  // caso: enquanto não houve rede pode ter mudado alguma coisa.
  // S2-5 (auditoria de 15/11): a PWA fica viva dias em segundo plano e várias páginas escolhem o mês
  // ao abrir. Se o dia mudou recomeçam-se as páginas, a não ser que haja alguma coisa por gravar
  // (fica para a próxima vez).
  const dayRef = useRef(today())
  useEffect(() => {
    let off = subscribeLiveUpdates(user.id)
    let lastResume = 0
    function onResume() {
      if (document.visibilityState !== 'visible' || Date.now() - lastResume < 1000) return
      lastResume = Date.now()
      off()
      off = subscribeLiveUpdates(user.id)
      refreshLiveData()
      const now = today()
      if (now !== dayRef.current && !hasUnsavedInput()) {
        dayRef.current = now
        setReloadKey((k) => k + 1)
      }
    }
    document.addEventListener('visibilitychange', onResume)
    const events = ['focus', 'pageshow', 'online']
    for (const name of events) window.addEventListener(name, onResume)
    return () => {
      document.removeEventListener('visibilitychange', onResume)
      for (const name of events) window.removeEventListener(name, onResume)
      off()
    }
  }, [user.id])

  // Foto de perfil no cabeçalho: busca-se ao montar e volta a buscar-se quando
  // o Perfil avisa que mudou (AppLayout fica montado durante toda a sessão,
  // nunca recarrega sozinho ao navegar). Falha silenciosa: sem foto, fica o
  // ícone genérico de sempre.
  useEffect(() => {
    let cancelled = false
    function load() {
      getAvatarPath()
        .then((path) => {
          if (!cancelled) setAvatarPath(path)
        })
        .catch(() => {})
    }
    load()
    const off = onAvatarChanged(load)
    return () => {
      cancelled = true
      off()
    }
  }, [user.id])

  const avatarUrl = avatarPath && supabase.storage.from('avatars').getPublicUrl(avatarPath).data.publicUrl

  return (
    // O +1px torna o documento sempre ligeiramente "scrollável". No iOS (PWA),
    // quando a página não faz scroll o ecrã útil encolhe e a barra fixa fica
    // a meio do ecrã (só acontecia em páginas curtas, como as Dívidas).
    <div className="min-h-[calc(100lvh+1px)] bg-canvas text-label">
      {/* Folga extra além do que o iOS reporta como safe-area-inset-top: num
          ecrã (iPhone 17 Pro) o cabeçalho ficava tapado pela zona da
          câmara/Dynamic Island mesmo respeitando o mínimo reportado — um
          screenshot não mostra isto (captura o conteúdo completo, não o que
          fica fisicamente coberto), por isso só se vê ao vivo no aparelho.
          0.75rem não chegou; 1.5rem resolveu no 17 Pro mas ficou com
          espaço a mais num 15 Pro — 1.1rem é o meio-termo a testar agora.
          Fixo no topo (sticky), como a BottomNav no fundo: ao fazer scroll o
          conteúdo deixava de passar por trás do relógio/Dynamic Island. Sem
          backdrop-blur pelo mesmo motivo da BottomNav (fantasma no Safari iOS)
          — `material-bar` é opaco por omissão, ver index.css.
          Redesenho 2026-11: o padding de cima (a parte afinada no aparelho)
          ficou igual; a barra em si passou a ter 44 px, com o título do ecrã
          ao centro (aparece quando o título grande sai de vista) e as ações
          com alvos de 44 px. A linha de baixo só se vê depois de haver scroll. */}
      <header
        className={`material-bar sticky top-0 z-20 flex items-center justify-between gap-2 border-b-[0.5px] px-4 pb-1 pt-[calc(max(1rem,env(safe-area-inset-top))+1.1rem)] transition-[border-color] duration-200 ${
          scrolled ? 'border-separator' : 'border-transparent'
        }`}
      >
        {/* Topo (2026-11-21): marca à esquerda; à direita as ações num grupo e a foto de perfil
            no fim. Sem título do ecrã: o separador ativo da barra de baixo já diz onde se está. */}
        <Link to="/" aria-label={t('nav.home')} className="pressable flex h-11 min-w-0 items-center justify-self-start rounded-full">
          <BrandMark size={32} text="Stingy" />
        </Link>
        <div className="flex h-11 items-center justify-end gap-1">
          <div className="flex items-center rounded-full bg-fill">
            <PrivacyToggle />
            <NotificationToggle />
          </div>
          <Link
            to="/perfil"
            aria-label={t('nav.profile')}
            className="pressable flex size-11 shrink-0 items-center justify-center rounded-full text-label-2"
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt="" className="size-9 rounded-full object-cover ring-2 ring-fill" />
            ) : (
              <UserCircle2 size={30} strokeWidth={1.6} aria-hidden="true" />
            )}
          </Link>
        </div>
      </header>

      {/* Indicador do "puxar para atualizar". Contentor com altura 0 (não empurra nada); o hook
          move o indicador e o <main> só com transform, direto no DOM, a cada frame. Fica por baixo
          do cabeçalho (z-10 < z-20), por isso parece sair de trás dele. O ícone roda com o dedo
          (--ptr-rotate) e fica verde, com um pequeno "pop", quando já basta largar. */}
      <div className="relative z-10 h-0" role="status">
        <div
          ref={indicatorRef}
          className="material-float absolute top-0 left-1/2 flex size-9 items-center justify-center rounded-full opacity-0 shadow-[var(--shadow-raised)] will-change-transform"
          style={{ transform: 'translate3d(-50%, -36px, 0) scale(0.5)' }}
        >
          <span
            className={`flex transition-transform duration-200 ease-out ${pullReady ? 'scale-110' : 'scale-100'}`}
          >
            <RefreshCw
              size={17}
              strokeWidth={2.25}
              className={`transition-colors duration-200 ${pullReady ? 'text-accent' : 'text-label-3'} ${refreshing ? 'motion-safe:animate-spin' : ''}`}
              style={refreshing ? undefined : { transform: 'rotate(var(--ptr-rotate, 0deg))' }}
            />
          </span>
          <span className="sr-only">{refreshing ? t('ptr.refreshing') : ''}</span>
        </div>
      </div>

      <ConnectionBanner />

      <main
        ref={contentRef}
        className="mx-auto max-w-md px-4 pt-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))]"
      >
        <Pages tabs={tabs} resetKey={`${reloadKey}:${language}`} />
      </main>

      <BottomNav />
    </div>
  )
}
