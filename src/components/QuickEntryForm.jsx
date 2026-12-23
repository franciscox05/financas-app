import { Split, Undo2, Users } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useMoneyText } from '../context/privacyContext'
import { useToast } from '../context/toastContext'
import { t } from '../i18n'
import { suggestAmount, suggestCategoryId } from '../lib/categorySuggest'
import { today } from '../lib/dates'
import { createCategory, createTransaction, createTransfer, ensureLendingCategory, listCategories } from '../lib/db'
import { defaultAccountId, rememberAccount } from '../lib/defaultAccount'
import { clearEntryDraft, loadEntryDraft, saveEntryDraft } from '../lib/entryDraft'
import { errorText } from '../lib/errorText'
import { parseExpenseAmount } from '../lib/expenseInput'
import { eur, ptDate } from '../lib/format'
import { createFriend, listFriendsWithBalance } from '../lib/friendsDb'
import { emptyPart, toCents, validateParts } from '../lib/parts'
import { savePartsGroup } from '../lib/partsDb'
import { createSaveOnce } from '../lib/saveOnce'
import FriendPaymentSheet from './FriendPaymentSheet'
import Modal from './Modal'
import PartsEditor from './PartsEditor'
import WhenField from './WhenField'
import AmountInput from './ui/AmountInput'
import Field, { FieldError } from './ui/Field'
import Segmented from './ui/Segmented'
import { checkboxClass, focusRing, inputClass, primaryButton } from './ui/styles'

// Formulário vazio. Vazio quer dizer "o que a app propõe": a conta usada da última vez, a categoria
// e o valor sugeridos pela nota, hoje e agora. Só o que a pessoa escolheu é que fica aqui escrito.
const EMPTY = {
  type: 'expense',
  amount: '',
  typedAmount: false, // já mexeu no valor: deixa de se sugerir outro
  note: '',
  accountId: '',
  categoryId: '',
  occurredOn: '',
  occurredTime: '',
  // Transferência entre contas tuas: por omissão não conta como gasto nem ganho; "conta como gasto
  // do mês" (ex.: investimentos) dá-lhe uma categoria. É sempre UM registo, que mexe nas duas contas.
  transferToId: '',
  countsAsExpense: false,
  // Ganho que é o reembolso de uma compra (a loja devolveu o dinheiro): desce o gasto dessa
  // categoria em vez de contar como ganho (lib/refunds.js).
  refundOn: false,
  refundCategoryId: '',
  refundOfId: '',
  // "Dividir em partes": o valor de cima é o total que saiu da conta e cada parte tem valor,
  // categoria (ou pessoa) e descrição (lib/parts.js).
  partsOn: false,
  parts: [],
}

const hasContent = (form) => (form.typedAmount && form.amount !== '') || form.note.trim() !== ''

const textLink = `flex min-h-11 items-center gap-1.5 rounded-control text-sm font-medium text-accent ${focusRing}`

// `history`: registos passados, para as sugestões e para escolher a compra de um reembolso.
// `repeat`: valores de um registo a repetir (botão "Repetir" do detalhe); `onRepeatUsed` avisa que já
// estão no formulário.
export default function QuickEntryForm({ accounts, categories, history = [], repeat, onRepeatUsed, onSaved }) {
  const toast = useToast()
  const money = useMoneyText()
  const [form, setForm] = useState(() => ({ ...EMPTY, ...loadEntryDraft() }))
  const [submitting, setSubmitting] = useState(false)
  const [saveOnce] = useState(createSaveOnce)
  const [error, setError] = useState(null) // { field, message }
  const [friends, setFriends] = useState([])
  // Registar um pagamento de/para um amigo sem sair do Registo: 'in' | 'out' | null.
  const [friendPayment, setFriendPayment] = useState(null)
  const formRef = useRef(null)
  const { type, note, parts, partsOn, refundCategoryId } = form
  const isTransfer = type === 'transfer'
  const isRefund = type === 'income' && form.refundOn && !partsOn

  function patch(changes) {
    setError(null)
    setForm((prev) => ({ ...prev, ...changes }))
  }

  useEffect(() => {
    if (hasContent(form)) saveEntryDraft(form)
    else clearEntryDraft()
  }, [form])

  useEffect(() => {
    if (!repeat) return
    setError(null)
    setForm({ ...EMPTY, ...repeat, amount: Number(repeat.amount).toFixed(2), typedAmount: true })
    onRepeatUsed?.()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [repeat, onRepeatUsed])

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

  // Uma transferência que conta como gasto usa as categorias de gasto normais.
  const options = useMemo(
    () => categories.filter((c) => !c.is_lending && c.type === (isTransfer ? 'expense' : type)),
    [categories, isTransfer, type],
  )
  const expenseOptions = useMemo(() => categories.filter((c) => c.type === 'expense' && !c.is_lending), [categories])
  const isOption = (id) => options.some((c) => c.id === id)

  // Sugestões a partir do histórico. São calculadas a cada render e não guardadas: ao mudar a nota,
  // o que deixa de bater certo desaparece sozinho.
  const suggestedCategory = useMemo(
    () => (isTransfer ? null : suggestCategoryId(note, type, history)),
    [history, isTransfer, note, type],
  )
  const suggestedAmount = useMemo(
    () => (isTransfer || form.typedAmount ? null : suggestAmount(note, type, history)),
    [form.typedAmount, history, isTransfer, note, type],
  )
  const picked = isOption(form.categoryId)
  const categoryId = picked ? form.categoryId : isOption(suggestedCategory) ? suggestedCategory : ''
  const amount = suggestedAmount ? suggestedAmount.toFixed(2) : form.amount
  const value = parseExpenseAmount(amount)

  const accountId = accounts.some((a) => a.id === form.accountId) ? form.accountId : defaultAccountId(accounts, type)
  const lastTarget = defaultAccountId(accounts, 'transferTo')
  const transferToId = form.transferToId || (lastTarget !== accounts[0]?.id && lastTarget !== accountId ? lastTarget : '')

  // Compras recentes da categoria escolhida, para ligar o reembolso a uma em concreto (opcional).
  const refundCandidates = useMemo(
    () => history.filter((tx) => tx.type === 'expense' && tx.category_id === refundCategoryId).slice(0, 15),
    [history, refundCategoryId],
  )

  // Gasto, ganho e transferência têm campos diferentes: ao trocar só fica o que é comum.
  function changeType(next) {
    const { amount: typed, typedAmount, note: written, occurredOn, occurredTime } = form
    patch({ ...EMPTY, type: next, amount: typed, typedAmount, note: written, occurredOn, occurredTime })
  }

  function toggleParts() {
    if (partsOn) {
      patch({ partsOn: false, parts: [] })
      return
    }
    // Duas partes à partida: a tua (com o valor todo, para baixares) e uma em
    // branco para escolheres a pessoa ou outra categoria.
    patch({ partsOn: true, parts: [emptyPart({ amount: value ? value.toFixed(2) : '', categoryId }), emptyPart()] })
  }

  // Erro junto ao campo, e o campo recebe o foco (o leitor de ecrã lê a mensagem).
  function fail(field, message) {
    setError({ field, message })
    formRef.current?.querySelector(`#${field}`)?.focus()
  }

  const errorFor = (field) => (error?.field === field ? error.message : null)
  const invalid = (field) => (error?.field === field ? { 'aria-invalid': true, 'aria-describedby': `${field}-error` } : {})

  function problem() {
    if (!value) return ['qe-amount', t('qe.err.amount')]
    if (!note.trim()) return ['qe-note', t('qe.err.note')]
    if (!accountId) return ['qe-account', t('qe.err.account')]
    if (isTransfer) {
      if (!transferToId) return ['qe-to', t('qe.err.toAccount')]
      if (transferToId === accountId) return ['qe-to', t('qe.err.sameAccount')]
      if (form.countsAsExpense && !categoryId) return ['qe-category', t('qe.err.expenseCategory')]
      return null
    }
    if (partsOn) {
      const key = validateParts(toCents(value), parts, { type, requireNote: true })
      return key ? ['qe-parts', t(key, { total: eur(value) })] : null
    }
    if (isRefund) return refundCategoryId ? null : ['qe-refund', t('qe.err.refundCategory')]
    return categoryId ? null : ['qe-category', t('qe.err.category')]
  }

  // O ganho do reembolso fica numa categoria de ganhos "Reembolsos" (criada à primeira vez).
  async function refundIncomeCategory() {
    const name = t('cat.refunds')
    const find = (list) => list.find((c) => c.type === 'income' && !c.is_lending && c.name === name)
    const existing = find(categories)
    if (existing) return existing.id
    try {
      return (await createCategory({ name, type: 'income' })).id
    } catch (err) {
      // Já existia (a lista deste ecrã estava desatualizada): usa-a.
      const other = find(await listCategories())
      if (!other) throw err
      return other.id
    }
  }

  // `id`: ver lib/saveOnce.js.
  async function save(id) {
    const base = { occurredOn: form.occurredOn || today(), occurredTime: form.occurredTime }
    if (isTransfer) {
      await createTransfer({
        ...base,
        id,
        fromAccountId: accountId,
        toAccountId: transferToId,
        amount: value,
        note: note.trim(),
        categoryId: form.countsAsExpense ? categoryId : undefined,
        countsAsExpense: form.countsAsExpense,
      })
      return
    }
    if (partsOn) {
      const lendingCategoryId = parts.some((p) => p.friendId) ? (await ensureLendingCategory('expense')).id : undefined
      await savePartsGroup({
        base: { ...base, type, accountId },
        groupId: id,
        // A nota do registo passa a ser o nome do registo dividido; cada parte
        // tem a sua descrição (sem ela mostra-se a categoria).
        groupTitle: note,
        parts,
        existing: [],
        totalCents: toCents(value),
        lendingCategoryId,
        friends,
      })
      return
    }
    await createTransaction({
      ...base,
      id,
      amount: value,
      type,
      accountId,
      categoryId: isRefund ? await refundIncomeCategory() : categoryId,
      refundCategoryId: isRefund ? refundCategoryId : undefined,
      refundOfTransactionId: isRefund && form.refundOfId ? form.refundOfId : undefined,
      note: note.trim(),
    })
  }

  function savedMessage() {
    if (isTransfer) return t(form.countsAsExpense ? 'qe.ok.transferExpense' : 'qe.ok.transfer', { value: eur(value) })
    if (partsOn) return t('parts.created', { value: eur(value), n: parts.length })
    return t(type === 'income' ? 'qe.ok.income' : 'qe.ok.expense', { value: eur(value) })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return
    const found = problem()
    if (found) {
      fail(...found)
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await saveOnce({ form, value, accountId, categoryId, transferToId }, save)
      rememberAccount(type, accountId)
      if (isTransfer) rememberAccount('transferTo', transferToId)
      // Fica o tipo escolhido; o resto volta ao início, pronto para o registo seguinte.
      setForm({ ...EMPTY, type })
      // Aviso pequeno em baixo: ao registar vários seguidos, o do centro tapava o formulário.
      toast.success(savedMessage(), { compact: true })
      onSaved?.()
    } catch (err) {
      toast.error(t('qe.err.save', { msg: errorText(err) }))
    } finally {
      setSubmitting(false)
    }
  }

  const accountOptions = accounts.map((a) => (
    <option key={a.id} value={a.id}>
      {a.name}
    </option>
  ))

  const categoryField = (
    <Field id="qe-category" label={t('common.category')} hint={!picked && categoryId ? t('qe.suggested') : null} error={errorFor('qe-category')}>
      <select
        id="qe-category"
        value={categoryId}
        onChange={(e) => patch({ categoryId: e.target.value })}
        className={inputClass}
        {...invalid('qe-category')}
      >
        {!categoryId && <option value="">{t('qe.pickCategory')}</option>}
        {options.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </Field>
  )

  return (
    <>
      <form ref={formRef} data-draft onSubmit={handleSubmit} noValidate className="space-y-3 rounded-group bg-surface p-4">
        {/* A cor deixou de pintar o botão inteiro: a opção escolhida é a pastilha
            elevada, e a cor (vermelho/verde/azul) fica só no texto dela. A
            Transferência só existe com mais de uma conta, como antes. */}
        <Segmented
          label={t('qe.typeLabel')}
          value={type}
          onChange={changeType}
          options={[
            { value: 'expense', label: t('kind.expense'), tone: 'negative' },
            { value: 'income', label: t('kind.income'), tone: 'positive' },
            ...(accounts.length > 1 ? [{ value: 'transfer', label: t('kind.transfer'), tone: 'accent' }] : []),
          ]}
        />

        <div>
          <AmountInput
            id="qe-amount"
            aria-label={t('common.amount')}
            placeholder={eur(0)}
            value={amount}
            onChange={(text) => patch({ amount: text, typedAmount: true })}
            className="w-full rounded-control border-0 bg-fill px-4 py-2.5 text-3xl! leading-tight font-bold tracking-tight text-label placeholder:text-label-3 focus:ring-2 focus:ring-accent"
            {...invalid('qe-amount')}
          />
          {suggestedAmount && <p className="mt-0.5 text-xs leading-snug text-label-2">{t('qe.suggestedAmount')}</p>}
          <FieldError id="qe-amount" error={errorFor('qe-amount')} />
        </div>

        <Field id="qe-note" label={t('common.note')} error={errorFor('qe-note')}>
          <input
            id="qe-note"
            type="text"
            autoComplete="off"
            enterKeyHint="done"
            placeholder={t('qe.notePlaceholder')}
            value={note}
            onChange={(e) => patch({ note: e.target.value })}
            className={inputClass}
            {...invalid('qe-note')}
          />
        </Field>

        <div className={partsOn ? '' : 'grid grid-cols-2 gap-3'}>
          {!isTransfer && !partsOn && !isRefund && categoryField}
          {isRefund && (
            <Field id="qe-refund" label={t('qe.refundOf')} error={errorFor('qe-refund')}>
              <select
                id="qe-refund"
                value={refundCategoryId}
                onChange={(e) => patch({ refundCategoryId: e.target.value, refundOfId: '' })}
                className={inputClass}
                {...invalid('qe-refund')}
              >
                <option value="">{t('qe.pickCategory')}</option>
                {expenseOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field id="qe-account" label={t(isTransfer ? 'qe.fromAccount' : 'common.account')} error={errorFor('qe-account')}>
            <select
              id="qe-account"
              value={accountId}
              onChange={(e) => patch({ accountId: e.target.value })}
              className={inputClass}
              {...invalid('qe-account')}
            >
              {accountOptions}
            </select>
          </Field>
          {isTransfer && (
            <Field id="qe-to" label={t('qe.toAccount')} error={errorFor('qe-to')}>
              <select
                id="qe-to"
                value={transferToId}
                onChange={(e) => patch({ transferToId: e.target.value })}
                className={inputClass}
                {...invalid('qe-to')}
              >
                {!transferToId && <option value="">{t('qe.pickCategory')}</option>}
                {accountOptions}
              </select>
            </Field>
          )}
        </div>

        {isRefund && refundCategoryId && refundCandidates.length > 0 && (
          <Field id="qe-refund-of" label={t('qe.refundPurchase')}>
            <select
              id="qe-refund-of"
              value={form.refundOfId}
              onChange={(e) => {
                const purchase = refundCandidates.find((c) => c.id === e.target.value)
                patch({
                  refundOfId: e.target.value,
                  ...(purchase && !amount ? { amount: Number(purchase.amount).toFixed(2), typedAmount: true } : {}),
                })
              }}
              className={inputClass}
            >
              <option value="">{t('qe.refundNoPurchase')}</option>
              {refundCandidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {`${c.note || t('common.noNote')} · ${ptDate(c.occurred_on)} · ${money(c.amount)}`}
                </option>
              ))}
            </select>
          </Field>
        )}

        {isTransfer && (
          <div className="space-y-2">
            <label className="flex min-h-11 items-center gap-3 text-sm text-label">
              <input
                type="checkbox"
                checked={form.countsAsExpense}
                onChange={(e) => patch({ countsAsExpense: e.target.checked })}
                aria-describedby="qe-counts-help"
                className={checkboxClass}
              />
              {t('qe.countsAsExpense')}
            </label>
            <p id="qe-counts-help" className="text-xs leading-snug text-label-2">
              {t(form.countsAsExpense ? 'qe.countsHelp' : 'qe.neutralHelp')}
            </p>
            {form.countsAsExpense && categoryField}
          </div>
        )}

        <WhenField
          // Volta a fechar depois de registar.
          key={form.occurredOn || form.occurredTime ? 'set' : 'now'}
          date={form.occurredOn}
          time={form.occurredTime}
          onDate={(occurredOn) => patch({ occurredOn })}
          onTime={(occurredTime) => patch({ occurredTime })}
        />

        {partsOn && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-label">{t('parts.titleNew')}</p>
              <button type="button" onClick={toggleParts} className={`${textLink} px-1`}>
                {t('parts.cancelSplit')}
              </button>
            </div>
            <p className="text-xs leading-snug text-label-2">{t('parts.howToNew')}</p>
            <PartsEditor
              totalCents={value ? toCents(value) : 0}
              type={type}
              categories={categories}
              friends={friends}
              onCreateFriend={createFriendInline}
              parts={parts}
              onChange={(next) => patch({ parts: next })}
            />
            <FieldError id="qe-parts" error={errorFor('qe-parts')} />
          </div>
        )}

        <button type="submit" disabled={submitting} className={`${primaryButton} min-h-12 w-full text-base!`}>
          {submitting ? t('common.saving') : t(isTransfer && !form.countsAsExpense ? 'qe.transfer' : 'qe.register')}
        </button>

        {!isTransfer && !partsOn && (
          <div className="-mb-2 flex flex-wrap justify-center gap-x-5">
            {type === 'income' && (
              <button type="button" onClick={() => patch({ refundOn: !form.refundOn })} aria-pressed={form.refundOn} className={textLink}>
                <Undo2 size={16} strokeWidth={2.2} aria-hidden="true" /> {t(form.refundOn ? 'qe.refundOff' : 'qe.refundOn')}
              </button>
            )}
            {type === 'expense' && (
              <button type="button" onClick={toggleParts} className={textLink}>
                <Split size={16} strokeWidth={2.2} aria-hidden="true" /> {t('parts.split')}
              </button>
            )}
            <button type="button" onClick={() => setFriendPayment(type === 'income' ? 'in' : 'out')} className={textLink}>
              <Users size={16} strokeWidth={2.2} aria-hidden="true" /> {t(type === 'income' ? 'qe.friendPaidMe' : 'qe.iPaidFriend')}
            </button>
          </div>
        )}
      </form>

      <Modal
        open={friendPayment !== null}
        onClose={() => setFriendPayment(null)}
        label={t(friendPayment === 'in' ? 'qe.friendPaidMe' : 'qe.iPaidFriend')}
      >
        {friendPayment && (
          <FriendPaymentSheet
            direction={friendPayment}
            onClose={() => setFriendPayment(null)}
            onDone={() => {
              setFriendPayment(null)
              onSaved?.()
            }}
          />
        )}
      </Modal>
    </>
  )
}
