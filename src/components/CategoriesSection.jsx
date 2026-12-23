import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '../context/toastContext'
import { t } from '../i18n'
import { createCategory, deleteCategory, restoreCategory, updateCategory } from '../lib/db'
import { errorText } from '../lib/errorText'
import { MAX_NAME_LENGTH, validateName } from '../lib/names'
import ConfirmDialog from './ConfirmDialog'
import Modal from './Modal'
import Field, { FieldError } from './ui/Field'
import Group, { Row } from './ui/Group'
import IconButton from './ui/IconButton'
import PageHeader from './ui/PageHeader'
import Segmented from './ui/Segmented'
import Switch from './ui/Switch'
import SheetTitle from './ui/SheetTitle'
import { dangerButton, inputClass, primaryButton } from './ui/styles'

const TYPES = [
  { value: 'expense', labelKey: 'list.expenses', tone: 'negative' },
  { value: 'income', labelKey: 'list.incomes', tone: 'positive' },
]

const marks = (category) => [category.is_savings && t('em.savings'), category.is_lending && t('em.lending')].filter(Boolean).join(' · ')

// Gestão → Categorias: as de gasto e as de ganho em separadores. Tocar numa abre a folha com o nome, o
// que ela é (poupança, empréstimos) e apagar.
export default function CategoriesSection({ categories, onChanged }) {
  const [type, setType] = useState('expense')
  const [openId, setOpenId] = useState(null) // categoria aberta na folha; 'new' = criar
  const items = categories.filter((c) => c.type === type)
  const category = categories.find((c) => c.id === openId)

  return (
    <>
      <PageHeader
        title={t('mg.categories')}
        trailing={
          <IconButton label={t('em.category.new')} tone="accent" onClick={() => setOpenId('new')}>
            <Plus size={26} strokeWidth={2.1} aria-hidden="true" />
          </IconButton>
        }
      />
      <Segmented
        label={t('em.category.type')}
        value={type}
        onChange={setType}
        options={TYPES.map((o) => ({ value: o.value, label: t(o.labelKey), tone: o.tone }))}
      />
      {items.length === 0 ? (
        <p className="px-4 text-sm text-label-2">{t('em.category.none')}</p>
      ) : (
        <Group list>
          {items.map((c) => (
            <Row key={c.id} as="button" onClick={() => setOpenId(c.id)} title={c.name} subtitle={marks(c) || undefined} chevron />
          ))}
        </Group>
      )}

      <Modal open={openId !== null} onClose={() => setOpenId(null)} label={category ? category.name : t('em.category.new')}>
        <CategorySheet category={category} type={type} siblings={items} onChanged={onChanged} onClose={() => setOpenId(null)} />
      </Modal>
    </>
  )
}

function CategorySheet({ category, type, siblings, onChanged, onClose }) {
  const toast = useToast()
  const [name, setName] = useState(category?.name ?? '')
  const [isSavings, setIsSavings] = useState(Boolean(category?.is_savings))
  const [isLending, setIsLending] = useState(Boolean(category?.is_lending))
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState(null) // { field, text }
  const [busy, setBusy] = useState(false)

  async function save() {
    const valid = validateName(name, siblings, category?.id)
    setAsking(false)
    setBusy(true)
    setError(null)
    try {
      const fields = { name: valid.name, isSavings: type === 'expense' && isSavings, isLending }
      if (category) await updateCategory(category.id, fields)
      else await createCategory({ ...fields, type })
      toast.success(t(category ? 'cat.saved' : 'em.category.created', { name: valid.name }))
      onChanged()
      onClose()
    } catch (err) {
      setError({ field: 'form', text: errorText(err) })
      setBusy(false)
    }
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (busy) return
    const valid = validateName(name, siblings, category?.id)
    if (valid.error) return setError({ field: 'name', text: valid.error })
    // Muda como TODO o histórico da categoria conta nos totais (sai dos ganhos e gastos, ou volta).
    if (category && isLending !== Boolean(category.is_lending)) return setAsking(true)
    save()
  }

  async function handleDelete() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      // `removed` traz as linhas apagadas, com o orçamento e as regras: o "Desfazer" repõe-nas iguais.
      const removed = await deleteCategory(category.id)
      toast.success(t('em.deleted', { name: category.name }), {
        action: removed && {
          label: t('common.undo'),
          onClick: () =>
            restoreCategory(removed)
              .then(onChanged)
              .catch((err) => toast.error(t('common.undoFailed', { msg: errorText(err) }))),
        },
      })
      onChanged()
      onClose()
    } catch (err) {
      setError({ field: 'form', text: errorText(err) })
      setBusy(false)
    }
  }

  const nameError = error?.field === 'name' ? error.text : ''
  const isLast = siblings.length === 1

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        <SheetTitle>
          {category ? category.name : t('em.category.new')}
        </SheetTitle>
        <Field id="category-name" label={t('common.name')} hint={t(type === 'expense' ? 'list.expenses' : 'list.incomes')} error={nameError}>
          <input
            id="category-name"
            type="text"
            autoComplete="off"
            placeholder={t('em.category.namePh')}
            maxLength={MAX_NAME_LENGTH}
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? 'category-name-error' : undefined}
            className={inputClass}
          />
        </Field>
        {type === 'expense' && (
          <Mark label={t('em.savings')} hint={t('em.savingsHint')} checked={isSavings} onChange={setIsSavings} />
        )}
        <Mark label={t('em.lending')} hint={t('em.lendingHint')} checked={isLending} onChange={setIsLending} />
        <FieldError id="category-form" error={error?.field === 'form' ? error.text : ''} />
        <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
          {busy ? t('common.saving') : category ? t('common.save') : t('em.category.add')}
        </button>
      </form>

      {category && (
        <div className="space-y-2">
          <button type="button" onClick={handleDelete} disabled={busy || isLast} className={`${dangerButton} w-full`}>
            {t('cat.delete')}
          </button>
          <p className="px-1 text-xs leading-snug text-label-2">
            {isLast ? t('em.category.minOneType') : t('mg.categoriesDeleteWarn')}
          </p>
        </div>
      )}

      <ConfirmDialog
        open={asking}
        title={t('em.lendingConfirmTitle', { name: category?.name ?? '' })}
        message={t(isLending ? 'em.lendingConfirmOn' : 'em.lendingConfirmOff')}
        confirmLabel={t('em.lendingConfirmOk')}
        onCancel={() => setAsking(false)}
        onConfirm={save}
      />
    </div>
  )
}

function Mark({ label, hint, checked, onChange }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-base text-label">{label}</p>
        <p className="text-xs leading-snug text-label-2">{hint}</p>
      </div>
      <Switch checked={checked} label={label} onChange={onChange} />
    </div>
  )
}
