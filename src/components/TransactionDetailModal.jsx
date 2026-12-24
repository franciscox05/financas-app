import { t } from '../i18n'
import { HandCoins, Repeat2, Split } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMoneyText } from '../context/privacyContext'
import { useToast } from '../context/toastContext'
import { deleteTransaction, deleteTransfer, getCurrentUserId, deleteTransactionsWithLinks, restoreTransaction, restoreTransfer, updateLinkedTransaction, updateTransaction, updateTransfer } from '../lib/db'
import { parseExpenseAmount } from '../lib/expenseInput'
import { deleteEntry, getLedgerEntry } from '../lib/friendsDb'
import { blocksTransactionEdit, transactionLinkedMessage } from '../lib/linkedLogic'
import { currencySymbol, shortDate } from '../lib/format'
import ConfirmDialog from './ConfirmDialog'
import OptionalTimeField from './OptionalTimeField'
import LedgerEntryRow from './LedgerEntryRow'
import DebtChips from './DebtChips'
import { ListSkeleton } from './Feedback'
import PartsPanel from './PartsPanel'
import { groupSummary } from '../lib/parts'
import { recordReceipt } from '../lib/receipt'
import Modal from './Modal'
import { ReceiptButton } from './receipt/ReceiptSheet'
import AmountInput from './ui/AmountInput'
import SheetTitle from './ui/SheetTitle'
import { checkboxClass, dangerButton, inputClass, labelClass, primaryButton, secondaryButton, textButton } from './ui/styles'
import { errorText } from '../lib/errorText'

// Alinhado com o título da folha.
const receiptClass = `${textButton} -mt-2 -ml-4 inline-flex items-center gap-1.5`

// "Repetir": abre o Registo com o formulário preenchido igual a este, menos o dia, que se escolhe.
function RepeatButton({ values, onClose, disabled }) {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        onClose()
        navigate('/', { state: { repeat: values } })
      }}
      className={`${secondaryButton} flex flex-1 items-center justify-center gap-2`}
    >
      <Repeat2 size={17} aria-hidden="true" /> {t('tx.repeat')}
    </button>
  )
}

// Detalhe de uma linha de Registo, num só sítio para os 3 tipos de movimento —
// em vez de edição em linha (inconsistente: nem todas as linhas tinham lápis/
// lixo, o que confundia). `tx` null fecha o modal.
export default function TransactionDetailModal({
  tx,
  categories,
  accounts,
  linkedEntry,
  debts,
  group,
  startSplitting = false,
  loading = false,
  onClose,
  onChanged,
}) {
  const titleId = useId()

  return (
    <Modal open={loading || tx !== null} onClose={onClose} {...(loading ? { label: t('common.loading') } : { labelledBy: titleId })}>
      {loading && <ListSkeleton rows={4} />}
      {tx?.source === 'transaction' && (
        <TransactionBody
          key={tx.id}
          tx={tx}
          categories={categories}
          accounts={accounts}
          linkedEntry={linkedEntry}
          debts={debts}
          group={group}
          startSplitting={startSplitting}
          titleId={titleId}
          onClose={onClose}
          onChanged={onChanged}
        />
      )}
      {tx?.source === 'transfer' && (
        <TransferBody
          key={tx.id}
          tx={tx}
          categories={categories}
          accounts={accounts}
          titleId={titleId}
          onClose={onClose}
          onChanged={onChanged}
        />
      )}
      {tx?.source === 'ledger' && <LedgerBody tx={tx} titleId={titleId} onClose={onClose} onChanged={onChanged} />}
    </Modal>
  )
}

function TransactionBody({
  tx,
  categories,
  accounts,
  linkedEntry,
  debts,
  group,
  startSplitting,
  titleId,
  onClose,
  onChanged,
}) {
  const toast = useToast()
  const money = useMoneyText()
  const [splitting, setSplitting] = useState(Boolean(startSplitting))
  const [amount, setAmount] = useState(Number(tx.amount).toFixed(2))
  const [categoryId, setCategoryId] = useState(tx.category_id)
  // Reembolso de uma compra: a categoria de gasto que desce (vazio = deixa de ser reembolso).
  const [refundCategoryId, setRefundCategoryId] = useState(tx.refund_category_id ?? '')
  const [accountId, setAccountId] = useState(tx.account_id)
  const [note, setNote] = useState(tx.note ?? '')
  const [occurredOn, setOccurredOn] = useState(tx.occurred_on)
  const [occurredTime, setOccurredTime] = useState(tx.occurred_time ? tx.occurred_time.slice(0, 5) : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  // Categorias de empréstimo só aparecem se o registo já estiver numa: um empréstimo
  // cria-se ligando uma pessoa (partes ou ficha), não escolhendo a categoria.
  const categoriesForType = categories.filter((c) => c.type === tx.type && (!c.is_lending || c.id === tx.category_id))
  // Uma devolução de um amigo fica sempre em empréstimos/devoluções (a base de dados também o
  // exige): noutra categoria contava como ganho/gasto e a ficha deixava de bater com o Balanço.
  const categoryLocked = Boolean(
    linkedEntry &&
      (linkedEntry.kind === 'repaid_to_me' || linkedEntry.kind === 'repaid_to_them' || (linkedEntry.kind === 'paid_for_me' && linkedEntry.is_loan)),
  )
  const blocked = linkedEntry && blocksTransactionEdit(linkedEntry)

  async function handleSave(e) {
    e.preventDefault()
    const numericAmount = parseExpenseAmount(amount)
    if (numericAmount === null) {
      setError(t('tx.err.amount'))
      return
    }
    if (!note.trim()) {
      setError(t('qe.err.note'))
      return
    }
    if (!categoryId || !accountId) {
      setError(t('tx.err.accountCategory'))
      return
    }
    if (!occurredOn) {
      setError(t('tx.err.date'))
      return
    }
    setBusy(true)
    setError('')
    try {
      const patch = {
        amount: numericAmount,
        category_id: categoryId,
        account_id: accountId,
        occurred_on: occurredOn,
        note: note.trim(),
      }
      if (tx.refund_category_id) patch.refund_category_id = refundCategoryId || null
      // Só mexe na hora se mudou (e a coluna só existe depois da migração).
      const before = tx.occurred_time ? tx.occurred_time.slice(0, 5) : ''
      if (occurredTime !== before) patch.occurred_time = occurredTime || null
      // Ligado a um amigo: a base de dados muda também a ficha dele (ou recusa
      // com uma mensagem clara), numa só operação.
      if (linkedEntry) {
        await updateLinkedTransaction(tx.id, {
          amount: numericAmount,
          categoryId,
          accountId,
          occurredOn,
          note: note.trim(),
          occurredTime,
          changeTime: 'occurred_time' in patch,
        })
      } else await updateTransaction(tx.id, patch)
      onClose()
      onChanged()
      toast.success(t('tx.updated'))
    } catch (err) {
      toast.error(t('common.saveFailed', { msg: errorText(err) }))
    } finally {
      setBusy(false)
    }
  }

  // Registo dividido (todas as partes) ou ligado a um amigo: apaga tudo de uma
  // vez, incluindo o que está na ficha do amigo, sem "Desfazer" (não fica rasto).
  const groupIds = tx.group_id && group?.length > 1 ? group.map((g) => g.id) : null
  const deletesWithLinks = Boolean(groupIds || linkedEntry)

  async function handleDelete() {
    setConfirmingDelete(false)
    setBusy(true)
    setError('')
    if (deletesWithLinks) {
      try {
        await deleteTransactionsWithLinks(groupIds ?? [tx.id])
        onClose()
        onChanged()
        toast.success(t(groupIds ? 'tx.deletedAll' : 'tx.deleted'))
      } catch (err) {
        toast.error(t('common.deleteFailed', { msg: errorText(err) }))
      } finally {
        setBusy(false)
      }
      return
    }
    try {
      const row = await deleteTransaction(tx.id)
      onClose()
      onChanged()
      toast.success(t('tx.deleted'), {
        action: row && {
          label: t('common.undo'),
          onClick: async () => {
            try {
              await restoreTransaction(row)
              onChanged()
              toast.success(t('tx.restored'))
            } catch (err) {
              toast.error(t('common.undoFailed', { msg: errorText(err) }))
            }
          },
        },
      })
    } catch (err) {
      toast.error(t('common.deleteFailed', { msg: errorText(err) }))
    } finally {
      setBusy(false)
    }
  }

  if (splitting) {
    return (
      <PartsPanel
        tx={tx}
        categories={categories}
        accounts={accounts}
        titleId={titleId}
        onBack={() => (startSplitting ? onClose() : setSplitting(false))}
        onSaved={() => {
          onClose()
          onChanged()
        }}
      />
    )
  }

  const isLendingTx = categories.find((c) => c.id === tx.category_id)?.is_lending
  // Dívida por acertar neste registo (ele deve-me, ou devo-lhe eu): dá para registar a devolução daqui.
  const openDebt = (debts ?? []).find((d) => !d.covers && !d.settled)
  const summary = tx.group_id && group?.length > 1 ? groupSummary(group, tx.id) : null

  return (
    <form onSubmit={handleSave} className="space-y-3">
      <SheetTitle id={titleId}>
        {t(tx.type === 'income' ? 'tx.editIncome' : 'tx.editExpense')}
      </SheetTitle>
      <ReceiptButton className={receiptClass} make={() => recordReceipt({ tx, group, categories, accounts, money })} />

      {summary && (
        <div className="flex items-center justify-between gap-3 rounded-control bg-fill p-3">
          <div className="min-w-0">
            <p className="text-sm text-label">
              {t('parts.inGroup', { index: summary.index, count: summary.count, total: money(summary.total) })}
            </p>
            {/* Conta, data e hora são do registo todo: mudam-se lá, não numa parte. */}
            <p className="text-xs text-label-2">
              {[shortDate(tx.occurred_on), occurredTime, accounts.find((a) => a.id === tx.account_id)?.name].filter(Boolean).join(' · ')}
            </p>
          </div>
          <button type="button" onClick={() => setSplitting(true)} className={`${textButton} shrink-0`}>
            {t('parts.editEntry')}
          </button>
        </div>
      )}

      <DebtChips debts={debts} />
      {openDebt && (
        <Link
          to={`/dividas/${openDebt.friendId}`}
          state={{ repay: { entryId: openDebt.entryId } }}
          onClick={onClose}
          className={`${secondaryButton} flex w-full items-center justify-center gap-2`}
        >
          <HandCoins size={17} aria-hidden="true" />
          {t(openDebt.kind === 'paid_for_them' ? 'tx.theyRepaid' : 'tx.iRepaid', { name: openDebt.friendName })}
        </Link>
      )}

      {linkedEntry && (
        <p className="rounded-control bg-warning/10 p-2 text-xs text-warning">
          {t('tx.linkedPre')}{' '}
          <Link to={`/dividas/${linkedEntry.friend_id}`} className="underline underline-offset-2" onClick={onClose}>
            {linkedEntry.friendName}
          </Link>
          {t('tx.linkedPost')}
        </p>
      )}

      <div>
        <label htmlFor="modal-amount" className={labelClass}>
          {t('common.amountIn', { symbol: currencySymbol() })}
        </label>
        <AmountInput id="modal-amount" required value={amount} onChange={setAmount} className={inputClass} />
      </div>

      <div>
        <label htmlFor="modal-note" className={labelClass}>
          {t('common.note')}
        </label>
        <input id="modal-note" type="text" required value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
      </div>

      {tx.refund_category_id && (
        <div>
          <label htmlFor="modal-refund" className={labelClass}>
            {t('qe.refundOf')}
          </label>
          <select id="modal-refund" value={refundCategoryId} onChange={(e) => setRefundCategoryId(e.target.value)} className={inputClass}>
            <option value="">{t('tx.notRefund')}</option>
            {categories
              .filter((c) => c.type === 'expense' && !c.is_lending)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
          <p className="mt-1 text-xs text-label-2">
            {t('tx.refundOf', { name: categories.find((c) => c.id === refundCategoryId)?.name ?? '' })}
          </p>
        </div>
      )}

      <div className={summary ? '' : 'grid grid-cols-2 gap-2'}>
        <div>
          <label htmlFor="modal-category" className={labelClass}>
            {t('common.category')}
          </label>
          <select id="modal-category" value={categoryId} disabled={categoryLocked} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
            {categoriesForType.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {categoryLocked && (
            <p className="mt-1 text-xs text-label-2">{t('tx.categoryLocked', { name: linkedEntry.friendName })}</p>
          )}
        </div>
        {!summary && (
          <div>
            <label htmlFor="modal-account" className={labelClass}>
              {t('common.account')}
            </label>
            <select id="modal-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {!summary && (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="modal-date" className={labelClass}>
              {t('tx.field.date')}
            </label>
            <input
              id="modal-date"
              type="date"
              required
              value={occurredOn}
              onChange={(e) => setOccurredOn(e.target.value)}
              className={inputClass}
            />
          </div>
          <OptionalTimeField id="modal-time" label={t('time.label')} value={occurredTime} onChange={setOccurredTime} />
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-negative">
          {error}
        </p>
      )}

      {!isLendingTx && !linkedEntry && !tx.refund_category_id && !summary && (
        <div className="flex gap-2">
          <RepeatButton
            disabled={busy}
            onClose={onClose}
            values={{ type: tx.type, amount: tx.amount, accountId: tx.account_id, categoryId: tx.category_id, note: tx.note ?? '' }}
          />
          <button
            type="button"
            onClick={() => setSplitting(true)}
            disabled={busy}
            className={`${secondaryButton} flex flex-1 items-center justify-center gap-2`}
          >
            <Split size={17} aria-hidden="true" /> {t('parts.splitShort')}
          </button>
        </div>
      )}

      <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
        {busy ? t('common.saving') : t('common.save')}
      </button>
      <button
        type="button"
        onClick={() => {
          // Só bloqueia amigos ligados na Stingy (o outro lado tem uma cópia);
          // com amigos locais apaga também a entrada na ficha (a base de dados
          // confirma de novo em delete_transactions_with_links).
          if (blocked && (linkedEntry.mirror_id || linkedEntry.status !== 'confirmed')) {
            toast.error(transactionLinkedMessage(linkedEntry))
            return
          }
          setConfirmingDelete(true)
        }}
        disabled={busy}
        className={`${dangerButton} w-full`}
      >
        {groupIds ? t('tx.deleteAll', { n: groupIds.length }) : t('tx.delete')}
      </button>

      <ConfirmDialog
        open={confirmingDelete}
        title={t('tx.deleteQ')}
        message={
          groupIds
            ? t('tx.deleteAllMsg', { n: groupIds.length, value: money(summary?.total ?? tx.amount) })
            : linkedEntry
              ? t('tx.deleteLinkedMsg', {
                  what: tx.note || tx.category_name || t('tx.thisOne'),
                  value: money(tx.amount),
                  name: linkedEntry.friendName,
                })
              : t('tx.deleteMsg', { what: tx.note || tx.category_name || t('tx.thisOne'), value: money(tx.amount) })
        }
        confirmLabel={t('common.delete')}
        onCancel={() => setConfirmingDelete(false)}
        onConfirm={handleDelete}
      />
    </form>
  )
}

// Transferência entre contas tuas: mesmos campos do Registo. Continua a ser um só registo que mexe
// nas duas contas; "conta como gasto do mês" dá-lhe uma categoria.
function TransferBody({ tx, categories, accounts, titleId, onClose, onChanged }) {
  const toast = useToast()
  const money = useMoneyText()
  const [amount, setAmount] = useState(Number(tx.amount).toFixed(2))
  const [fromId, setFromId] = useState(tx.account_id)
  const [toId, setToId] = useState(tx.counter_account_id)
  const [note, setNote] = useState(tx.note ?? '')
  const [occurredOn, setOccurredOn] = useState(tx.occurred_on)
  const [occurredTime, setOccurredTime] = useState(tx.occurred_time ? tx.occurred_time.slice(0, 5) : '')
  const [countsAsExpense, setCountsAsExpense] = useState(Boolean(tx.counts_as_expense))
  const [categoryId, setCategoryId] = useState(tx.category_id ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const expenseCategories = categories.filter((c) => c.type === 'expense' && (!c.is_lending || c.id === tx.category_id))

  async function handleSave(e) {
    e.preventDefault()
    const value = parseExpenseAmount(amount)
    const problem =
      (value === null && 'tx.err.amount') ||
      (!note.trim() && 'qe.err.note') ||
      (fromId === toId && 'qe.err.sameAccount') ||
      (!occurredOn && 'tx.err.date') ||
      (countsAsExpense && !categoryId && 'qe.err.expenseCategory')
    if (problem) {
      setError(t(problem))
      return
    }
    setBusy(true)
    setError('')
    try {
      await updateTransfer(tx.id, {
        fromAccountId: fromId,
        toAccountId: toId,
        amount: value,
        occurredOn,
        occurredTime,
        note: note.trim(),
        categoryId,
        countsAsExpense,
      })
      onClose()
      onChanged()
      toast.success(t('tr.updated'))
    } catch (err) {
      toast.error(t('common.saveFailed', { msg: errorText(err) }))
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    setConfirmingDelete(false)
    setBusy(true)
    try {
      const row = await deleteTransfer(tx.id)
      onClose()
      onChanged()
      toast.success(t('tr.deleted'), {
        action: row && {
          label: t('common.undo'),
          onClick: async () => {
            try {
              await restoreTransfer(row)
              onChanged()
              toast.success(t('tr.restored'))
            } catch (err) {
              toast.error(t('common.undoFailed', { msg: errorText(err) }))
            }
          },
        },
      })
    } catch (err) {
      toast.error(t('common.deleteFailed', { msg: errorText(err) }))
    } finally {
      setBusy(false)
    }
  }

  const accountSelect = (id, label, value, onChange) => (
    <div className="min-w-0">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
    </div>
  )

  return (
    <form onSubmit={handleSave} className="space-y-3">
      <SheetTitle id={titleId}>
        {t('tr.edit')}
      </SheetTitle>
      <ReceiptButton className={receiptClass} make={() => recordReceipt({ tx, categories, accounts, money })} />

      <div>
        <label htmlFor="modal-amount" className={labelClass}>
          {t('common.amountIn', { symbol: currencySymbol() })}
        </label>
        <AmountInput id="modal-amount" required value={amount} onChange={setAmount} className={inputClass} />
      </div>
      <div>
        <label htmlFor="modal-note" className={labelClass}>
          {t('common.note')}
        </label>
        <input id="modal-note" type="text" required value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        {accountSelect('modal-from', t('qe.fromAccount'), fromId, setFromId)}
        {accountSelect('modal-to', t('qe.toAccount'), toId, setToId)}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="modal-date" className={labelClass}>
            {t('tx.field.date')}
          </label>
          <input id="modal-date" type="date" required value={occurredOn} onChange={(e) => setOccurredOn(e.target.value)} className={inputClass} />
        </div>
        <OptionalTimeField id="modal-time" label={t('time.label')} value={occurredTime} onChange={setOccurredTime} />
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm text-label">
        <input
          type="checkbox"
          checked={countsAsExpense}
          onChange={(e) => setCountsAsExpense(e.target.checked)}
          className={checkboxClass}
        />
        {t('qe.countsAsExpense')}
      </label>
      {countsAsExpense && (
        <div>
          <label htmlFor="modal-category" className={labelClass}>
            {t('common.category')}
          </label>
          <select id="modal-category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
            <option value="">{t('qe.pickCategory')}</option>
            {expenseCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-negative">
          {error}
        </p>
      )}

      <div className="flex">
        <RepeatButton
          disabled={busy}
          onClose={onClose}
          values={{
            type: 'transfer',
            amount: tx.amount,
            accountId: tx.account_id,
            transferToId: tx.counter_account_id,
            note: tx.note ?? '',
            countsAsExpense: Boolean(tx.counts_as_expense),
            categoryId: tx.category_id ?? '',
          }}
        />
      </div>
      <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
        {busy ? t('common.saving') : t('common.save')}
      </button>
      <button type="button" onClick={() => setConfirmingDelete(true)} disabled={busy} className={`${dangerButton} w-full`}>
        {t('tr.delete')}
      </button>

      <ConfirmDialog
        open={confirmingDelete}
        title={t('tr.deleteQ')}
        message={t('tr.undoHint')}
        confirmLabel={t('common.delete')}
        onCancel={() => setConfirmingDelete(false)}
        onConfirm={handleDelete}
      />
    </form>
  )
}

// Reaproveita o LedgerEntryRow/PendingEntryActions já usados na página do amigo —
// mesmas ações (aceitar/contestar/cancelar/apagar), mesmas regras, sem duplicar nada.
function LedgerBody({ tx, titleId, onClose, onChanged }) {
  const toast = useToast()
  const [data, setData] = useState(null) // {entry, friend}
  const [viewerId, setViewerId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)

  async function load() {
    setError('')
    try {
      const [fresh, me] = await Promise.all([getLedgerEntry(tx.id), getCurrentUserId()])
      setData(fresh)
      setViewerId(me)
    } catch (err) {
      setError(errorText(err) || t('mv.loadFailed'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tx.id])

  async function handleDelete() {
    const entry = deleteTarget
    setDeleteTarget(null)
    try {
      await deleteEntry(entry)
      onClose()
      onChanged()
      toast.success(t('mv.deleted'))
    } catch (err) {
      toast.error(errorText(err) || t('common.deleteRetry'))
    }
  }

  return (
    <div className="space-y-3">
      <SheetTitle id={titleId}>
        {t('mv.with', { name: tx.friend_name })}
      </SheetTitle>

      {loading && <p className="text-sm text-label-2">{t('common.loadingDots')}</p>}
      {error && (
        <p role="alert" className="text-sm text-negative">
          {error}
        </p>
      )}
      {data && (
        <ul>
          <LedgerEntryRow
            entry={data.entry}
            friend={data.friend}
            viewerId={viewerId}
            onDelete={setDeleteTarget}
            onChanged={async () => {
              await load()
              onChanged()
            }}
          />
        </ul>
      )}

      <Link to={`/dividas/${tx.friend_id}`} onClick={onClose} className={`${secondaryButton} flex w-full items-center justify-center`}>
        {t('mv.seeFriend')}
      </Link>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t('mv.deleteQ')}
        message={t('mv.deleteMsg')}
        confirmLabel={t('mv.delete')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  )
}
