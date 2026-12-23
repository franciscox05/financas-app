import { useCallback, useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import AccountsSection from '../components/AccountsSection'
import BackButton from '../components/BackButton'
import BankStatementImportSection from '../components/BankStatementImportSection'
import BudgetsSection from '../components/BudgetsSection'
import CategoriesSection from '../components/CategoriesSection'
import CategoryRulesSection from '../components/CategoryRulesSection'
import { ErrorNotice, ListSkeleton } from '../components/Feedback'
import ImportSection from '../components/ImportSection'
import ReclassifySection from '../components/ReclassifySection'
import RecurringSection from '../components/RecurringSection'
import { listAccounts, listCategories } from '../lib/db'
import { errorText } from '../lib/errorText'
import { useSavedState } from '../lib/savedState'

const AREAS = {
  contas: AccountsSection,
  categorias: CategoriesSection,
  orcamentos: BudgetsSection,
  recorrentes: RecurringSection,
  extrato: BankStatementImportSection,
  historico: ImportSection,
  regras: CategoryRulesSection,
  corrigir: ReclassifySection,
}

// /gestao/:area. Cada área recebe as contas e as categorias, e `onChanged` volta a lê-las.
export default function ManageArea() {
  const Area = AREAS[useParams().area]
  const [lists, setLists] = useSavedState('lists') // { accounts, categories }, as mesmas do Registo
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const [accounts, categories] = await Promise.all([listAccounts(), listCategories()])
      setLists({ accounts, categories })
      setError('')
    } catch (err) {
      setError(errorText(err))
    }
  }, [setLists])

  useEffect(() => {
    load()
  }, [load])

  if (!Area) return <Navigate to="/gestao" replace />
  return (
    <div className="space-y-6">
      <div className="mb-1">
        <BackButton to="/gestao" />
      </div>
      {error && <ErrorNotice message={error} onRetry={load} />}
      {lists ? <Area accounts={lists.accounts} categories={lists.categories} onChanged={load} /> : !error && <ListSkeleton rows={6} />}
    </div>
  )
}
