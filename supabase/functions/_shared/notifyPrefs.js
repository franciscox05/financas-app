// Preferências de notificação por tipo, em `profiles.preferences.notify`
// (Definições > Notificações). Sem valor = ligada: quem nunca mexeu continua a
// receber tudo como antes. Lógica pura, testada em src/lib/notifyPrefs.test.js.
//
// Tipos: 'daily' (lembrete diário), 'monthly' (resumo do mês), 'friends'
// (pedidos de amizade e movimentos partilhados).
export const NOTIFY_TYPES = ['daily', 'monthly', 'friends']

export function wantsNotification(preferences, type) {
  const notify = preferences && typeof preferences === 'object' ? preferences.notify : null
  if (!notify || typeof notify !== 'object') return true
  return notify[type] !== false
}
