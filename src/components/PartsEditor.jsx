import { Check, Lock, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { errorText } from '../lib/errorText'
import { t } from '../i18n'
import { currencySymbol, eur } from '../lib/format'
import { emptyPart, fromCents, remainingCents, toCents } from '../lib/parts'

const fieldClass =
  'w-full min-w-0 rounded-control border-0 bg-fill px-3 text-label focus:ring-2 focus:ring-accent'

// Lista de partes de um registo (ver lib/parts.js). Cada parte: valor,
// descrição e um só seletor "para quê / para quem" — categorias tuas e, num
// gasto, as pessoas por quem pagaste (fica como empréstimo na ficha delas).
// Em baixo diz quanto falta distribuir até bater com o total.
export default function PartsEditor({ totalCents, type, categories, friends, parts, onChange, onCreateFriend }) {
  // Parte onde se está a escrever o nome de um amigo novo (só no registo rápido).
  const [newFriendFor, setNewFriendFor] = useState(null)
  const [newFriendName, setNewFriendName] = useState('')
  const [newFriendError, setNewFriendError] = useState('')
  const [creatingFriend, setCreatingFriend] = useState(false)
  const own = categories.filter((c) => c.type === type && !c.is_lending)
  const left = remainingCents(totalCents, parts)

  function update(key, patch) {
    onChange(parts.map((p) => (p.key === key ? { ...p, ...patch } : p)))
  }

  async function createFriendFor(key) {
    if (creatingFriend) return
    setCreatingFriend(true)
    try {
      const created = await onCreateFriend(newFriendName.trim())
      update(key, { friendId: created.id, categoryId: '' })
      setNewFriendFor(null)
      setNewFriendName('')
      setNewFriendError('')
    } catch (err) {
      setNewFriendError(errorText(err))
    } finally {
      setCreatingFriend(false)
    }
  }

  function pick(key, value) {
    if (value === '__new__') {
      setNewFriendFor(key)
      return
    }
    setNewFriendFor(null)
    if (value.startsWith('friend:')) update(key, { friendId: value.slice(7), categoryId: '' })
    else update(key, { categoryId: value, friendId: '' })
  }

  // Valor igual para todas as partes que se podem mexer; os cêntimos que sobram ficam na
  // primeira. Uma parte que já tem mais preso a amigos do que a quota fica a 0 e o resto
  // reparte-se pelas outras (para a soma bater sempre com o total).
  function splitEqually() {
    const lockedTotal = parts.reduce((sum, p) => sum + (p.locked ? toCents(p.amount) : 0), 0)
    let pool = totalCents - lockedTotal
    let active = parts.filter((p) => !p.locked)
    if (active.length === 0 || pool <= 0) return
    const fixed = new Map() // key -> cêntimos já decididos (partes cuja parte presa passa a quota)
    for (;;) {
      const share = Math.floor(pool / active.length)
      const over = active.filter((p) => (p.lockedCents || 0) >= share)
      if (over.length === 0 || over.length === active.length) {
        if (over.length === active.length) {
          // Todas já passam a quota: nada a repartir de forma igual.
          return
        }
        break
      }
      for (const p of over) {
        fixed.set(p.key, 0)
        pool -= p.lockedCents || 0
      }
      active = active.filter((p) => !over.includes(p))
    }
    const each = Math.floor(pool / active.length)
    const extra = pool - each * active.length
    let first = true
    onChange(
      parts.map((p) => {
        if (p.locked) return p
        if (fixed.has(p.key)) return { ...p, amount: '0.00' }
        const cents = each + (first ? extra : 0) - (p.lockedCents || 0)
        first = false
        return { ...p, amount: fromCents(Math.max(0, cents)).toFixed(2) }
      }),
    )
  }

  function add() {
    onChange([...parts, emptyPart({ amount: left > 0 ? fromCents(left).toFixed(2) : '' })])
  }

  return (
    <div className="space-y-2">
      <ol className="space-y-2">
        {parts.map((p, i) => (
          <li key={p.key} className="space-y-2 rounded-control border-[0.5px] border-separator p-3">
            {p.locked ? (
              <div className="flex items-start gap-2 text-[0.9375rem]">
                <Lock size={16} className="mt-0.5 shrink-0 text-label-2" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-label">{p.note || t('parts.partN', { n: i + 1 })}</p>
                  <p className="text-[0.8125rem] text-label-2">{t('parts.lockedPerson', { name: p.friendName || '—' })}</p>
                </div>
                <span className="amount shrink-0 font-semibold text-label">{eur(Number(p.amount))}</span>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    placeholder={currencySymbol()}
                    aria-label={t('parts.amountN', { n: i + 1 })}
                    value={p.amount}
                    onChange={(e) => update(p.key, { amount: e.target.value })}
                    className={`${fieldClass} amount w-28! shrink-0 font-semibold`}
                  />
                  <input
                    type="text"
                    placeholder={t('parts.notePlaceholder')}
                    aria-label={t('parts.noteN', { n: i + 1 })}
                    value={p.note}
                    onChange={(e) => update(p.key, { note: e.target.value })}
                    className={fieldClass}
                  />
                  {parts.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onChange(parts.filter((x) => x.key !== p.key))}
                      aria-label={t('parts.removeN', { n: i + 1 })}
                      className="flex size-11 shrink-0 items-center justify-center rounded-full text-label-2"
                    >
                      <Trash2 size={18} aria-hidden="true" />
                    </button>
                  )}
                </div>
                <select
                  aria-label={t('parts.forWhatN', { n: i + 1 })}
                  value={p.friendId ? `friend:${p.friendId}` : p.categoryId}
                  onChange={(e) => pick(p.key, e.target.value)}
                  className={fieldClass}
                >
                  <option value="">{t('parts.pick')}</option>
                  <optgroup label={t('parts.forMe')}>
                    {own.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                  {type === 'expense' && (friends.length > 0 || onCreateFriend) && (
                    <optgroup label={t('parts.forSomeone')}>
                      {friends.map((f) => (
                        <option key={f.id} value={`friend:${f.id}`}>
                          {f.name}
                        </option>
                      ))}
                      {onCreateFriend && <option value="__new__">{t('parts.newFriend')}</option>}
                    </optgroup>
                  )}
                </select>
                {newFriendFor === p.key && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      autoFocus
                      placeholder={t('parts.newFriendName')}
                      aria-label={t('parts.newFriendName')}
                      value={newFriendName}
                      onChange={(e) => setNewFriendName(e.target.value)}
                      className={fieldClass}
                    />
                    <button
                      type="button"
                      disabled={!newFriendName.trim() || creatingFriend}
                      onClick={() => createFriendFor(p.key)}
                      className="min-h-11 shrink-0 rounded-control bg-accent-fill px-3 text-[0.8125rem] font-semibold text-white disabled:opacity-40"
                    >
                      {t('parts.newFriendCreate')}
                    </button>
                  </div>
                )}
                {newFriendFor === p.key && newFriendError && (
                  <p className="text-[0.8125rem] leading-snug text-negative">{newFriendError}</p>
                )}
                {p.friendId && (
                  <p className="text-[0.8125rem] leading-snug text-label-2">
                    {t('parts.personHint', { name: friends.find((f) => f.id === p.friendId)?.name ?? '' })}
                  </p>
                )}
                {p.lockedCents > 0 && (
                  <p className="text-[0.8125rem] leading-snug text-label-2">
                    {t('parts.lockedShare', { value: eur(fromCents(p.lockedCents)), names: (p.lockedNames ?? []).join(', ') })}
                  </p>
                )}
              </>
            )}
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={add}
            className="flex min-h-11 items-center gap-1 rounded-control bg-fill px-3 text-[0.8125rem] font-semibold text-label"
          >
            <Plus size={16} strokeWidth={2.4} aria-hidden="true" /> {t('parts.add')}
          </button>
          {parts.filter((p) => !p.locked).length > 1 && totalCents > 0 && (
            <button
              type="button"
              onClick={splitEqually}
              className="min-h-11 rounded-control bg-fill px-3 text-[0.8125rem] font-semibold text-label"
            >
              {t('parts.equal')}
            </button>
          )}
        </div>
        <p
          aria-live="polite"
          className={`amount flex items-center gap-1 text-[0.8125rem] font-medium ${
            left === 0 ? 'text-positive' : left < 0 ? 'text-negative' : 'text-label-2'
          }`}
        >
          {left === 0 ? (
            <>
              <Check size={15} aria-hidden="true" /> {t('parts.allSet', { total: eur(fromCents(totalCents)) })}
            </>
          ) : left > 0 ? (
            t('parts.left', { value: eur(fromCents(left)) })
          ) : (
            t('parts.over', { value: eur(fromCents(-left)) })
          )}
        </p>
      </div>
    </div>
  )
}
