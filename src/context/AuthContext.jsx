import { createContext, useContext, useEffect, useState } from 'react'
import { clearAccountsAndCategoriesCache } from '../lib/db'
import { clearEntryDraft } from '../lib/entryDraft'
import { unsubscribeFromPush } from '../lib/push'
import { clearSaved, setSavedOwner } from '../lib/savedState'
import { dropStoredSession, storedSession, supabase } from '../lib/supabase'

const AuthContext = createContext(null)

// O que esta conta deixou no aparelho: leituras guardadas, rascunho do Registo e listas em memória.
function forgetLocalData() {
  clearAccountsAndCategoriesCache()
  clearEntryDraft()
  clearSaved()
}

export function AuthProvider({ children }) {
  // Começa com a sessão guardada, para a app abrir logo; `getSession` confirma-a a seguir.
  // undefined = ainda a carregar.
  const [session, setSession] = useState(() => storedSession() ?? undefined)
  const [recovering, setRecovering] = useState(false) // entrou por um link de recuperação, confirmado pelo servidor

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        // Sem rede para renovar o token fica a sessão guardada: dá para ver a última leitura.
        if (error?.name !== 'AuthRetryableFetchError') setSession(data.session)
        else setSession((current) => current ?? null)
      })
      .catch(() => setSession((current) => current ?? null))

    const { data: subscription } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'INITIAL_SESSION') return // já tratado por getSession
      if (event === 'SIGNED_OUT') forgetLocalData()
      setRecovering((current) => event === 'PASSWORD_RECOVERY' || (current && event !== 'SIGNED_OUT'))
      setSession(newSession)
    })

    return () => subscription.subscription.unsubscribe()
  }, [])

  // Antes de desenhar as páginas, que leem logo o que ficou guardado deste utilizador.
  setSavedOwner(session?.user.id)

  const value = {
    session,
    user: session?.user ?? null,
    loading: session === undefined,
    recovering,
    signUp: (email, password, fullName) =>
      supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      }),
    signIn: (email, password) => supabase.auth.signInWithPassword({ email, password }),
    // Só neste aparelho: os outros continuam com a sessão aberta. As notificações desta conta deixam
    // de chegar aqui (tem de ser antes de sair: depois já não há permissão para apagar a subscrição).
    signOut: async () => {
      if (window.Notification?.permission === 'granted') {
        const giveUp = new Promise((resolve) => setTimeout(resolve, 4000)) // rede fraca: sai na mesma
        await Promise.race([unsubscribeFromPush().catch(() => {}), giveUp])
      }
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      if (!error) return // o resto faz-se no evento SIGNED_OUT
      dropStoredSession()
      forgetLocalData()
      setSession(null)
    },
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return ctx
}
