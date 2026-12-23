import { t } from '../i18n'
import { useEffect, useMemo, useState } from 'react'
import { listAccounts, listCategories } from '../lib/db'
import { defaultAccountId } from '../lib/defaultAccount'
import { defaultLendingCategoryId, lendingCategories } from '../lib/repaymentInput'
import { settlementOptions } from '../lib/settlementOptions'
import ChoiceList from './ui/ChoiceList'
import { inputClass, labelClass } from './ui/styles'

// "Como foi pago?" para quem aceita uma devolução: forma + (se banco) conta e
// categoria. Entrega `value` ao pai via onChange e diz se já pode submeter (com banco e
// categoryId null falta a categoria de empréstimos/devoluções: o pai cria-a).
// `kind` é o tipo do movimento do ponto de vista de quem aceita. `initialSettlement`
// pré-seleciona a opção que o remetente indicou (continua editável).
export default function SettlementFields({ kind, idPrefix, disabled, onChange, initialSettlement = '' }) {
  const [settlement, setSettlement] = useState(initialSettlement)
  const [accounts, setAccounts] = useState([])
  const [categories, setCategories] = useState([])
  const [loadingLists, setLoadingLists] = useState(false)
  const [listsFailed, setListsFailed] = useState(false)
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')

  const type = kind === 'repaid_to_me' ? 'income' : 'expense'
  // Só categorias de empréstimos/devoluções: noutra, a devolução contava como ganho ou gasto.
  const categoryOptions = useMemo(() => lendingCategories(categories, type), [categories, type])

  // Só carrega contas/categorias quando escolhe "banco".
  const wantsBank = settlement === 'bank'
  useEffect(() => {
    if (!wantsBank) return
    let cancelled = false
    setLoadingLists(true)
    setListsFailed(false)
    Promise.all([listAccounts(), listCategories()])
      .then(([accs, cats]) => {
        if (cancelled) return
        setAccounts(accs)
        setCategories(cats)
        setAccountId((prev) => prev || defaultAccountId(accs, type))
        setCategoryId((prev) => defaultLendingCategoryId(cats, type, prev))
      })
      .catch(() => {
        if (!cancelled) setListsFailed(true)
      })
      .finally(() => {
        if (!cancelled) setLoadingLists(false)
      })
    return () => {
      cancelled = true
    }
  }, [wantsBank, type])

  let problem = ''
  if (wantsBank && !loadingLists) {
    if (listsFailed) problem = t('sheet.accountsFailed')
    else if (accounts.length === 0) problem = t('sheet.noAccounts')
  }

  const ready = settlement === 'offset' || (wantsBank && !loadingLists && !problem && Boolean(accountId))

  // Avisa o pai sempre que a escolha muda.
  useEffect(() => {
    onChange({
      ready,
      settlement,
      accountId: wantsBank ? accountId : null,
      categoryId: (wantsBank && categoryId) || null,
    })
  }, [ready, settlement, wantsBank, accountId, categoryId, onChange])

  return (
    <div className="space-y-3">
      <ChoiceList
        name={`${idPrefix}-settlement`}
        legend={t('sheet.howPaid')}
        disabled={disabled}
        value={settlement}
        onChange={setSettlement}
        options={settlementOptions(kind)}
      />

      {problem && (
        <p role="alert" className="text-sm text-negative">
          {problem}
        </p>
      )}

      {wantsBank && !loadingLists && !problem && (
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label htmlFor={`${idPrefix}-account`} className={labelClass}>
              {t('common.account')}
            </label>
            <select
              id={`${idPrefix}-account`}
              value={accountId}
              disabled={disabled}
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
          <div className={`min-w-0 ${categoryOptions.length <= 1 ? 'hidden' : ''}`}>
            <label htmlFor={`${idPrefix}-category`} className={labelClass}>
              {t('common.category')}
            </label>
            <select
              id={`${idPrefix}-category`}
              value={categoryId}
              disabled={disabled}
              onChange={(e) => setCategoryId(e.target.value)}
              className={inputClass}
            >
              {categoryOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
    </div>
  )
}
