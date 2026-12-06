import { t } from '../i18n'
import { Split, Undo2, Users } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { suggestAmount, suggestCategoryId } from '../lib/categorySuggest'
import { useToast } from '../context/toastContext'
import { today } from '../lib/dates'
import { createCategory, createTransaction, createTransfer, listCategories, supportsTransactionGroups } from '../lib/db'
import { eur, ptDate } from '../lib/format'
import { createFriend, listFriendsWithBalance } from '../lib/friendsDb'
import { emptyPart, toCents, validateParts } from '../lib/parts'
import { savePartsGroup } from '../lib/partsDb'
import OptionalTimeField from './OptionalTimeField'
import PartsEditor from './PartsEditor'
import FriendPaymentSheet from './FriendPaymentSheet'
import Modal from './Modal'
import Segmented from './ui/Segmented'
import { errorText } from '../lib/errorText'

export default function QuickEntryForm({ accounts, categories, transactions, onCreated, onTransferCreated }) {
  const toast = useToast()
  const [type, setType] = useState('expense')
  const [amount, setAmount] = useState('')
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '')
  const [categoryId, setCategoryId] = useState('')
  const [occurredOn, setOccurredOn] = useState(today())
  const [occurredTime, setOccurredTime] = useState('')
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [suggested, setSuggested] = useState(false)
  const [amountSuggested, setAmountSuggested] = useState(false)
  const categoryTouchedRef = useRef(false)
  const amountTouchedRef = useRef(false)

  // Terceiro modo, ao lado de Gasto/Ganho: mover dinheiro entre as tuas
  // próprias contas (ex. investimento: Conta à Ordem -> XTB). Por omissão é
  // neutro (não conta como Gasto/Ganho); marcar "Conta como gasto do mês"
  // faz-o entrar no Balanço com categoria — sempre UM registo, que atualiza
  // as duas contas sozinho.
  const [transferToId, setTransferToId] = useState('')
  const [transferCountsAsExpense, setTransferCountsAsExpense] = useState(false)

  const [friends, setFriends] = useState([])

  // "Dividir em partes": o valor de cima é o total que saiu/entrou da conta e
  // cada parte tem valor, categoria (ou pessoa) e descrição (lib/parts.js).
  const [canSplit, setCanSplit] = useState(false)
  const [partsOn, setPartsOn] = useState(false)
  const [parts, setParts] = useState([])
  // Registar um pagamento de/para um amigo sem sair do Registo: 'in' | 'out' | null.
  const [friendPayment, setFriendPayment] = useState(null)
  // Ganho que é o reembolso de uma compra (a loja devolveu o dinheiro): desce o gasto dessa
  // categoria em vez de contar como ganho (lib/refunds.js).
  const [refundOn, setRefundOn] = useState(false)
  const [refundCategoryId, setRefundCategoryId] = useState('')
  const [refundOfId, setRefundOfId] = useState('')

  useEffect(() => {
    let cancelled = false
    supportsTransactionGroups()
      .then((ok) => {
        if (!cancelled) setCanSplit(ok)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  // Só carrega a lista quando o utilizador abre "Dividir em partes".
  useEffect(() => {
    if (!partsOn) return
    let cancelled = false
    listFriendsWithBalance()
      .then((list) => {
        if (!cancelled) setFriends(list)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [partsOn])

  // "+ Novo amigo" dentro de uma parte: cria a pessoa sem sair do formulário.
  async function createFriendInline(name) {
    const created = await createFriend({ name, phone: '', requestLink: false })
    setFriends((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name, 'pt')))
    return created
  }

  // Transferência não tem categorias próprias — quando marcada como "conta
  // como gasto", usa as categorias de Gasto normais.
  const categoriesForType = useMemo(
    () => categories.filter((c) => !c.is_lending && c.type === (type === 'transfer' ? 'expense' : type)),
    [categories, type],
  )

  const effectiveCategoryId = categoriesForType.some((c) => c.id === categoryId)
    ? categoryId
    : categoriesForType[0]?.id ?? ''

  // Sugere categoria a partir do histórico quando o utilizador escreve uma nota,
  // desde que não tenha escolhido a categoria manualmente para esta transação.
  useEffect(() => {
    if (type === 'transfer' || categoryTouchedRef.current) return
    const id = suggestCategoryId(note, type, transactions ?? [])
    if (id && categoriesForType.some((c) => c.id === id)) {
      setCategoryId(id)
      setSuggested(true)
    } else {
      setSuggested(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note, type])

  // Além da categoria, sugere também o valor da transação mais recente com
  // nota semelhante (ex. "gasóleo" é quase sempre o mesmo valor) — só
  // enquanto o utilizador não tiver escrito nada no campo valor.
  useEffect(() => {
    if (type === 'transfer' || amountTouchedRef.current) return
    const value = suggestAmount(note, type, transactions ?? [])
    if (value) {
      setAmount(String(value))
      setAmountSuggested(true)
    } else {
      setAmountSuggested(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note, type])

  // Gasto e ganho têm textos e campos diferentes: ao trocar, fecha a secção.
  useEffect(() => {
    setTransferToId('')
    setTransferCountsAsExpense(false)
    setPartsOn(false)
    setParts([])
  }, [type])

  const numericAmount = Number(amount)
  // Compras recentes da categoria escolhida, para ligar o reembolso a uma em concreto (opcional).
  const refundCandidates = useMemo(
    () =>
      (transactions ?? [])
        .filter((tx) => tx.type === 'expense' && tx.category_id === refundCategoryId && !tx.synthetic)
        .slice(0, 15),
    [transactions, refundCategoryId],
  )

  function togglePartsOn() {
    if (partsOn) {
      setPartsOn(false)
      setParts([])
      return
    }
    // Duas partes à partida: a tua (com o valor todo, para baixares) e uma em
    // branco para escolheres a pessoa ou outra categoria.
    setParts([emptyPart({ amount: numericAmount > 0 ? numericAmount.toFixed(2) : '', categoryId: effectiveCategoryId }), emptyPart()])
    setPartsOn(true)
  }

  async function submitParts() {
    const totalCents = toCents(numericAmount)
    const problem = validateParts(totalCents, parts, { type, requireNote: true })
    if (problem) {
      setError(t(problem, { total: eur(numericAmount) }))
      return
    }
    const lendingCategoryId = categories.find((c) => c.type === 'expense' && c.is_lending)?.id
    if (parts.some((p) => p.friendId) && !lendingCategoryId) {
      setError(t('parts.err.noLending'))
      return
    }
    setSubmitting(true)
    setError('')
    try {
      await savePartsGroup({
        base: { type, accountId, occurredOn, occurredTime },
        groupId: null,
        // A nota do registo passa a ser o nome do registo dividido; cada parte
        // tem a sua descrição (sem ela mostra-se a categoria).
        groupTitle: note,
        parts,
        existing: [],
        totalCents,
        lendingCategoryId,
        friends,
      })
      setAmount('')
      setNote('')
      setOccurredOn(today())
      setOccurredTime('')
      setCategoryId('')
      setSuggested(false)
      setAmountSuggested(false)
      categoryTouchedRef.current = false
      amountTouchedRef.current = false
      setPartsOn(false)
      setParts([])
      onTransferCreated?.()
      toast.success(t('parts.created', { value: eur(numericAmount), n: parts.length }))
    } catch (err) {
      toast.error(t('qe.err.save', { msg: errorText(err) }))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!numericAmount || numericAmount <= 0) {
      setError(t('qe.err.amount'))
      return
    }

    if (!accountId) {
      setError(t('qe.err.account'))
      return
    }
    if (!note.trim()) {
      setError(t('qe.err.note'))
      return
    }

    // Transferência: um único registo que atualiza as duas contas sozinho —
    // opcionalmente conta como Gasto do mês (ex. investimentos), senão é
    // neutra. Não há segunda forma de o fazer.
    if (type === 'transfer') {
      if (!transferToId) {
        setError(t('qe.err.toAccount'))
        return
      }
      if (transferToId === accountId) {
        setError(t('qe.err.sameAccount'))
        return
      }
      if (transferCountsAsExpense && !effectiveCategoryId) {
        setError(t('qe.err.expenseCategory'))
        return
      }
      setSubmitting(true)
      setError('')
      try {
        await createTransfer({
          fromAccountId: accountId,
          toAccountId: transferToId,
          amount: numericAmount,
          occurredOn,
          note: note.trim(),
          categoryId: transferCountsAsExpense ? effectiveCategoryId : undefined,
          countsAsExpense: transferCountsAsExpense,
        })
        setAmount('')
        setNote('')
        setOccurredOn(today())
        amountTouchedRef.current = false
        setAmountSuggested(false)
        setTransferToId('')
        setTransferCountsAsExpense(false)
        onTransferCreated?.()
        toast.success(
          transferCountsAsExpense
            ? t('qe.ok.transferExpense', { value: eur(numericAmount) })
            : t('qe.ok.transfer', { value: eur(numericAmount) }),
        )
      } catch (err) {
        toast.error(t('qe.err.save', { msg: errorText(err) }))
      } finally {
        setSubmitting(false)
      }
      return
    }

    if (partsOn) {
      await submitParts()
      return
    }

    const isRefund = type === 'income' && refundOn
    if (isRefund && !refundCategoryId) {
      setError(t('qe.err.refundCategory'))
      return
    }
    if (!isRefund && !effectiveCategoryId) {
      setError(t('qe.err.category'))
      return
    }

    setSubmitting(true)
    setError('')
    try {
      // O ganho do reembolso fica numa categoria de ganhos "Reembolsos" (criada à primeira vez).
      let incomeCategoryId = effectiveCategoryId
      if (isRefund) {
        const name = t('cat.refunds')
        const find = (list) => list.find((c) => c.type === 'income' && !c.is_lending && c.name === name)
        let existing = find(categories)
        if (!existing) {
          try {
            existing = await createCategory({ name, type: 'income' })
          } catch (err) {
            // Já existia (a lista deste ecrã estava desatualizada): usa-a.
            existing = find(await listCategories())
            if (!existing) throw err
          }
        }
        incomeCategoryId = existing.id
      }
      const created = await createTransaction({
        amount: numericAmount,
        type,
        accountId,
        categoryId: incomeCategoryId,
        refundCategoryId: isRefund ? refundCategoryId : undefined,
        refundOfTransactionId: isRefund && refundOfId ? refundOfId : undefined,
        occurredOn,
        occurredTime,
        note: note.trim(),
      })

      setAmount('')
      setNote('')
      setOccurredOn(today())
      setOccurredTime('')
      setCategoryId('')
      setSuggested(false)
      setAmountSuggested(false)
      setRefundOn(false)
      setRefundCategoryId('')
      setRefundOfId('')
      categoryTouchedRef.current = false
      amountTouchedRef.current = false
      onCreated(created)
      toast.success(t(type === 'income' ? 'qe.ok.income' : 'qe.ok.expense', { value: eur(numericAmount) }))
    } catch (err) {
      toast.error(t('qe.err.save', { msg: errorText(err) }))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-group bg-surface p-4"
    >
      {/* A cor deixou de pintar o botão inteiro: a opção escolhida é a pastilha
          elevada, e a cor (vermelho/verde/azul) fica só no texto dela. A
          Transferência só existe com mais de uma conta, como antes. */}
      <Segmented
        label={t('qe.typeLabel')}
        value={type}
        onChange={setType}
        options={[
          { value: 'expense', label: t('kind.expense'), tone: 'negative' },
          { value: 'income', label: t('kind.income'), tone: 'positive' },
          ...(accounts.length > 1 ? [{ value: 'transfer', label: t('kind.transfer'), tone: 'accent' }] : []),
        ]}
      />

      <div>
        <label htmlFor="quick-entry-amount" className="mb-1.5 block text-[0.8125rem] font-medium text-label-2">
          {t('common.amount')}
        </label>
        <input
          id="quick-entry-amount"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          required
          placeholder={eur(0)}
          value={amount}
          onChange={(e) => {
            amountTouchedRef.current = true
            setAmountSuggested(false)
            setAmount(e.target.value)
          }}
          className="amount w-full rounded-control border-0 bg-fill px-4 py-3 text-[2rem]! leading-tight font-bold tracking-tight text-label placeholder:text-label-3 focus:ring-2 focus:ring-accent"
        />
        {amountSuggested && (
          <p className="mt-0.5 text-[0.8125rem] leading-snug text-label-3">{t('qe.suggestedAmount')}</p>
        )}
      </div>

      {type === 'transfer' ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <label className="mb-1.5 block text-[0.8125rem] font-medium text-label-2">{t('qe.fromAccount')}</label>
              <select
                value={accountId}
                onChange={(e) => {
                  setAccountId(e.target.value)
                  if (e.target.value === transferToId) setTransferToId('')
                }}
                className="w-full min-w-0 rounded-control border-0 bg-fill px-3 text-label focus:ring-2 focus:ring-accent"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label className="mb-1.5 block text-[0.8125rem] font-medium text-label-2">{t('qe.toAccount')}</label>
              <select
                value={transferToId}
                onChange={(e) => setTransferToId(e.target.value)}
                className="w-full min-w-0 rounded-control border-0 bg-fill px-3 text-label focus:ring-2 focus:ring-accent"
              >
                <option value="">{t('qe.pickAccount')}</option>
                {accounts
                  .filter((a) => a.id !== accountId)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div>
            <label className="flex min-h-11 items-center gap-3 text-[0.9375rem] text-label">
              <input
                type="checkbox"
                checked={transferCountsAsExpense}
                onChange={(e) => setTransferCountsAsExpense(e.target.checked)}
                className="size-5 min-h-0! shrink-0 accent-accent"
              />
              {t('qe.countsAsExpense')}
            </label>
            <p className="mt-0.5 text-[0.8125rem] leading-snug text-label-3">
              {transferCountsAsExpense
                ? t('qe.countsHelp')
                : t('qe.neutralHelp')}
            </p>
            {transferCountsAsExpense && (
              <div className="mt-2 min-w-0">
                <label className="mb-1.5 block text-[0.8125rem] font-medium text-label-2">{t('common.category')}</label>
                <select
                  value={effectiveCategoryId}
                  onChange={(e) => {
                    categoryTouchedRef.current = true
                    setCategoryId(e.target.value)
                  }}
                  className="w-full min-w-0 rounded-control border-0 bg-fill px-3 text-label focus:ring-2 focus:ring-accent"
                >
                  {categoriesForType.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {!partsOn && type === 'income' && refundOn && (
          <div className="min-w-0">
            <label className="mb-1.5 block text-[0.8125rem] font-medium text-label-2">{t('qe.refundOf')}</label>
            <select
              value={refundCategoryId}
              onChange={(e) => {
                setRefundCategoryId(e.target.value)
                setRefundOfId('')
              }}
              className="w-full min-w-0 rounded-control border-0 bg-fill px-3 text-label focus:ring-2 focus:ring-accent"
            >
              <option value="">{t('qe.refundPick')}</option>
              {categories
                .filter((c) => c.type === 'expense' && !c.is_lending)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
            {refundCategoryId && refundCandidates.length > 0 && (
              <>
                <label className="mt-2 mb-1.5 block text-[0.8125rem] font-medium text-label-2">{t('qe.refundPurchase')}</label>
                <select
                  value={refundOfId}
                  onChange={(e) => {
                    setRefundOfId(e.target.value)
                    const picked = refundCandidates.find((c) => c.id === e.target.value)
                    if (picked && !amount) setAmount(String(Number(picked.amount)))
                  }}
                  className="w-full min-w-0 rounded-control border-0 bg-fill px-3 text-label focus:ring-2 focus:ring-accent"
                >
                  <option value="">{t('qe.refundNoPurchase')}</option>
                  {refundCandidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {`${c.note || c.category_name || t('common.noNote')} · ${ptDate(c.occurred_on)} · ${eur(c.amount)}`}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
          )}
          {!partsOn && !(type === 'income' && refundOn) && (
          <div className="min-w-0">
            <label className="mb-1.5 block text-[0.8125rem] font-medium text-label-2">{t('common.category')}</label>
            <select
              value={effectiveCategoryId}
              onChange={(e) => {
                categoryTouchedRef.current = true
                setSuggested(false)
                setCategoryId(e.target.value)
              }}
              className="w-full min-w-0 rounded-control border-0 bg-fill px-3 text-label focus:ring-2 focus:ring-accent"
            >
              {categoriesForType.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {suggested && (
              <p className="mt-0.5 text-[0.8125rem] leading-snug text-label-3">{t('qe.suggested')}</p>
            )}
          </div>
          )}

          <div className="min-w-0">
            <label className="mb-1.5 block text-[0.8125rem] font-medium text-label-2">{t('common.account')}</label>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full min-w-0 rounded-control border-0 bg-fill px-3 text-label focus:ring-2 focus:ring-accent"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <label className="mb-1.5 block text-[0.8125rem] font-medium text-label-2">{t('common.date')}</label>
          <input
            type="date"
            value={occurredOn}
            onChange={(e) => setOccurredOn(e.target.value)}
            className="w-full min-w-0 appearance-none rounded-control border-0 bg-fill px-3 text-label focus:ring-2 focus:ring-accent"
          />
        </div>
        <OptionalTimeField
          id="qe-time"
          label={t('time.label')}
          value={occurredTime}
          onChange={setOccurredTime}
          inputClass="w-full min-w-0 appearance-none rounded-control border-0 bg-fill px-3 text-label focus:ring-2 focus:ring-accent"
        />
      </div>
      <div>
        <div className="min-w-0">
          <label className="mb-1.5 block text-[0.8125rem] font-medium text-label-2">{t('common.note')}</label>
          <input
            type="text"
            placeholder={t('qe.notePlaceholder')}
            required
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full min-w-0 rounded-control border-0 bg-fill px-3 text-label focus:ring-2 focus:ring-accent"
          />
        </div>
      </div>

      {type !== 'transfer' && partsOn && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[0.9375rem] font-semibold text-label">{t('parts.titleNew')}</p>
            <button type="button" onClick={togglePartsOn} className="min-h-11 px-1 text-[0.9375rem] font-medium text-accent">
              {t('parts.cancelSplit')}
            </button>
          </div>
          <p className="text-[0.8125rem] leading-snug text-label-2">{t('parts.howToNew')}</p>
          <PartsEditor
            totalCents={toCents(numericAmount) || 0}
            type={type}
            categories={categories}
            friends={friends}
            onCreateFriend={createFriendInline}
            parts={parts}
            onChange={(next) => {
              setError('')
              setParts(next)
            }}
          />
        </div>
      )}

      {type !== 'transfer' && !partsOn && (
      <div>
        <div className="flex flex-wrap gap-x-4">
          {type === 'income' && (
            <button
              type="button"
              onClick={() => setRefundOn((v) => !v)}
              aria-pressed={refundOn}
              className="flex min-h-11 items-center gap-1 text-[0.9375rem] font-medium text-accent"
            >
              <Undo2 size={16} strokeWidth={2.2} aria-hidden="true" /> {refundOn ? t('qe.refundOff') : t('qe.refundOn')}
            </button>
          )}
          {type === 'income' && (
            <button
              type="button"
              onClick={() => setFriendPayment('in')}
              className="flex min-h-11 items-center gap-1 text-[0.9375rem] font-medium text-accent"
            >
              <Users size={16} strokeWidth={2.2} aria-hidden="true" /> {t('qe.friendPaidMe')}
            </button>
          )}
          {type === 'expense' && (
            <button
              type="button"
              onClick={() => setFriendPayment('out')}
              className="flex min-h-11 items-center gap-1 text-[0.9375rem] font-medium text-accent"
            >
              <Users size={16} strokeWidth={2.2} aria-hidden="true" /> {t('qe.iPaidFriend')}
            </button>
          )}
          {type === 'expense' && canSplit && (
            <button
              type="button"
              onClick={togglePartsOn}
              className="flex min-h-11 items-center gap-1 text-[0.9375rem] font-medium text-accent"
            >
              <Split size={16} strokeWidth={2.2} aria-hidden="true" /> {t('parts.split')}
            </button>
          )}
        </div>
      </div>
      )}

      {error && <p role="alert" className="text-[0.9375rem] text-negative">{error}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="min-h-12 w-full rounded-control bg-accent-fill py-3 text-[1.0625rem] font-semibold text-white transition-opacity duration-150 active:opacity-70 disabled:opacity-50"
      >
        {submitting ? t('common.saving') : type === 'transfer' && !transferCountsAsExpense ? t('qe.transfer') : t('qe.register')}
      </button>
    </form>
    <Modal open={friendPayment !== null} onClose={() => setFriendPayment(null)}>
      {friendPayment && (
        <FriendPaymentSheet
          direction={friendPayment}
          onCancel={() => setFriendPayment(null)}
          onDone={() => {
            setFriendPayment(null)
            onTransferCreated?.()
          }}
        />
      )}
    </Modal>
    </>
  )
}
