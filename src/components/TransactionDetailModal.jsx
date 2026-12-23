import { t } from '../i18n'
import { ArrowRightLeft, Link2, Receipt, Split, X } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { useToast } from '../context/toastContext'
import { createTransaction, createTransfer, deleteTransaction, deleteTransfer, getCurrentUserId, deleteTransactionsWithLinks, updateLinkedTransaction, updateTransaction, updateTransactionsBulk } from '../lib/db'
import { deleteEntry, getLedgerEntry } from '../lib/friendsDb'
import { blocksTransactionEdit, transactionLinkedMessage } from '../lib/linkedLogic'
import { currencySymbol, eur } from '../lib/format'
import ConfirmDialog from './ConfirmDialog'
import OptionalTimeField from './OptionalTimeField'
import LedgerEntryRow from './LedgerEntryRow'
import DebtChips from './DebtChips'
import PartsPanel from './PartsPanel'
import { groupSummary } from '../lib/parts'
import Modal from './Modal'
import { buttonBase, focusRing, inputClass } from './ui/styles'
import { errorText } from '../lib/errorText'

// Os botões deste modal dividem a linha a meio (flex-1) por cima do estilo comum.
const primaryButton = `${buttonBase} flex-1 bg-accent-fill text-white`
const secondaryButton = `${buttonBase} flex-1 bg-fill text-label`
const dangerButton = `${buttonBase} flex-1 bg-negative/12 text-negative`

const TYPE_ICON = { transaction: Receipt, transfer: ArrowRightLeft, ledger: Link2 }

// Cabeçalho uniforme dos 3 tipos: ícone, título, "x" para fechar.
function ModalHeader({ titleId, icon: Icon, children, onClose }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <h2 id={titleId} className="flex min-w-0 items-center gap-2 pt-1.5 text-[1.25rem] leading-tight font-bold tracking-tight text-label">
        <Icon size={20} className="shrink-0 text-label-2" aria-hidden="true" />
        {children}
      </h2>
      <button
        type="button"
        onClick={onClose}
        aria-label={t('common.close')}
        className={`pressable -mt-1.5 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full bg-fill text-label-2 ${focusRing}`}
      >
        <X size={20} strokeWidth={2.4} aria-hidden="true" />
      </button>
    </div>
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
  canSplit,
  startSplitting = false,
  onClose,
  onUpdated,
  onDeleted,
  onRestored,
  onRowChanged,
  onPartsSaved,
}) {
  const titleId = useId()

  return (
    <Modal open={tx !== null} onClose={onClose} labelledBy={titleId}>
      {tx?.source === 'transaction' && (
        <TransactionBody
          key={tx.id}
          tx={tx}
          categories={categories}
          accounts={accounts}
          linkedEntry={linkedEntry}
          debts={debts}
          group={group}
          canSplit={canSplit}
          startSplitting={startSplitting}
          titleId={titleId}
          onClose={onClose}
          onUpdated={onUpdated}
          onDeleted={onDeleted}
          onRestored={onRestored}
          onPartsSaved={onPartsSaved}
        />
      )}
      {tx?.source === 'transfer' && (
        <TransferBody tx={tx} titleId={titleId} onClose={onClose} onDeleted={onDeleted} onRestored={onRestored} />
      )}
      {tx?.source === 'ledger' && (
        <LedgerBody tx={tx} titleId={titleId} onClose={onClose} onRowChanged={onRowChanged} />
      )}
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
  canSplit,
  startSplitting,
  titleId,
  onClose,
  onUpdated,
  onDeleted,
  onRestored,
  onPartsSaved,
}) {
  const toast = useToast()
  const [splitting, setSplitting] = useState(Boolean(startSplitting))
  const [amount, setAmount] = useState(tx.amount)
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
    const numericAmount = Number(amount)
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError(t('tx.err.amount'))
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
        note: note.trim() || null,
      }
      if (tx.refund_category_id) patch.refund_category_id = refundCategoryId || null
      // Só mexe na hora se mudou (e a coluna só existe depois da migração).
      const before = tx.occurred_time ? tx.occurred_time.slice(0, 5) : ''
      if (occurredTime !== before) patch.occurred_time = occurredTime || null
      // Ligado a um amigo: a base de dados muda também a ficha dele (ou recusa
      // com uma mensagem clara), numa só operação.
      const updated = linkedEntry
        ? await updateLinkedTransaction(tx.id, {
            amount: numericAmount,
            categoryId,
            accountId,
            occurredOn,
            note: note.trim(),
            occurredTime,
            changeTime: 'occurred_time' in patch,
          })
        : await updateTransaction(tx.id, patch)
      // Partes do mesmo registo: conta, data e hora são do registo todo.
      const others = (group ?? []).filter((g) => g.id !== tx.id).map((g) => g.id)
      const shared = {}
      if (accountId !== tx.account_id) shared.account_id = accountId
      if (occurredOn !== tx.occurred_on) shared.occurred_on = occurredOn
      if ('occurred_time' in patch) shared.occurred_time = patch.occurred_time
      if (others.length > 0 && Object.keys(shared).length > 0) await updateTransactionsBulk(others, shared)
      onUpdated({
        ...tx,
        ...updated,
        category_name: categories.find((c) => c.id === updated.category_id)?.name,
        account_name: accounts.find((a) => a.id === updated.account_id)?.name,
      })
      toast.success(t('tx.updated'))
      onClose()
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
        onPartsSaved?.()
        toast.success(t(groupIds ? 'tx.deletedAll' : 'tx.deleted'))
      } catch (err) {
        toast.error(t('common.deleteFailed', { msg: errorText(err) }))
      } finally {
        setBusy(false)
      }
      return
    }
    try {
      await deleteTransaction(tx.id)
      onDeleted(tx.id)
      onClose()
      toast.success(t('tx.deleted'), {
        action: {
          label: t('common.undo'),
          onClick: async () => {
            try {
              await createTransaction({
                amount: Number(tx.amount),
                type: tx.type,
                accountId: tx.account_id,
                categoryId: tx.category_id,
                occurredOn: tx.occurred_on,
                occurredTime: tx.occurred_time ? tx.occurred_time.slice(0, 5) : undefined,
                note: tx.note,
                groupId: tx.group_id ?? undefined,
              })
              onRestored()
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
          onPartsSaved?.()
        }}
      />
    )
  }

  const isLendingTx = categories.find((c) => c.id === tx.category_id)?.is_lending
  const summary = tx.group_id && group?.length > 1 ? groupSummary(group, tx.id) : null

  return (
    <form onSubmit={handleSave} className="space-y-3">
      <ModalHeader titleId={titleId} icon={TYPE_ICON.transaction} onClose={onClose}>
        {t('tx.edit')}
      </ModalHeader>

      {summary && (
        <div className="flex items-center justify-between gap-3 rounded-control bg-fill p-3">
          <p className="min-w-0 text-[0.875rem] text-label">
            {t('parts.inGroup', { index: summary.index, count: summary.count, total: eur(summary.total) })}
          </p>
          <button type="button" onClick={() => setSplitting(true)} className="min-h-11 shrink-0 text-[0.9375rem] font-semibold text-accent">
            {t('parts.seeAll')}
          </button>
        </div>
      )}

      <DebtChips debts={debts} />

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
        <label htmlFor="modal-amount" className="mb-1 block text-xs font-medium text-label-2">
          {t('common.amountIn', { symbol: currencySymbol() })}
        </label>
        <input
          id="modal-amount"
          type="number"
          step="0.01"
          min="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className={inputClass}
        />
      </div>

      {tx.refund_category_id && (
        <div>
          <label htmlFor="modal-refund" className="mb-1 block text-xs font-medium text-label-2">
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

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="modal-category" className="mb-1 block text-xs font-medium text-label-2">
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
        <div>
          <label htmlFor="modal-account" className="mb-1 block text-xs font-medium text-label-2">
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
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="modal-date" className="mb-1 block text-xs font-medium text-label-2">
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
        <OptionalTimeField id="modal-time" label={t("time.label")} value={occurredTime} onChange={setOccurredTime} inputClass={inputClass} labelClass="mb-1 block text-xs font-medium text-label-2" />
      </div>

      <div>
        <label htmlFor="modal-note" className="mb-1 block text-xs font-medium text-label-2">
          {t('common.note')}
        </label>
        <input id="modal-note" type="text" value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
      </div>

      {error && (
        <p role="alert" className="text-sm text-negative">
          {error}
        </p>
      )}

      {!summary && canSplit && !isLendingTx && (
        <button
          type="button"
          onClick={() => setSplitting(true)}
          disabled={busy}
          className={`${secondaryButton} flex w-full items-center justify-center gap-2`}
        >
          <Split size={17} aria-hidden="true" /> {t('parts.split')}
        </button>
      )}

      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? t('common.saving') : t('common.save')}
        </button>
        <button type="button" onClick={onClose} disabled={busy} className={secondaryButton}>
          {t('common.close')}
        </button>
      </div>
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
            ? t('tx.deleteAllMsg', { n: groupIds.length, value: eur(summary?.total ?? tx.amount) })
            : linkedEntry
              ? t('tx.deleteLinkedMsg', {
                  what: tx.note || tx.category_name || t('tx.thisOne'),
                  value: eur(tx.amount),
                  name: linkedEntry.friendName,
                })
              : t('tx.deleteMsg', { what: tx.note || tx.category_name || t('tx.thisOne'), value: eur(tx.amount) })
        }
        confirmLabel={t('common.delete')}
        onCancel={() => setConfirmingDelete(false)}
        onConfirm={handleDelete}
      />
    </form>
  )
}

function TransferBody({ tx, titleId, onClose, onDeleted, onRestored }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  async function handleDelete() {
    setConfirmingDelete(false)
    setBusy(true)
    try {
      await deleteTransfer(tx.id)
      onDeleted(tx.id)
      onClose()
      toast.success(t('tr.deleted'), {
        action: {
          label: t('common.undo'),
          onClick: async () => {
            try {
              await createTransfer({
                fromAccountId: tx.account_id,
                toAccountId: tx.counter_account_id,
                amount: Number(tx.amount),
                occurredOn: tx.occurred_on,
                note: tx.note,
                categoryId: tx.category_id,
                countsAsExpense: tx.counts_as_expense,
              })
              onRestored()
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

  return (
    <div className="space-y-3">
      <ModalHeader titleId={titleId} icon={TYPE_ICON.transfer} onClose={onClose}>
        {tx.note || tx.category_name || t('kind.transfer')}
      </ModalHeader>
      <div className="rounded-control bg-fill p-3">
        <p className="text-sm text-label-2">
          {tx.account_name ?? t('common.account')} → {tx.counter_account_name ?? t('common.account')}
        </p>
        <p className={`mt-1 text-xl font-semibold ${tx.counts_as_expense ? 'text-negative' : 'text-accent'}`}>
          {eur(tx.amount)}
        </p>
        {tx.counts_as_expense && (
          <p className="mt-1 text-xs text-label-2">
            {tx.category_name ?? t('common.noCategory')} · {t('tr.countsAsExpense')}
          </p>
        )}
      </div>

      <div className="flex gap-2">
        <button type="button" onClick={() => setConfirmingDelete(true)} disabled={busy} className={dangerButton}>
          {t('common.delete')}
        </button>
        <button type="button" onClick={onClose} disabled={busy} className={secondaryButton}>
          {t('common.close')}
        </button>
      </div>

      <ConfirmDialog
        open={confirmingDelete}
        title={t('tr.deleteQ')}
        message={t('tr.undoHint')}
        confirmLabel={t('common.delete')}
        onCancel={() => setConfirmingDelete(false)}
        onConfirm={handleDelete}
      />
    </div>
  )
}

// Reaproveita o LedgerEntryRow/PendingEntryActions já usados na página do amigo —
// mesmas ações (aceitar/contestar/cancelar/apagar), mesmas regras, sem duplicar nada.
function LedgerBody({ tx, titleId, onClose, onRowChanged }) {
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
      toast.success(t('mv.deleted'))
      onRowChanged?.()
      onClose()
    } catch (err) {
      toast.error(errorText(err) || t('common.deleteRetry'))
    }
  }

  return (
    <div className="space-y-3">
      <ModalHeader titleId={titleId} icon={TYPE_ICON.ledger} onClose={onClose}>
        {t('mv.with', { name: tx.friend_name })}
      </ModalHeader>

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
              onRowChanged?.()
            }}
          />
        </ul>
      )}

      <div className="flex gap-2">
        <Link to={`/dividas/${tx.friend_id}`} onClick={onClose} className={secondaryButton}>
          <span className="flex items-center justify-center">{t('mv.seeFriend')}</span>
        </Link>
        <button type="button" onClick={onClose} className={secondaryButton}>
          {t('common.close')}
        </button>
      </div>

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
