import { t } from '../i18n'
import { ChevronLeft, Pencil, Plus } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import CollapsibleSection from '../components/CollapsibleSection'
import ConfirmDialog from '../components/ConfirmDialog'
import { EmptyState, ErrorNotice, PageSkeleton } from '../components/Feedback'
import FriendAvatar from '../components/FriendAvatar'
import FriendRequestPanel from '../components/FriendRequestPanel'
import InviteButton from '../components/InviteButton'
import LedgerEntryRow from '../components/LedgerEntryRow'
import Money from '../components/Money'
import NewExpenseSheet from '../components/NewExpenseSheet'
import OpeningBalanceOffer from '../components/OpeningBalanceOffer'
import ReminderButtons from '../components/ReminderButtons'
import RepaymentSheet from '../components/RepaymentSheet'
import ShareSummaryButtons from '../components/ShareSummaryButtons'
import { useToast } from '../context/toastContext'
import { getCurrentUserId, listCategories } from '../lib/db'
import { countGroupParts, createRepayment, setEntryCategory, setEntryForgiveness, deleteEntry, deleteFriend, listEntries, listFriendsWithBalance, updateFriend } from '../lib/friendsDb'
import { today } from '../lib/dates'
import { eur } from '../lib/format'
import { formatPhoneDisplay } from '../lib/contactMessage'
import { hasOpenBalance } from '../lib/friendsLogic'
import { balanceOf, describeBalance, entryStates, isArchivedEntry, lifetimeTotals, suggestedRepayment } from '../lib/ledgerMath'
import { hasPendingOpening, privateConfirmedEntries, resendKind } from '../lib/linkedLogic'
import { notifyPendingChanged, onPendingChanged } from '../lib/pendingEvents'
import { createSharedEntry, getMirrorIsLoan } from '../lib/linkedDb'
import Modal from '../components/Modal'
import IconButton from '../components/ui/IconButton'
import {
  dangerButton,
  focusRing,
  inputClass,
  labelClass,
  primaryButton,
  secondaryButton,
  textButton,
} from '../components/ui/styles'
import { errorText } from '../lib/errorText'

const STATE_TEXT = {
  owes_me: 'text-positive',
  i_owe: 'text-negative',
  even: 'text-label-2',
}

export default function FriendLedger() {
  const { friendId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()

  const [friend, setFriend] = useState(null)
  const [entries, setEntries] = useState([])
  const [viewerId, setViewerId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showArchived, setShowArchived] = useState(false)

  const [panel, setPanel] = useState(null) // 'expense' | 'repayment' | null
  const [prefill, setPrefill] = useState(null) // valores de um movimento contestado a reenviar
  const [editing, setEditing] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [phoneDraft, setPhoneDraft] = useState('')
  const [nameError, setNameError] = useState('')
  const [savingName, setSavingName] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [confirmForgive, setConfirmForgive] = useState(false)
  const [spendCategories, setSpendCategories] = useState([])
  const [deleteGroupParts, setDeleteGroupParts] = useState(0)
  const deleteAskRef = useRef(null)
  const [confirmFriendDelete, setConfirmFriendDelete] = useState(false)
  const [showLifetime, setShowLifetime] = useState(true)

  // Só a carga mais recente (e só enquanto o ecrã existe) escreve no estado.
  const loadSeq = useRef(0)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const load = useCallback(
    async ({ silent = false } = {}) => {
      const seq = ++loadSeq.current
      if (!silent) setLoading(true)
      setError('')
      try {
        const [friends, list, me] = await Promise.all([
          listFriendsWithBalance(),
          listEntries(friendId),
          getCurrentUserId(),
        ])
        if (seq !== loadSeq.current || !mounted.current) return
        setFriend(friends.find((f) => f.id === friendId) ?? null)
        setEntries(list)
        setViewerId(me)
      } catch (err) {
        if (seq === loadSeq.current && mounted.current) {
          setError(errorText(err) || t('fl.loadFailed'))
        }
      } finally {
        if (seq === loadSeq.current && mounted.current) setLoading(false)
      }
    },
    [friendId],
  )

  useEffect(() => {
    load()
    // Movimentos e respostas do amigo chegam ao vivo (broadcast) sem piscar o ecrã.
    return onPendingChanged(() => load({ silent: true }))
  }, [load])

  // O toast de sucesso já é mostrado pela própria folha ao guardar.
  async function afterChange() {
    setPanel(null)
    setPrefill(null)
    await load()
  }

  function togglePanel(name) {
    setPrefill(null)
    setPanel(panel === name ? null : name)
  }

  // "Corrigir e reenviar": abre a folha certa com os valores do movimento contestado.
  async function handleResend(entry) {
    // "Emprestei-lhe" e "Paguei uma compra dele" gravam a mesma linha deste lado; só a do amigo
    // diz se era um empréstimo. Sem resposta, abre como estava (o tipo continua editável).
    let mirrorIsLoan = false
    if (entry.kind === 'paid_for_them') mirrorIsLoan = await getMirrorIsLoan(entry.id).catch(() => false)
    setPrefill({
      id: entry.id,
      kind: resendKind(entry, mirrorIsLoan),
      amount: entry.amount,
      note: entry.note ?? '',
      occurredOn: entry.occurred_on,
      dueOn: entry.due_on ?? '',
      settlement: entry.settlement ?? undefined,
      accountId: entry.bank_account_id ?? undefined,
      categoryId: entry.bank_category_id ?? undefined,
    })
    setPanel(entry.kind === 'repaid_to_me' || entry.kind === 'repaid_to_them' ? 'repayment' : 'expense')
  }

  async function handleSaveName(e) {
    e.preventDefault()
    setSavingName(true)
    setNameError('')
    try {
      const updated = await updateFriend({ id: friend.id, name: nameDraft, phone: phoneDraft })
      setFriend((f) => ({ ...f, name: updated.name, phone: updated.phone }))
      setEditing(false)
      toast.success(t('fl.updated'))
    } catch (err) {
      setNameError(errorText(err) || t('fl.saveFailed'))
    } finally {
      setSavingName(false)
    }
  }

  // Categorias de gasto para os "ele pagou por mim" (o consumo é teu).
  useEffect(() => {
    listCategories()
      .then((cats) => setSpendCategories(cats.filter((c) => c.type === 'expense' && !c.is_lending)))
      .catch(() => {})
  }, [])

  async function handleSetCategory(entry, categoryId) {
    try {
      await setEntryCategory(entry.id, categoryId)
      setEntries((prev) => prev.map((e) => (e.id === entry.id ? { ...e, category_id: categoryId } : e)))
    } catch (err) {
      toast.error(t('owed.saveFailed', { msg: errorText(err) }))
    }
  }

  // Perdoar tudo o que falta: zera a ficha sem mexer em contas. Perdoar o que
  // te devem conta como gasto teu na data da dívida; ser perdoado não conta nada.
  async function handleForgive() {
    const suggestion = suggestedRepayment(balanceOf(entries))
    setConfirmForgive(false)
    if (!suggestion) return
    try {
      const forgiveFields = {
        friendId: friend.id,
        kind: suggestion.kind,
        amount: suggestion.amount,
        note: t(balance > 0 ? 'forgive.button' : 'forgive.buttonOwed'),
        occurredOn: today(),
        settlement: 'offset',
        accountId: null,
        categoryId: null,
      }
      if (friend.status === 'connected') {
        // Amigo ligado: o movimento é partilhado e a outra pessoa tem de o confirmar.
        const id = await createSharedEntry(forgiveFields)
        if (id) await setEntryForgiveness(id)
        notifyPendingChanged()
      } else {
        await createRepayment({ ...forgiveFields, isForgiveness: true })
      }
      toast.success(t('forgive.done'))
      await afterChange()
    } catch (err) {
      toast.error(t('forgive.failed', { msg: errorText(err) }))
    }
  }

  // Ao pedir para apagar uma dívida ligada a um registo dividido, vê quantas
  // partes ele tem para avisar que o registo fica com menos uma.
  function askDeleteEntry(entry) {
    setDeleteGroupParts(0)
    deleteAskRef.current = entry?.id
    setDeleteTarget(entry)
    if (entry?.transaction_id) {
      countGroupParts(entry.transaction_id, entry.amount).then((n) => {
        // Ignora respostas de um pedido de apagar anterior.
        if (deleteAskRef.current === entry.id) setDeleteGroupParts(n)
      })
    }
  }

  async function handleDeleteEntry({ keepAsOwn = false } = {}) {
    const entry = deleteTarget
    setDeleteTarget(null)
    try {
      const keepCategory = spendCategories.find((c) => c.name === 'Outros Gastos') ?? spendCategories[0]
      await deleteEntry(entry, keepAsOwn && keepCategory ? { keepAsCategoryId: keepCategory.id } : {})
      await load()
      toast.success(t('fl.entryDeleted'))
    } catch (err) {
      toast.error(errorText(err) || t('fl.entryDeleteFailed'))
    }
  }

  async function handleDeleteFriend() {
    setConfirmFriendDelete(false)
    try {
      await deleteFriend(friend.id)
      toast.success(t('fl.friendDeleted'))
      navigate('/dividas')
    } catch (err) {
      toast.error(errorText(err) || t('fl.friendDeleteFailed'))
    }
  }

  if (loading && !friend) return <PageSkeleton />
  if (error && !friend) return <ErrorNotice message={error} onRetry={load} />

  if (!friend) {
    return (
      <div className="space-y-3">
        <p className="text-label">{t('fl.notFound')}</p>
        <Link to="/dividas" className={`inline-flex min-h-11 items-center text-sm underline ${focusRing}`}>
          {t('fl.backToFriends')}
        </Link>
      </div>
    )
  }

  const balance = balanceOf(entries)
  const states = entryStates(entries)
  const { state, amount } = describeBalance(balance)
  const repayment = suggestedRepayment(balance)
  const canDeleteFriend = friend.status === 'local' && !hasOpenBalance(balance)
  const connected = friend.status === 'connected'
  // Cancelados, anulados e arquivados saem da lista principal e ficam atrás de "Arquivados".
  const activeEntries = entries.filter((e) => !isArchivedEntry(e))
  const archivedEntries = entries.filter(isArchivedEntry)
  const lifetime = lifetimeTotals(entries)
  const privateOnly = privateConfirmedEntries(entries)
  const privateBalance = balanceOf(privateOnly)
  const showOpeningOffer = connected && privateBalance !== 0 && !hasPendingOpening(entries)
  // Também os empréstimos (emprestei-lhe / emprestou-me) criam uma transação na conta.
  const deleteHasBank =
    Boolean(deleteTarget?.transaction_id) && (deleteTarget?.settlement === 'bank' || deleteTarget?.kind === 'paid_for_them' || deleteTarget?.is_loan)

  function startEditing(phone) {
    setNameDraft(friend.name)
    setPhoneDraft(phone)
    setNameError('')
    setEditing(true)
  }

  function closePanel() {
    setPanel(null)
    setPrefill(null)
  }

  return (
    <div className="space-y-8">
      {error && <ErrorNotice message={error} onRetry={load} />}

      <div className="-mb-4 flex items-center justify-between">
        <button
          type="button"
          // Volta exatamente para onde estavas (ex. a linha em Registo) quando vieste de
          // dentro da app; só cai em /dividas se abriste esta página diretamente (sem
          // histórico para trás).
          onClick={() => {
            if (location.key !== 'default') navigate(-1)
            else navigate('/dividas')
          }}
          className="pressable -ml-2 inline-flex min-h-11 items-center gap-0.5 rounded-control pr-3 pl-1 text-[1.0625rem] text-accent"
        >
          <ChevronLeft size={24} strokeWidth={2.1} aria-hidden="true" /> {t('fl.back')}
        </button>
        {!editing && (
          <IconButton
            label={t('fl.editDetails')}
            tone="accent"
            className="-mr-2"
            onClick={() => startEditing(friend.phone ?? '')}
          >
            <Pencil size={20} aria-hidden="true" />
          </IconButton>
        )}
      </div>

      {editing ? (
        <form onSubmit={handleSaveName} className="space-y-3 rounded-group bg-surface p-4">
          <div>
            <label htmlFor="friend-edit-name" className={labelClass}>
              {t('fr.name')}
            </label>
            <input
              id="friend-edit-name"
              type="text"
              autoComplete="off"
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="friend-edit-phone" className={labelClass}>
              {t('fr.phone')}
            </label>
            <input
              id="friend-edit-phone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              placeholder={t('fr.phonePlaceholder')}
              value={phoneDraft}
              onChange={(e) => setPhoneDraft(e.target.value)}
              className={inputClass}
            />
          </div>
          {nameError && (
            <p role="alert" className="text-[0.9375rem] text-negative">
              {nameError}
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditing(false)} className={`${secondaryButton} flex-1`}>
              {t('common.cancel')}
            </button>
            <button type="submit" disabled={savingName} className={`${primaryButton} flex-[2]`}>
              {savingName ? t('common.saving') : t('common.save')}
            </button>
          </div>
        </form>
      ) : (
        // Identidade ao centro, como um cartão de contacto: fotografia grande,
        // nome e telefone. O lápis de editar subiu para o canto de cima.
        <header className="flex flex-col items-center text-center">
          <FriendAvatar name={friend.name} avatarPath={friend.avatarPath} size="lg" />
          <h1 className="mt-3 max-w-full truncate text-[1.75rem] leading-tight font-bold tracking-tight text-label">
            {friend.name}
          </h1>
          {friend.phone ? (
            <p className="mt-0.5 text-[0.9375rem] text-label-2">{formatPhoneDisplay(friend.phone)}</p>
          ) : (
            <button type="button" onClick={() => startEditing('')} className={textButton}>
              {t('fl.addPhone')}
            </button>
          )}
        </header>
      )}

      <FriendRequestPanel friend={friend} onChanged={() => load({ silent: true })} />

      {friend.status !== 'connected' && <InviteButton friend={friend} />}

      {showOpeningOffer && (
        <OpeningBalanceOffer friend={friend} balance={privateBalance} onShared={() => load({ silent: true })} />
      )}

      {/* O número principal do ecrã. O sentido ("Deve-te" / "Deves-lhe") fica
          numa linha própria por cima do valor, para valores grandes não
          partirem a linha. */}
      <section aria-label={t('fl.balanceAria')} className="rounded-group bg-surface p-5 text-center">
        <p className="text-[0.8125rem] font-medium text-label-2">{t('fl.rightNow')}</p>
        {state === 'even' ? (
          <p className="mt-1 text-[1.75rem] leading-tight font-bold tracking-tight text-label-2">{t('fl.even')}</p>
        ) : (
          <>
            <p className={`mt-1 text-[1.0625rem] font-semibold ${STATE_TEXT[state]}`}>
              {state === 'owes_me' ? t('fr.owesYou') : t('fr.youOwe')}
            </p>
            <p className={`amount display truncate text-[2.5rem] leading-tight font-bold tracking-tight ${STATE_TEXT[state]}`}>
              <Money value={amount} />
            </p>
          </>
        )}

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => togglePanel('expense')}
            className={`${primaryButton} flex flex-1 items-center justify-center gap-1`}
          >
            <Plus size={17} strokeWidth={2.4} aria-hidden="true" /> {t('fl.newExpense')}
          </button>
          {repayment && (
            <button type="button" onClick={() => togglePanel('repayment')} className={`${secondaryButton} min-w-0 flex-1`}>
              {repayment.kind === 'repaid_to_me' ? t('fl.repaidMe') : t('fl.repaidThem')}
              <Money value={repayment.amount} />
            </button>
          )}
        </div>
      </section>

      {repayment && (
        <button type="button" onClick={() => setConfirmForgive(true)} className={`${textButton} w-full`}>
          {t(balance > 0 ? 'forgive.button' : 'forgive.buttonOwed')}
        </button>
      )}

      {balance > 0 && <ReminderButtons friend={friend} balance={balance} entries={entries} />}

      {(lifetime.lent > 0 || lifetime.borrowed > 0) && (
        <CollapsibleSection
          title={t('fl.lifetime')}
          open={showLifetime}
          onToggle={() => setShowLifetime((v) => !v)}
        >
          <div className="space-y-4 text-[0.9375rem]">
            {lifetime.lent > 0 && (
              <dl className="space-y-2">
                <dt className="text-[0.8125rem] font-semibold tracking-wide text-label-2 uppercase">
                  {t('fl.youLent')}
                </dt>
                <div className="flex items-baseline justify-between gap-3">
                  <dd className="text-label-2">{t('fl.lentTotal')}</dd>
                  <dd className="amount font-medium text-label">
                    <Money value={lifetime.lent} />
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dd className="text-label-2">{t('fl.repaidYou')}</dd>
                  <dd className="amount font-medium text-label">
                    <Money value={lifetime.repaidToMe} />
                  </dd>
                </div>
              </dl>
            )}
            {lifetime.borrowed > 0 && (
              <dl className="space-y-2">
                <dt className="text-[0.8125rem] font-semibold tracking-wide text-label-2 uppercase">
                  {t('fl.theyLent')}
                </dt>
                <div className="flex items-baseline justify-between gap-3">
                  <dd className="text-label-2">{t('fl.borrowedTotal')}</dd>
                  <dd className="amount font-medium text-label">
                    <Money value={lifetime.borrowed} />
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dd className="text-label-2">{t('fl.youRepaid')}</dd>
                  <dd className="amount font-medium text-label">
                    <Money value={lifetime.repaidToThem} />
                  </dd>
                </div>
              </dl>
            )}
          </div>
        </CollapsibleSection>
      )}

      {/* Gasto e devolução abrem numa folha por cima da página, em vez de um
          formulário a meio do ecrã que empurrava a lista de movimentos. As
          folhas só existem enquanto estão abertas (o Modal não as monta
          fechado), por isso começam sempre limpas, como antes. */}
      <Modal open={panel === 'expense'} onClose={closePanel}>
        <NewExpenseSheet
          key={prefill?.id ?? 'new'}
          friend={friend}
          prefill={prefill}
          onStale={() => load({ silent: true })}
          onDone={() => afterChange()}
          onCancel={closePanel}
        />
      </Modal>
      <Modal open={panel === 'repayment' && Boolean(repayment || prefill)} onClose={closePanel}>
        <RepaymentSheet
          key={prefill?.id ?? 'new'}
          friend={friend}
          balance={balance}
          entries={entries}
          prefill={prefill}
          onStale={() => load({ silent: true })}
          onDone={() => afterChange()}
          onCancel={closePanel}
        />
      </Modal>

      <section className="space-y-3">
        <h2 className="px-4 text-[0.8125rem] font-semibold tracking-wide text-label-2 uppercase">{t('fl.entries')}</h2>
        {entries.length > 0 && <ShareSummaryButtons friend={friend} balance={balance} entries={entries} />}
        {activeEntries.length === 0 ? (
          <EmptyState
            title={t('fl.noEntries')}
            description={t('fl.noEntriesBody')}
          />
        ) : (
          <ul className="grouped overflow-hidden rounded-group bg-surface">
            {activeEntries.map((entry) => (
              <LedgerEntryRow
                key={entry.id}
                entry={entry}
                friend={friend}
                viewerId={viewerId}
                state={states.get(entry.id)}
                categories={spendCategories}
                onSetCategory={handleSetCategory}
                onDelete={askDeleteEntry}
                onChanged={() => load({ silent: true })}
                onResend={handleResend}
              />
            ))}
          </ul>
        )}
      </section>

      {archivedEntries.length > 0 && (
        <CollapsibleSection
          title={t('fl.archived', { n: archivedEntries.length })}
          description={t('fl.archivedHint')}
          open={showArchived}
          onToggle={() => setShowArchived((v) => !v)}
        >
          <ul className="grouped -mx-4 overflow-hidden">
            {archivedEntries.map((entry) => (
              <LedgerEntryRow
                  key={entry.id}
                  entry={entry}
                  friend={friend}
                  viewerId={viewerId}
                  state={states.get(entry.id)}
                  categories={spendCategories}
                  onSetCategory={handleSetCategory}
                  onDelete={askDeleteEntry}
                  onChanged={() => load({ silent: true })}
                  onResend={handleResend}
                />
            ))}
          </ul>
        </CollapsibleSection>
      )}

      <section>
        {canDeleteFriend ? (
          <button type="button" onClick={() => setConfirmFriendDelete(true)} className={`${dangerButton} w-full`}>
            {t('fl.deleteFriend')}
          </button>
        ) : (
          <p className="px-4 text-center text-[0.8125rem] leading-snug text-label-2">
            {friend.status === 'invited'
              ? t('fl.cancelInviteFirst')
              : friend.status === 'connected'
                ? t('fl.linkedNoDelete')
                : t('fl.onlyWhenEven')}
          </p>
        )}
      </section>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t('mv.deleteQ')}
        message={
          deleteGroupParts > 1
            ? t('fl.deleteEntryInGroup', { n: deleteGroupParts })
            : deleteHasBank
              ? t('fl.deleteEntryWithTx')
              : t('mv.deleteMsg')
        }
        confirmLabel={t('mv.delete')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => handleDeleteEntry()}
        secondaryLabel={deleteGroupParts > 1 && spendCategories.length > 0 ? t('fl.keepAsOwn') : undefined}
        onSecondary={() => handleDeleteEntry({ keepAsOwn: true })}
      />
      <ConfirmDialog
        open={confirmForgive}
        title={t(balance > 0 ? 'forgive.confirmTitle' : 'forgive.confirmTitleOwed', { value: eur(Math.abs(balance)) })}
        message={t(balance > 0 ? 'forgive.confirmLose' : 'forgive.confirmGain', { name: friend.name, value: eur(Math.abs(balance)) })}
        confirmLabel={t('forgive.confirmOk')}
        onCancel={() => setConfirmForgive(false)}
        onConfirm={handleForgive}
      />
      <ConfirmDialog
        open={confirmFriendDelete}
        title={t('fl.deleteFriendQ', { name: friend.name })}
        message={entries.some((e) => e.is_forgiveness || e.kind === 'paid_for_me') ? t('fl.deleteFriendForgivenMsg') : t('fl.deleteFriendMsg')}
        confirmLabel={t('fl.deleteFriend')}
        onCancel={() => setConfirmFriendDelete(false)}
        onConfirm={handleDeleteFriend}
      />
    </div>
  )
}
