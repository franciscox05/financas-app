import { t } from '../i18n/index.js'
import { supabase } from './supabase'
import { getCurrentUserId } from './db'
import { readSaved, writeSaved } from './savedState'

// Cópia do perfil neste aparelho (ProtectedRoute): acompanha o que se muda nas Definições.
function patchSavedProfile(patch) {
  const saved = readSaved('profile')
  if (saved) writeSaved('profile', { ...saved, ...patch })
}

export async function getFullName() {
  const userId = await getCurrentUserId()
  const { data, error } = await supabase.from('profiles').select('full_name').eq('id', userId).maybeSingle()
  if (error) throw error
  return data?.full_name ?? ''
}

export async function getAvatarPath() {
  const userId = await getCurrentUserId()
  const { data, error } = await supabase.from('profiles').select('avatar_path').eq('id', userId).maybeSingle()
  if (error) throw error
  return data?.avatar_path ?? null
}

const MAX_AVATAR_BYTES = 5 * 1024 * 1024
const EXT_BY_TYPE = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }

// Caminho fixo "{userId}/avatar.ext" (upsert: substitui a anterior, mesmo que
// tivesse outra extensão — apaga-se a antiga só se a extensão mudar).
export async function uploadAvatar(file) {
  // Só os tipos que o bucket aceita (ver migração 20261109000000): `image/*` deixava passar SVG.
  const ext = EXT_BY_TYPE[file.type]
  if (!ext) throw new Error(t('prof.badImage'))
  if (file.size > MAX_AVATAR_BYTES) throw new Error(t('prof.tooBig'))
  const userId = await getCurrentUserId()
  const path = `${userId}/avatar.${ext}`

  const previous = await getAvatarPath()
  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(path, file, { upsert: true, contentType: file.type })
  if (uploadError) throw uploadError

  const { error } = await supabase.from('profiles').upsert({ id: userId, avatar_path: path })
  if (error) throw error

  if (previous && previous !== path) {
    await supabase.storage.from('avatars').remove([previous]).catch(() => {})
  }
  return path
}

// O ficheiro primeiro: o bucket é público, por isso "remover" tem de o apagar mesmo.
export async function removeAvatar() {
  const userId = await getCurrentUserId()
  const path = await getAvatarPath()
  if (!path) return
  const { error: removeError } = await supabase.storage.from('avatars').remove([path])
  if (removeError) throw removeError
  const { error } = await supabase.from('profiles').upsert({ id: userId, avatar_path: null })
  if (error) throw error
}

// Upsert: garante que funciona mesmo que a linha de perfil ainda não exista.
export async function updateFullName(fullName) {
  const userId = await getCurrentUserId()
  const { error } = await supabase.from('profiles').upsert({ id: userId, full_name: fullName.trim() || null })
  if (error) throw error
}

// Por fazer (false) primeiro, por prazo mais próximo; feitos no fim, mais recentes primeiro.
export async function listGoals() {
  const { data, error } = await supabase
    .from('goals')
    .select('*')
    .order('done')
    .order('due_on', { nullsFirst: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function createGoal({ title, dueOn }) {
  const userId = await getCurrentUserId()
  const trimmed = title.trim()
  if (!trimmed) throw new Error(t('prof.goalRequired'))
  const { data, error } = await supabase
    .from('goals')
    .insert({ user_id: userId, title: trimmed, due_on: dueOn || null })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function toggleGoalDone(id, done) {
  const { data, error } = await supabase.from('goals').update({ done }).eq('id', id).select().single()
  if (error) throw error
  return data
}

export async function deleteGoal(id) {
  const { error } = await supabase.from('goals').delete().eq('id', id)
  if (error) throw error
}

// Ordenado por `noted_on` (o dia a que a nota se refere) e, dentro do mesmo
// dia, pela ordem em que foram escritas.
export async function listNotes() {
  const { data, error } = await supabase
    .from('notes')
    .select('*')
    .order('noted_on', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

// `notedOn` é o dia a que a nota se refere (o dia aberto no calendário). Sem
// ele, a base usa o default `current_date` — hoje.
export async function createNote(body, notedOn) {
  const userId = await getCurrentUserId()
  const trimmed = body.trim()
  if (!trimmed) throw new Error(t('prof.textRequired'))
  const { data, error } = await supabase
    .from('notes')
    .insert({ user_id: userId, body: trimmed, ...(notedOn ? { noted_on: notedOn } : {}) })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function deleteNote(id) {
  const { error } = await supabase.from('notes').delete().eq('id', id)
  if (error) throw error
}

export async function updateNote(id, body) {
  const trimmed = body.trim()
  if (!trimmed) throw new Error(t('prof.textRequired'))
  const { data, error } = await supabase.from('notes').update({ body: trimmed }).eq('id', id).select().single()
  if (error) throw error
  return data
}

// Estado do onboarding do utilizador atual. Se a coluna ainda não existir na base
// de dados (migração por aplicar), trata-o como "já feito": nunca bloqueia a app.
export async function getOnboardingState() {
  const userId = await getCurrentUserId()
  const { data, error } = await supabase
    .from('profiles')
    .select('onboarded_at, locale, currency, preferences')
    .eq('id', userId)
    .maybeSingle()
  if (error) return { onboarded: true, locale: null, currency: null, preferences: null }
  return {
    onboarded: !data || Boolean(data.onboarded_at),
    locale: data?.locale ?? null,
    currency: data?.currency ?? null,
    preferences: data?.preferences ?? null,
  }
}

// Junta `patch` às preferências guardadas (jsonb), sem apagar as outras chaves
// (o onboarding guarda lá `goals` e `template`). Lê antes de escrever: o
// PostgREST não faz merge de jsonb sozinho.
export async function savePreferences(patch) {
  const userId = await getCurrentUserId()
  const { data, error } = await supabase.from('profiles').select('preferences').eq('id', userId).maybeSingle()
  if (error) throw error
  const base = data?.preferences && typeof data.preferences === 'object' ? data.preferences : {}
  const preferences = { ...base, ...patch }
  const { error: saveError } = await supabase.from('profiles').upsert({ id: userId, preferences })
  if (saveError) throw saveError
  patchSavedProfile({ preferences })
}

// Guarda o idioma e a moeda no perfil (o ProtectedRoute volta a aplicá-los ao
// entrar). Upsert: funciona mesmo que a linha de perfil ainda não exista.
export async function saveLocalePreferences({ locale, currency }) {
  const userId = await getCurrentUserId()
  const { error } = await supabase.from('profiles').upsert({ id: userId, locale, currency })
  if (error) throw error
  patchSavedProfile({ locale, currency })
}

// Lembrete diário: hora (0-23, Lisboa; 23 por omissão) e se é escolhida automaticamente.
// `select('*')` porque as colunas podem ainda não existir (migração por aplicar):
// sem a da hora devolve null (a UI esconde-se); sem a do automático, `auto` é null.
function toReminder(row) {
  if (row && row.reminder_hour === undefined) return null
  return { hour: row?.reminder_hour ?? 23, auto: row ? (row.reminder_auto ?? null) : null }
}

export async function getReminder() {
  const userId = await getCurrentUserId()
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
  return error ? null : toReminder(data)
}

// `patch`: { reminder_hour } e/ou { reminder_auto }. Devolve o que ficou gravado, porque
// ao ligar o automático é a base de dados que calcula a hora.
export async function saveReminder(patch) {
  const userId = await getCurrentUserId()
  const { data, error } = await supabase.from('profiles').upsert({ id: userId, ...patch }).select('*').single()
  if (error) throw error
  return toReminder(data)
}

// Apaga a conta e tudo o que lhe pertence, para sempre. A fotografia sai primeiro: está no Storage, que
// só a deixa apagar ao dono com a sessão aberta.
export async function deleteAccount() {
  const userId = await getCurrentUserId()
  const avatars = supabase.storage.from('avatars')
  const { data: files, error: listError } = await avatars.list(userId)
  if (listError) throw listError
  if (files.length > 0) {
    const { error: removeError } = await avatars.remove(files.map((f) => `${userId}/${f.name}`))
    if (removeError) throw removeError
  }
  const { error } = await supabase.rpc('delete_my_account')
  if (error) throw error
}

// Cria contas e categorias escolhidas e marca o onboarding como feito (função SQL transacional).
export async function completeOnboarding(payload) {
  const { error } = await supabase.rpc('complete_onboarding', { p_payload: payload })
  // Já estava feito (noutro aparelho, ou a resposta perdeu-se): segue para a app.
  if (error && error.message !== 'onboarding already completed') throw error
}
