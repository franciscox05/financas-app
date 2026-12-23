import { createClient } from '@supabase/supabase-js'
import { sharedFetch } from './sharedFetch'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY — configure .env.local')
}

// Lido antes de criar o cliente: ao arrancar, o supabase-js consome o token do URL e limpa-o.
// Se o Supabase mandar o link de recuperação para a raiz (redirect não autorizado → Site URL),
// a app sabe na mesma que tem de pedir a nova password em vez de entrar diretamente.
export const isRecoveryLink = /type=recovery/.test(window.location.hash + window.location.search)

// Um link de email já usado ou fora de prazo volta com o erro no URL; o Login explica-o.
export const authLink = { expired: /[#&]error_code=otp_expired/.test(window.location.hash) }

// Nome por omissão da supabase-js, escrito aqui para se poder ler a sessão guardada (em baixo).
const storageKey = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { storageKey },
  global: { fetch: sharedFetch },
})

// Sem rede, o `signOut` devolve erro e deixa a sessão no aparelho: isto tira-a de lá na mesma.
export function dropStoredSession() {
  try {
    localStorage.removeItem(storageKey)
  } catch {
    // sem armazenamento não há sessão guardada
  }
}

// A sessão que ficou neste aparelho, sem esperar por nada: `getSession()` renova primeiro o token
// expirado, o que sem rede demora até 30 segundos. Só serve para abrir a app já com a última leitura;
// quem dá acesso aos dados continua a ser o servidor, com um token válido.
export function storedSession() {
  try {
    const session = JSON.parse(localStorage.getItem(storageKey))
    return session?.user ? session : null
  } catch {
    return null
  }
}
