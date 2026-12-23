// Texto de um erro para mostrar no ecrã: nunca o erro técnico em bruto.
import { getLanguage, t } from '../i18n/index.js'
import { serverMessageInEnglish } from './serverMessages.js'

// O postgrest-js entrega falhas do fetch como "TypeError: <texto do browser>"; o auth-js sem prefixo.
const NETWORK = /^TypeError: |failed to fetch|load failed|networkerror when attempting to fetch|fetch failed|network connection was lost/i
// Códigos do Postgres e do PostgREST. P0001 é o das nossas funções, já escritas para a pessoa ler.
const SERVER_CODE = /^([0-9A-Z]{5}|PGRST\d+)$/
const BUG = /^(TypeError|ReferenceError|SyntaxError|RangeError)$/

export function errorText(err) {
  const message = err?.message ?? ''
  if (NETWORK.test(message) || (err && globalThis.navigator?.onLine === false)) return t('err.network')
  const code = err?.code ?? ''
  if (code !== 'P0001' && (SERVER_CODE.test(code) || BUG.test(err?.name))) return t('err.generic')
  return getLanguage() === 'pt' ? message : serverMessageInEnglish(message)
}
