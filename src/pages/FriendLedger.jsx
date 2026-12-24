import { t } from '../i18n'
import { Ellipsis, Link2, Plus, ReceiptText } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import BackButton from '../components/BackButton'
import CollapsibleSection from '../components/CollapsibleSection'
import ConfirmDialog from '../components/ConfirmDialog'
import { EmptyState, ErrorNotice, ListSkeleton } from '../components/Feedback'
import FriendAvatar from '../components/FriendAvatar'
import FriendForm from '../components/FriendForm'
import FriendMoreSheet from '../components/FriendMoreSheet'
import FriendRequestPanel from '../components/FriendRequestPanel'
import LedgerEntryRow from '../components/LedgerEntryRow'
import Money from '../components/Money'
import NewExpenseSheet from '../components/NewExpenseSheet'
import OpeningBalanceOffer from '../components/OpeningBalanceOffer'
import RepaymentSheet from '../components/RepaymentSheet'
import ReceiptSheet from '../components/receipt/ReceiptSheet'
import { useAuth } from '../context/AuthContext'
import { useMoneyText } from '../context/privacyContext'
import { useToast } from '../context/toastContext'
import { listCategories } from '../lib/db'
import { getEntryPurchase, setEntryCategory, deleteEntry, deleteFriend, listEntries, listFriendsWithBalance, saveFriendEntry } from '../lib/friendsDb'
import { today } from '../lib/dates'
import { keepCategoryId, maxShare, releaseEffect } from '../lib/entryRelease'
import { formatPhoneDisplay } from '../lib/contactMessage'
import { balanceOf, describeBalance, entryStates, isArchivedEntry, lifetimeTotals, suggestedRepayment } from '../lib/ledgerMath'
import { hasPendingOpening, privateConfirmedEntries, resendKind } from '../lib/linkedLogic'
import { notifyPendingChanged } from '../lib/pendingEvents'
import { getMirrorIsLoan, unlinkFriend } from '../lib/linkedDb'
import { friendReceipt } from '../lib/receipt'
import { readSaved } from '../lib/savedState'
import { createSaveOnce } from '../lib/saveOnce'
import { useLiveRefresh } from '../lib/useLiveRefresh'
import Modal from '../components/Modal'
import { primaryButton, secondaryButton, textButton } from '../components/ui/styles'
import { errorText } from '../lib/errorText'

const STATE_TEXT = {
  owes_me: 'text-positive',
  i_owe: 'text-negative',
  even: 'text-label-2',
}

// O que ficou guardado neste aparelho (páginas Amigos e Registo), para a ficha abrir logo.
function savedLedger(friendId) {
  return {
    friend: readSaved('friends')?.list.find((f) => f.id === friendId) ?? null,
    entries:
      readSaved('friendEntries')
        ?.entries.filter((e) => e.friend_id === friendId)
        .sort((a, b) => (a.occurred_on === b.occurred_on ? (a.created_at < b.created_at ? 1 : -1) : a.occurred_on < b.occurred_on ? 1 : -1)) ?? null,
  }
}

// Um sentido dos totais desde sempre. `rows`: [nome, valor]; as que não se aplicam vêm a falso.
function Totals({ title, rows }) {
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold tracking-wide text-label-2 uppercase">{title}</h3>
      <dl className="space-y-2">
        {rows.filter(Boolean).map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3">
            <dt className="text-label-2">{label}</dt>
            <dd className="amount font-medium text-label">
              <Money value={value} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export default function FriendLedger() {
  const { friendId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const money = useMoneyText()
  const viewerId = useAuth().user.id

  const [saved] = useState(() => savedLedger(friendId))
  const [saveOnce] = useState(createSaveOnce)
  const [friend, setFriend] = useState(saved.friend)
  const [entries, setEntries] = useState(saved.entries) // null = a carregar
  const [loading, setLoading] = useState(true) // só até à primeira leitura do servidor
  const [error, setError] = useState('')
  const [showArchived, setShowArchived] = useState(false)

  // Vindo de "Registar devolução" no detalhe de um registo: abre logo a folha com essa dívida.
  const [repayTarget, setRepayTarget] = useState(location.state?.repay?.entryId ?? null)
  const [panel, setPanel] = useState(repayTarget ? 'repayment' : null) // 'expense' | 'repayment' | 'more' | 'edit' | null
  const [receipt, setReceipt] = useState(null)
  const [prefill, setPrefill] = useState(null) // valores de um movimento contestado a reenviar
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [confirm, setConfirm] = useState(null) // 'forgive' | 'unlink' | 'deleteFriend' | null
  const [spendCategories, setSpendCategories] = useState([])
  const [deletePurchase, setDeletePurchase] = useState(null) // transação ligada ao que se vai apagar
  const deleteAskRef = useRef(null)
  const [showLifetime, setShowLifetime] = useState(true)

  // Só a carga mais recente escreve no estado.
  const loadSeq = useRef(0)
  const load = useCallback(async () => {
    const seq = ++loadSeq.current
    try {
      const [friends, list] = await Promise.all([listFriendsWithBalance(), listEntries(friendId)])
      if (seq !== loadSeq.current) return
      setFriend(friends.find((f) => f.id === friendId) ?? null)
      setEntries(list)
      setError('')
    } catch (err) {
      if (seq === loadSeq.current) setError(errorText(err) || t('fl.loadFailed'))
    } finally {
      if (seq === loadSeq.current) setLoading(false)
    }
  }, [friendId])

  useEffect(() => {
    load()
  }, [load])
  // Movimentos e respostas do amigo chegam ao vivo (broadcast).
  useLiveRefresh(load)

  // Recarregar a página não volta a abrir a folha da devolução.
  useEffect(() => {
    if (location.state?.repay) navigate('.', { replace: true, state: null })
  }, [location.state, navigate])

  // O toast de sucesso já é mostrado pela própria folha ao guardar.
  async function afterChange() {
    closePanel()
    await load()
  }

  function closePanel() {
    setPanel(null)
    setPrefill(null)
    setRepayTarget(null)
  }

  // Da folha "Mais opções" para uma pergunta.
  function ask(name) {
    setPanel(null)
    setConfirm(name)
  }

  // "Corrigir e reenviar": abre a folha certa com os valores do movimento contestado.
  async function handleResend(entry) {
    // "Emprestei-lhe" e "Paguei uma compra dele" gravam a mesma linha deste lado; só a do amigo
    // diz se era um empréstimo. Sem resposta, abre como estava (o tipo continua editável).
    let mirrorIsLoan = false
    let purchase = null
    try {
      ;[mirrorIsLoan, purchase] = await Promise.all([
        entry.kind === 'paid_for_them' ? getMirrorIsLoan(entry.id).catch(() => false) : false,
        getEntryPurchase(entry),
      ])
    } catch (err) {
      // Sem saber se é parte de uma compra, reenviar podia registar o dinheiro duas vezes.
      toast.error(errorText(err))
      return
    }
    const isShare = releaseEffect(entry, purchase) === 'share'
    setPrefill({
      id: entry.id,
      kind: resendKind(entry, mirrorIsLoan),
      amount: entry.amount,
      note: entry.note ?? '',
      occurredOn: entry.occurred_on,
      dueOn: entry.due_on ?? '',
      settlement: entry.settlement ?? undefined,
      accountId: entry.bank_account_id ?? purchase?.account_id ?? undefined,
      categoryId: entry.bank_category_id ?? entry.category_id ?? undefined,
      share: isShare ? { transactionId: purchase.id, total: purchase.amount, max: maxShare(purchase) } : undefined,
    })
    setPanel(entry.kind === 'repaid_to_me' || entry.kind === 'repaid_to_them' ? 'repayment' : 'expense')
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
    setConfirm(null)
    if (!suggestion) return
    try {
      const entry = {
        friendId: friend.id,
        kind: suggestion.kind,
        amount: suggestion.amount,
        note: t('forgive.entryNote'),
        occurredOn: today(),
        settlement: 'offset',
        isForgiveness: true,
      }
      await saveOnce(entry, (id) => saveFriendEntry({ ...entry, id }))
      // Amigo ligado: o movimento é partilhado e a outra pessoa tem de o confirmar.
      if (friend.status === 'connected') notifyPendingChanged()
      toast.success(t('forgive.done'))
      await afterChange()
    } catch (err) {
      toast.error(t('forgive.failed', { msg: errorText(err) }))
    }
  }

  // Antes de perguntar, vê o que está ligado na conta: o aviso tem de dizer o que vai acontecer.
  async function askDeleteEntry(entry) {
    deleteAskRef.current = entry.id
    try {
      const purchase = await getEntryPurchase(entry)
      // Ignora respostas de um pedido de apagar anterior.
      if (deleteAskRef.current !== entry.id) return
      setDeletePurchase(purchase)
      setDeleteTarget(entry)
    } catch (err) {
      toast.error(errorText(err) || t('fl.entryDeleteFailed'))
    }
  }

  async function handleDeleteEntry({ keepAsOwn = false } = {}) {
    const entry = deleteTarget
    setDeleteTarget(null)
    try {
      const keepId = keepCategoryId(deletePurchase, spendCategories)
      const keep = keepAsOwn && keepId
      await deleteEntry(entry, keep ? { keepAsCategoryId: keepId } : {})
      await load()
      toast.success(
        keep ? t('rel.kept', { category: spendCategories.find((c) => c.id === keepId).name }) : t('fl.entryDeleted'),
      )
    } catch (err) {
      toast.error(errorText(err) || t('fl.entryDeleteFailed'))
    }
  }

  async function handleUnlink() {
    setConfirm(null)
    try {
      await unlinkFriend(friend.id)
      notifyPendingChanged()
      toast.success(t('unlink.done'))
      await load()
    } catch (err) {
      toast.error(errorText(err))
    }
  }

  async function handleDeleteFriend() {
    setConfirm(null)
    try {
      await deleteFriend(friend.id)
      toast.success(t('fl.friendDeleted'))
      navigate('/dividas')
    } catch (err) {
      toast.error(errorText(err) || t('fl.friendDeleteFailed'))
    }
  }

  if (!friend || !entries) {
    return (
      <div className="space-y-4">
        <BackButton to="/dividas" />
        {error ? <ErrorNotice message={error} onRetry={load} /> : loading ? <ListSkeleton /> : <p className="px-1 text-label">{t('fl.notFound')}</p>}
      </div>
    )
  }

  const balance = balanceOf(entries)
  const states = entryStates(entries)
  const { state, amount } = describeBalance(balance)
  const repayment = suggestedRepayment(balance)
  const makeReceipt = () => friendReceipt({ friend, viewerId, entries, money })
  const connected = friend.status === 'connected'
  // Cancelados, anulados e arquivados saem da lista principal e ficam atrás de "Arquivados".
  const activeEntries = entries.filter((e) => !isArchivedEntry(e))
  const archivedEntries = entries.filter(isArchivedEntry)
  const lifetime = lifetimeTotals(entries)
  const privateOnly = privateConfirmedEntries(entries)
  const privateBalance = balanceOf(privateOnly)
  const showOpeningOffer = connected && privateBalance !== 0 && !hasPendingOpening(entries)
  // O que acontece ao registo na conta se o movimento for apagado. Num registo dividido em partes a
  // parte do amigo é uma transação própria (`isOwnPart`): aí escolhe-se apagá-la ou ficar com ela.
  const isOwnPart =
    Boolean(deletePurchase) && deletePurchase.others === 0 && Math.round(deletePurchase.amount * 100) === Math.round(Number(deleteTarget?.amount) * 100)
  const deleteParts = isOwnPart ? deletePurchase.parts.length : 0
  const releaseKind = releaseEffect(deleteTarget, deletePurchase)
  const deleteEffect = releaseKind !== 'share' || !isOwnPart ? releaseKind : deleteParts > 1 ? 'part' : 'whole'
  const deleteMessage = {
    none: 'mv.deleteMsg',
    delete: 'fl.deleteEntryWithTx',
    share: 'fl.deleteEntryShare',
    part: 'fl.deleteEntryInGroup',
    whole: 'fl.deleteEntryWhole',
  }[deleteEffect]

  // Fecha a folha e leva à linha do movimento, onde estão os botões para responder.
  function seeEntry(entry) {
    closePanel()
    setTimeout(() => document.getElementById(`entry-${entry.id}`)?.scrollIntoView({ block: 'center' }), 50)
  }

  return (
    <div className="space-y-8">
      {error && <ErrorNotice message={error} onRetry={load} />}

      <div className="-mb-4">
        <BackButton to="/dividas" />
      </div>

      {/* Identidade ao centro, como um cartão de contacto: fotografia grande, nome, telefone e ligação. */}
      <header className="flex flex-col items-center text-center">
        <FriendAvatar name={friend.name} avatarPath={friend.avatarPath} size="lg" />
        <h1 className="mt-3 max-w-full truncate text-2xl leading-tight font-bold tracking-tight text-label">{friend.name}</h1>
        {friend.phone ? (
          <p className="mt-0.5 text-sm text-label-2">{formatPhoneDisplay(friend.phone)}</p>
        ) : (
          <button type="button" onClick={() => setPanel('edit')} className={textButton}>
            {t('fl.addPhone')}
          </button>
        )}
        {connected && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-positive/10 px-3 py-1 text-xs font-medium text-positive">
            <Link2 size={14} aria-hidden="true" /> {t('freq.linkedBadge')}
          </p>
        )}
      </header>

      <FriendRequestPanel friend={friend} onChanged={load} />

      {showOpeningOffer && (
        <OpeningBalanceOffer friend={friend} balance={privateBalance} onShared={load} />
      )}

      {/* O número principal do ecrã. O sentido ("Deve-te" / "Deves-lhe") fica
          numa linha própria por cima do valor, para valores grandes não
          partirem a linha. */}
      <section aria-label={t('fl.balanceAria')} className="rounded-group bg-surface p-5 text-center">
        <p className="text-xs font-medium text-label-2">{t('fl.rightNow')}</p>
        {state === 'even' ? (
          <p className="mt-1 text-2xl leading-tight font-bold tracking-tight text-label-2">{t('fl.even')}</p>
        ) : (
          <>
            <p className={`mt-1 text-base font-semibold ${STATE_TEXT[state]}`}>
              {state === 'owes_me' ? t('fr.owesYou') : t('fr.youOwe')}
            </p>
            <p className={`amount display truncate text-4xl leading-tight font-bold tracking-tight ${STATE_TEXT[state]}`}>
              <Money value={amount} />
            </p>
          </>
        )}

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setPanel('expense')}
            className={`${primaryButton} flex flex-1 items-center justify-center gap-1`}
          >
            <Plus size={17} strokeWidth={2.4} aria-hidden="true" /> {t('fl.newExpense')}
          </button>
          {repayment && (
            <button type="button" onClick={() => setPanel('repayment')} className={`${secondaryButton} min-w-0 flex-1`}>
              {repayment.kind === 'repaid_to_me' ? t('fl.repaidMe') : t('fl.repaidThem')}
              <Money value={repayment.amount} />
            </button>
          )}
        </div>
        <div className="mt-2 -mb-2 flex flex-wrap justify-center gap-x-2">
          {makeReceipt() && (
            <button type="button" onClick={() => setReceipt(makeReceipt())} className={`${textButton} inline-flex items-center gap-1.5`}>
              <ReceiptText size={18} aria-hidden="true" /> {t('tal.see')}
            </button>
          )}
          <button type="button" onClick={() => setPanel('more')} className={`${textButton} inline-flex items-center gap-1.5`}>
            <Ellipsis size={18} aria-hidden="true" /> {t('fl.more')}
          </button>
        </div>
      </section>

      {(lifetime.lent > 0 || lifetime.borrowed > 0) && (
        <CollapsibleSection
          title={t('fl.lifetime')}
          open={showLifetime}
          onToggle={() => setShowLifetime((v) => !v)}
        >
          <div className="space-y-4 text-sm">
            {lifetime.lent > 0 && (
              <Totals
                title={t('fl.youLent')}
                rows={[
                  [t('fl.lentTotal'), lifetime.lent],
                  [t('fl.repaidYou'), lifetime.repaidToMe],
                  lifetime.forgiven > 0 && [t('fl.youForgave'), lifetime.forgiven],
                ]}
              />
            )}
            {lifetime.borrowed > 0 && (
              <Totals
                title={t('fl.theyLent')}
                rows={[
                  [t('fl.borrowedTotal'), lifetime.borrowed],
                  [t('fl.youRepaid'), lifetime.repaidToThem],
                  lifetime.forgivenMe > 0 && [t('fl.theyForgave'), lifetime.forgivenMe],
                ]}
              />
            )}
          </div>
        </CollapsibleSection>
      )}

      {/* Gasto e devolução abrem numa folha por cima da página, em vez de um
          formulário a meio do ecrã que empurrava a lista de movimentos. As
          folhas só existem enquanto estão abertas (o Modal não as monta
          fechado), por isso começam sempre limpas, como antes. */}
      <ReceiptSheet receipt={receipt} fileName="stingy-talao.png" onClose={() => setReceipt(null)} />
      <Modal open={panel === 'more'} onClose={closePanel} label={t('fl.more')}>
        <FriendMoreSheet
          friend={friend}
          balance={balance}
          entries={entries}
          onEdit={() => setPanel('edit')}
          onForgive={() => ask('forgive')}
          onUnlink={() => ask('unlink')}
          onDelete={() => ask('deleteFriend')}
          onChanged={load}
        />
      </Modal>
      <Modal open={panel === 'edit'} onClose={closePanel} label={t('fl.editDetails')}>
        <FriendForm
          friend={friend}
          onSaved={(updated) => {
            setFriend((f) => ({ ...f, name: updated.name, phone: updated.phone }))
            closePanel()
          }}
        />
      </Modal>
      <Modal open={panel === 'expense'} onClose={closePanel} label={t('sheet.newExpenseWith', { name: friend.name })}>
        <NewExpenseSheet
          key={prefill?.id ?? 'new'}
          friend={friend}
          prefill={prefill}
          onStale={load}
          onDone={afterChange}
        />
      </Modal>
      <Modal open={panel === 'repayment' && !loading && Boolean(repayment || prefill)} onClose={closePanel} label={t((prefill ?? repayment)?.kind === 'repaid_to_them' ? 'sheet.iRepaid' : 'sheet.theyRepaid', { name: friend.name })}>
        <RepaymentSheet
          key={prefill?.id ?? 'new'}
          friend={friend}
          balance={balance}
          entries={entries}
          prefill={prefill}
          initialTargetId={repayTarget}
          onStale={load}
          onDone={afterChange}
          onSeeEntry={seeEntry}
        />
      </Modal>

      <section className="space-y-3">
        <h2 className="px-4 text-xs font-semibold tracking-wide text-label-2 uppercase">{t('fl.entries')}</h2>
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
                onChanged={load}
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
                  onChanged={load}
                  onResend={handleResend}
                />
            ))}
          </ul>
        </CollapsibleSection>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={t('mv.deleteQ')}
        message={t(deleteMessage, { n: deleteParts, value: money(deleteTarget?.amount ?? 0) })}
        confirmLabel={t('mv.delete')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => handleDeleteEntry()}
        secondaryLabel={
          spendCategories.length === 0
            ? undefined
            : deleteEffect === 'part'
              ? t('fl.keepAsOwn')
              : deleteEffect === 'whole'
                ? t('rel.keep')
                : undefined
        }
        onSecondary={() => handleDeleteEntry({ keepAsOwn: true })}
      />
      <ConfirmDialog
        open={confirm === 'forgive'}
        title={t(balance > 0 ? 'forgive.confirmTitle' : 'forgive.confirmTitleOwed', { value: money(Math.abs(balance)) })}
        message={t(balance > 0 ? 'forgive.confirmLose' : 'forgive.confirmGain', { name: friend.name, value: money(Math.abs(balance)) })}
        confirmLabel={t('forgive.confirmOk')}
        onCancel={() => setConfirm(null)}
        onConfirm={handleForgive}
      />
      <ConfirmDialog
        open={confirm === 'unlink'}
        title={t('unlink.q', { name: friend.name })}
        message={t('unlink.msg', { name: friend.name })}
        confirmLabel={t('unlink.ok')}
        onCancel={() => setConfirm(null)}
        onConfirm={handleUnlink}
      />
      <ConfirmDialog
        open={confirm === 'deleteFriend'}
        title={t('fl.deleteFriendQ', { name: friend.name })}
        message={entries.some((e) => e.is_forgiveness || e.kind === 'paid_for_me') ? t('fl.deleteFriendForgivenMsg') : t('fl.deleteFriendMsg')}
        confirmLabel={t('fl.deleteFriend')}
        onCancel={() => setConfirm(null)}
        onConfirm={handleDeleteFriend}
      />
    </div>
  )
}
