// Definições da app que mudam contas ou aspeto. Vivem em `profiles.preferences`
// (jsonb, já existente: o onboarding guarda lá `goals` e `template`), por isso
// acompanham a conta entre aparelhos sem precisar de migração. O tema também
// fica no localStorage para ser aplicado antes de a sessão carregar (sem
// "piscar" de claro para escuro ao abrir a app).
//
// - `theme`: 'system' | 'light' | 'dark'.
// - `lendingInTotals`: false (omissão) = empréstimos e devoluções a amigos ficam
//   FORA dos ganhos e gastos do mês (só a tua parte é gasto teu); true = contam
//   como qualquer outro movimento (o que sai da conta é gasto, o que entra é ganho).
// - `notify`: { daily, monthly, friends } — que notificações push recebe (as
//   Edge Functions leem o mesmo campo).

const THEME_KEY = 'stingy.theme'
const THEMES = ['system', 'light', 'dark']

const NOTIFY_DEFAULTS = { daily: true, monthly: true, friends: true }
const DEFAULTS = { theme: 'system', lendingInTotals: false, notify: NOTIFY_DEFAULTS }

let current = { ...DEFAULTS, theme: readStoredTheme() }
const listeners = new Set()

function readStoredTheme() {
  try {
    const v = globalThis.localStorage?.getItem(THEME_KEY)
    return THEMES.includes(v) ? v : 'system'
  } catch {
    return 'system'
  }
}

export function normalizeSettings(raw) {
  const p = raw && typeof raw === 'object' ? raw : {}
  const n = p.notify && typeof p.notify === 'object' ? p.notify : {}
  return {
    theme: THEMES.includes(p.theme) ? p.theme : DEFAULTS.theme,
    lendingInTotals: p.lendingInTotals === true,
    // Sem valor = ligada (igual a supabase/functions/_shared/notifyPrefs.js).
    notify: {
      daily: n.daily !== false,
      monthly: n.monthly !== false,
      friends: n.friends !== false,
    },
  }
}

export function getSettings() {
  return current
}

// Aplica (em memória e no ecrã) as definições vindas do perfil ou do ecrã de
// Definições. Não grava no servidor: isso é `savePreferences` em profileDb.js.
export function applySettings(next) {
  current = normalizeSettings({ ...current, ...next })
  applyTheme(current.theme)
  for (const fn of listeners) fn(current)
}

export function subscribeSettings(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function applyTheme(theme) {
  try {
    if (theme === 'system') globalThis.localStorage?.removeItem(THEME_KEY)
    else globalThis.localStorage?.setItem(THEME_KEY, theme)
  } catch {
    // sem localStorage (navegação privada): o tema vale só para esta sessão
  }
  const root = globalThis.document?.documentElement
  if (!root) return
  if (theme === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', theme)
  // Cor da barra de estado do iPhone/Android a acompanhar o tema escolhido.
  const dark =
    theme === 'dark' || (theme === 'system' && globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches)
  for (const meta of globalThis.document.querySelectorAll('meta[name="theme-color"]')) {
    if (theme === 'system') {
      meta.setAttribute('content', meta.media.includes('dark') ? '#000000' : '#f2f2f7')
    } else {
      meta.setAttribute('content', dark ? '#000000' : '#f2f2f7')
    }
  }
}

// Categorias tal como as contas do mês as devem ver. Com `lendingInTotals`, as
// categorias de empréstimo/devolução deixam de ser especiais e contam como as
// outras; sem ela, ficam como estão (fora dos ganhos e gastos).
export function categoriesForTotals(categories, settings = current) {
  if (!settings.lendingInTotals) return categories ?? []
  return (categories ?? []).map((c) => (c.is_lending ? { ...c, is_lending: false } : c))
}

// Divisões com amigos: só se tira a parte do amigo do gasto quando os
// empréstimos ficam fora das contas. Com `lendingInTotals` conta o valor inteiro.
export function splitFriendShares(settings = current) {
  return !settings.lendingInTotals
}
