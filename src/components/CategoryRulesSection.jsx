import { Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useToast } from '../context/toastContext'
import { t } from '../i18n'
import { createCategoryRule, deleteCategoryRule, listCategoryRules, restoreCategoryRule } from '../lib/db'
import { errorText } from '../lib/errorText'
import { EmptyState, ErrorNotice, ListSkeleton } from './Feedback'
import Modal from './Modal'
import Field, { FieldError } from './ui/Field'
import Group, { Row } from './ui/Group'
import IconButton from './ui/IconButton'
import PageHeader from './ui/PageHeader'
import SheetTitle from './ui/SheetTitle'
import { inputClass, primaryButton } from './ui/styles'

// Gestão → Regras: palavra → categoria. As importações usam-nas para dar logo a categoria certa a notas
// parecidas ("gas" apanha "gasolina" e "gasóleo").
export default function CategoryRulesSection({ categories }) {
  const toast = useToast()
  const [rules, setRules] = useState(null)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    try {
      setRules(await listCategoryRules())
      setError('')
    } catch (err) {
      setError(errorText(err))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function handleDelete(rule) {
    try {
      const removed = await deleteCategoryRule(rule.id)
      load()
      toast.success(t('rules.deleted'), {
        action: removed && {
          label: t('common.undo'),
          onClick: () =>
            restoreCategoryRule(removed)
              .then(load)
              .catch((err) => toast.error(t('common.undoFailed', { msg: errorText(err) }))),
        },
      })
    } catch (err) {
      toast.error(t('common.deleteFailed', { msg: errorText(err) }))
    }
  }

  return (
    <>
      <PageHeader
        title={t('rules.title')}
        subtitle={t('rules.desc')}
        trailing={
          <IconButton label={t('rules.new')} tone="accent" onClick={() => setAdding(true)}>
            <Plus size={26} strokeWidth={2.1} aria-hidden="true" />
          </IconButton>
        }
      />
      {error && <ErrorNotice message={error} onRetry={load} />}
      {!rules ? (
        !error && <ListSkeleton rows={3} />
      ) : rules.length === 0 ? (
        <EmptyState title={t('rules.empty')} description={t('rules.emptyBody')} actionLabel={t('rules.new')} onAction={() => setAdding(true)} />
      ) : (
        <Group list>
          {rules.map((rule) => (
            <Row key={rule.id} title={rule.keyword} subtitle={rule.categories?.name} className="pr-1">
              <IconButton label={t('rules.deleteRule', { keyword: rule.keyword })} onClick={() => handleDelete(rule)}>
                <Trash2 size={18} aria-hidden="true" />
              </IconButton>
            </Row>
          ))}
        </Group>
      )}
      <Modal open={adding} onClose={() => setAdding(false)} label={t('rules.new')}>
        <RuleForm
          categories={categories.filter((c) => !c.is_lending)}
          onSaved={() => {
            setAdding(false)
            load()
          }}
        />
      </Modal>
    </>
  )
}

function RuleForm({ categories, onSaved }) {
  const toast = useToast()
  const [keyword, setKeyword] = useState('')
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '')
  const [error, setError] = useState(null) // { field, text }
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    if (!keyword.trim()) return setError({ field: 'keyword', text: t('rules.err.keyword') })
    if (!categoryId) return setError({ field: 'form', text: t('rules.err.category') })
    setSaving(true)
    setError(null)
    try {
      await createCategoryRule({ keyword: keyword.trim(), categoryId })
      toast.success(t('rules.created'))
      onSaved()
    } catch (err) {
      setError({ field: 'form', text: errorText(err) })
      setSaving(false)
    }
  }

  const keywordError = error?.field === 'keyword' ? error.text : ''
  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <SheetTitle>{t('rules.new')}</SheetTitle>
      <Field id="rule-keyword" label={t('rules.keyword')} error={keywordError}>
        <input
          id="rule-keyword"
          type="text"
          autoComplete="off"
          placeholder={t('rules.keywordPh')}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          aria-invalid={Boolean(keywordError)}
          aria-describedby={keywordError ? 'rule-keyword-error' : undefined}
          className={inputClass}
        />
      </Field>
      <Field id="rule-category" label={t('common.category')}>
        <select id="rule-category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
          {['expense', 'income'].map((type) => (
            <optgroup key={type} label={t(type === 'expense' ? 'list.expenses' : 'list.incomes')}>
              {categories
                .filter((c) => c.type === type)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </Field>
      <FieldError id="rule-form" error={error?.field === 'form' ? error.text : ''} />
      <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>
        {saving ? t('common.saving') : t('rules.save')}
      </button>
    </form>
  )
}
