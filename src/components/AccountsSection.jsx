import { GripVertical, Plus } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '../context/toastContext'
import { t } from '../i18n'
import { parseBalanceValue } from '../lib/balanceInput'
import { today } from '../lib/dates'
import { createAccount, createSnapshot, deleteAccount, listAccountSnapshots, reorderAccounts, restoreAccount, updateAccount } from '../lib/db'
import { errorText } from '../lib/errorText'
import { MAX_NAME_LENGTH, validateName } from '../lib/names'
import { useNetWorth } from '../lib/useNetWorth'
import BalanceAdjust from './BalanceAdjust'
import ConfirmDialog from './ConfirmDialog'
import DragReorderList from './DragReorderList'
import Modal from './Modal'
import Money from './Money'
import AmountInput from './ui/AmountInput'
import Field, { FieldError } from './ui/Field'
import IconButton from './ui/IconButton'
import PageHeader from './ui/PageHeader'
import Segmented from './ui/Segmented'
import SheetTitle from './ui/SheetTitle'
import { dangerButton, inputClass, labelClass, primaryButton } from './ui/styles'

const TYPES = [
  { value: 'cash', labelKey: 'mg.cash' },
  { value: 'investment', labelKey: 'mg.investment' },
]

// Gestão → Contas: o saldo de cada uma, pela ordem escolhida (arrastar pela pega). Tocar numa conta abre
// a folha com o nome, o tipo, o acerto de saldo e apagar.
export default function AccountsSection({ accounts, onChanged }) {
  const toast = useToast()
  const { view, load } = useNetWorth()
  const [openId, setOpenId] = useState(null) // conta aberta na folha; 'new' = criar
  const [order, setOrder] = useState(null) // ordem já no ecrã enquanto se grava

  const balances = new Map(view?.accounts.map((a) => [a.id, a.balance]))
  const shown = order ?? accounts
  const account = accounts.find((a) => a.id === openId)

  async function refresh() {
    await Promise.all([onChanged(), load()])
  }

  async function handleReorder(group) {
    setOrder([...shown.filter((a) => a.type !== group[0].type), ...group])
    try {
      await reorderAccounts(group)
      await onChanged()
    } catch (err) {
      toast.error(t('em.reorderFailed', { msg: errorText(err) }))
    } finally {
      setOrder(null)
    }
  }

  return (
    <>
      <PageHeader
        title={t('mg.accounts')}
        trailing={
          <IconButton label={t('em.account.new')} tone="accent" onClick={() => setOpenId('new')}>
            <Plus size={26} strokeWidth={2.1} aria-hidden="true" />
          </IconButton>
        }
      />

      {TYPES.map(({ value, labelKey }) => {
        const items = shown.filter((a) => a.type === value)
        if (items.length === 0) return null
        return (
          <section key={value} aria-label={t(labelKey)}>
            <h2 className="mb-2 px-4 text-xs font-semibold tracking-wide text-label-2 uppercase">{t(labelKey)}</h2>
            <DragReorderList
              items={items}
              onReorder={handleReorder}
              className="grouped overflow-hidden rounded-group bg-surface"
              renderItem={(item, { dragHandleProps, isDragging }) => (
                <div className={`flex items-center ${isDragging ? 'bg-surface-raised' : ''}`}>
                  <button
                    type="button"
                    onClick={() => setOpenId(item.id)}
                    className="pressable flex min-h-14 min-w-0 flex-1 items-center justify-between gap-3 px-4 py-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                  >
                    <span className="min-w-0 truncate text-base text-label">{item.name}</span>
                    {balances.has(item.id) && (
                      <span className="amount shrink-0 text-base text-label-2">
                        <Money value={balances.get(item.id)} />
                      </span>
                    )}
                  </button>
                  {items.length > 1 && (
                    <button
                      type="button"
                      aria-label={t('em.dragToReorder', { name: item.name })}
                      className="flex h-14 w-11 shrink-0 items-center justify-center text-label-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                      {...dragHandleProps}
                    >
                      <GripVertical size={18} aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            />
          </section>
        )
      })}

      <Modal open={openId !== null} onClose={() => setOpenId(null)} label={account ? account.name : t('em.account.new')}>
        <AccountSheet
          account={account}
          accounts={accounts}
          balance={balances.get(openId)}
          onChanged={refresh}
          onClose={() => setOpenId(null)}
        />
      </Modal>
    </>
  )
}

function AccountSheet({ account, accounts, balance, onChanged, onClose }) {
  const toast = useToast()
  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState(account?.type ?? 'cash')
  const [start, setStart] = useState('') // saldo de hoje, só ao criar
  const [error, setError] = useState(null) // { field, text }
  const [busy, setBusy] = useState(false)
  const [askDelete, setAskDelete] = useState(0) // saldos que se perdem com a conta (0 = nada a perguntar)

  async function handleSubmit(e) {
    e.preventDefault()
    if (busy) return
    const valid = validateName(name, accounts, account?.id)
    if (valid.error) return setError({ field: 'name', text: valid.error })
    const value = parseBalanceValue(start)
    if (start.trim() !== '' && value === null) return setError({ field: 'start', text: t('adj.err') })
    setBusy(true)
    setError(null)
    try {
      if (account) await updateAccount(account.id, { name: valid.name, type })
      else {
        const created = await createAccount({ name: valid.name, type })
        if (value) {
          await createSnapshot({ accountId: created.id, value, snapshotDate: today() }).catch(() => toast.error(t('acc.startFailed')))
        }
      }
      toast.success(t(account ? 'acc.saved' : 'em.account.created', { name: valid.name }))
      onChanged()
      onClose()
    } catch (err) {
      setError({ field: 'form', text: errorText(err) })
      setBusy(false)
    }
  }

  // Com mais do que o saldo inicial, apagar leva o histórico atrás: pergunta-se antes.
  async function handleDelete(confirmed) {
    if (busy) return
    setAskDelete(0)
    setBusy(true)
    setError(null)
    try {
      if (!confirmed) {
        const { length } = await listAccountSnapshots(account.id)
        if (length > 1) {
          setAskDelete(length)
          setBusy(false)
          return
        }
      }
      const removed = await deleteAccount(account.id)
      toast.success(t('em.deleted', { name: account.name }), {
        action: removed && {
          label: t('common.undo'),
          onClick: () =>
            restoreAccount(removed)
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

  const errorIn = (field) => (error?.field === field ? error.text : '')
  const describedBy = (id, field) => (errorIn(field) ? `${id}-error` : undefined)

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        <SheetTitle>
          {account ? account.name : t('em.account.new')}
        </SheetTitle>
        <Field id="account-name" label={t('common.name')} error={errorIn('name')}>
          <input
            id="account-name"
            type="text"
            autoComplete="off"
            placeholder={t('em.account.namePh')}
            maxLength={MAX_NAME_LENGTH}
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={Boolean(errorIn('name'))}
            aria-describedby={describedBy('account-name', 'name')}
            className={inputClass}
          />
        </Field>
        <div>
          <p className={labelClass}>{t('em.account.type')}</p>
          <Segmented
            label={t('em.account.type')}
            value={type}
            onChange={setType}
            options={TYPES.map((o) => ({ value: o.value, label: t(o.labelKey) }))}
          />
        </div>
        {!account && (
          <Field id="account-start" label={t('acc.start')} error={errorIn('start')}>
            <AmountInput
              id="account-start"
              placeholder={t('common.amountPh')}
              value={start}
              onChange={setStart}
              aria-invalid={Boolean(errorIn('start'))}
              aria-describedby={describedBy('account-start', 'start')}
              className={inputClass}
            />
          </Field>
        )}
        <FieldError id="account-form" error={errorIn('form')} />
        <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
          {busy ? t('common.saving') : account ? t('common.save') : t('em.account.add')}
        </button>
      </form>

      {account && (
        <div className="space-y-2">
          {balance !== undefined && <BalanceAdjust account={account} balance={balance} onChanged={onChanged} />}
          <button type="button" onClick={() => handleDelete(false)} disabled={busy || accounts.length === 1} className={`${dangerButton} w-full`}>
            {t('acc.delete')}
          </button>
          <p className="px-1 text-xs leading-snug text-label-2">
            {accounts.length === 1 ? t('em.account.minOne') : t('mg.accountsDeleteWarn')}
          </p>
          <ConfirmDialog
            open={askDelete > 0}
            title={t('acc.deleteQ', { name: account.name })}
            message={t('acc.deleteSnapshots', { n: askDelete })}
            confirmLabel={t('acc.delete')}
            onCancel={() => setAskDelete(0)}
            onConfirm={() => handleDelete(true)}
          />
        </div>
      )}
    </div>
  )
}
