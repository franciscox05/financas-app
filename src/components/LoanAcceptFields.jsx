import { t } from '../i18n'
import { useEffect, useState } from 'react'
import { listAccounts, listCategories } from '../lib/db'
import { defaultLendingCategoryId } from '../lib/repaymentInput'
import { inputClass, labelClass } from './ui/styles'

// Aceitar um empréstimo de dinheiro de um amigo ligado: em que conta entrou (`type` 'income')
// ou de que conta saiu ('expense'). A categoria é sempre a de empréstimos/devoluções desse tipo,
// como em "Nova dívida": o dinheiro não conta como ganho nem como gasto. Entrega ao pai
// {ready, accountId, categoryId} via onChange.
export default function LoanAcceptFields({ type, idPrefix, disabled, onChange }) {
  const [accounts, setAccounts] = useState([])
  const [categoryId, setCategoryId] = useState('')
  const [accountId, setAccountId] = useState('')
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    Promise.all([listAccounts(), listCategories()])
      .then(([accs, cats]) => {
        if (cancelled) return
        setAccounts(accs)
        setAccountId((prev) => prev || (accs[0]?.id ?? ''))
        setCategoryId(defaultLendingCategoryId(cats, type))
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [type])

  let problem = ''
  if (!loading) {
    if (failed) problem = t('sheet.accountsFailed')
    else if (accounts.length === 0) problem = t('sheet.needAccount')
    else if (!categoryId) problem = t('sheet.noLendingCategory')
  }
  const ready = !loading && !problem && Boolean(accountId) && Boolean(categoryId)

  useEffect(() => {
    onChange({ ready, accountId: accountId || null, categoryId: categoryId || null })
  }, [ready, accountId, categoryId, onChange])

  if (problem) {
    return (
      <p role="alert" className="text-sm text-negative">
        {problem}
      </p>
    )
  }

  return (
    <div className="min-w-0">
      <label htmlFor={`${idPrefix}-account`} className={labelClass}>
        {t(type === 'income' ? 'sheet.intoWhichAccount' : 'sheet.fromWhichAccount')}
      </label>
      <select
        id={`${idPrefix}-account`}
        value={accountId}
        disabled={disabled || loading}
        onChange={(e) => setAccountId(e.target.value)}
        className={inputClass}
      >
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
    </div>
  )
}
