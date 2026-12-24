import { History, Split, Undo2, Users } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useMoneyText } from '../context/privacyContext'
import { useToast } from '../context/toastContext'
import { t } from '../i18n'
import { suggestAmount, suggestCategoryId } from '../lib/categorySuggest'
import { createCategory, createTransaction, createTransfer, ensureLendingCategory, listCategories } from '../lib/db'
import { rememberAccount } from '../lib/defaultAccount'
import { clearEntryDraft, loadEntryDraft, saveEntryDraft } from '../lib/entryDraft'
import { EMPTY_ENTRY, entryProblems, hasContent, isRefundEntry } from '../lib/entryForm'
import { errorText } from '../lib/errorText'
import { parseExpenseAmount } from '../lib/expenseInput'
import { eur, ptDate } from '../lib/format'
import { createFriend, listFriendsWithBalance } from '../lib/friendsDb'
import { emptyPart, toCents } from '../lib/parts'
import { savePartsGroup } from '../lib/partsDb'
import { createSaveOnce } from '../lib/saveOnce'
import FriendPaymentSheet from './FriendPaymentSheet'
import Modal from './Modal'
import PartsEditor from './PartsEditor'
import WhenField from './WhenField'
import AmountInput from './ui/AmountInput'
import Field, { FieldError } from './ui/Field'
import Segmented from './ui/Segmented'
import { focusRing, inputClass, primaryButton } from './ui/styles'

const textLink = `flex min-h-11 items-center gap-1.5 rounded-control text-sm font-medium text-accent ${focusRing}`

// Lista de escolha: enquanto não se escolhe diz "Escolher...", mais apagado do que o que já está escolhido.
function PickField({ id, label, value, onChange, error, children }) {
  return (
    <Field id={id} label={label} error={error}>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`${inputClass} ${value ? '' : 'text-label-2!'}`}
      >
        {!value && <option value="">{t('qe.pickCategory')}</option>}
        {children}
      </select>
    </Field>
  )
}

const optionList = (items) =>
  items.map(({ id, name }) => (
    <option key={id} value={id}>
      {name}
    </option>
  ))

// O que já não existe (uma conta ou categoria apagada entretanto) volta a estar por escolher.
const known = (items, id) => (items.some((item) => item.id === id) ? id : '')

// O registo rápido. Nenhum campo vem preenchido: cada um tem de ser escolhido (lib/entryForm.js).
// `history`: registos passados, para lembrar a última vez e para escolher a compra de um reembolso.
// `repeat`: valores de um registo a repetir (botão "Repetir" do detalhe); `onRepeatUsed` avisa que já
// estão no formulário.
export default function QuickEntryForm({ accounts, categories, history = [], repeat, onRepeatUsed, onSaved }) {
  const toast = useToast()
  const money = useMoneyText()
  const [form, setForm] = useState(() => ({ ...EMPTY_ENTRY, ...loadEntryDraft() }))
  const [submitting, setSubmitting] = useState(false)
  const [saveOnce] = useState(createSaveOnce)
  const [checked, setChecked] = useState(false) // já tentou registar: cada campo diz o que lhe falta
  const [friends, setFriends] = useState([])
  // Registar um pagamento de/para um amigo sem sair do Registo: 'in' | 'out' | null.
  const [friendPayment, setFriendPayment] = useState(null)
  const formRef = useRef(null)
  const { type, amount, note, countsAsExpense, parts, partsOn, refundCategoryId } = form
  const isTransfer = type === 'transfer'
  const isRefund = isRefundEntry(form)
  const value = parseExpenseAmount(amount)

  function patch(changes) {
    setForm((prev) => ({ ...prev, ...changes }))
  }

  useEffect(() => {
    if (hasContent(form)) saveEntryDraft(form)
    else clearEntryDraft()
  }, [form])

  // Repetir copia o registo todo menos o dia, que se escolhe sempre.
  useEffect(() => {
    if (!repeat) return
    setChecked(false)
    setForm({ ...EMPTY_ENTRY, ...repeat, amount: Number(repeat.amount).toFixed(2) })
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

  const ofType = useMemo(() => {
    const own = categories.filter((c) => !c.is_lending)
    return { expense: own.filter((c) => c.type === 'expense'), income: own.filter((c) => c.type === 'income') }
  }, [categories])
  // Uma transferência que conta como gasto usa as categorias de gasto normais. Sem tipo escolhido vêm
  // todas, e a que se escolher diz também se é gasto ou ganho.
  const options = type ? ofType[isTransfer ? 'expense' : type] : [...ofType.expense, ...ofType.income]
  const categoryId = known(options, form.categoryId)
  // Quem só tem uma conta não tem nada para escolher.
  const accountId = accounts.length === 1 ? accounts[0].id : known(accounts, form.accountId)
  const transferToId = known(accounts, form.transferToId)

  // O valor e a categoria da última vez que se usou esta nota: só se mostram, quem decide é quem toca.
  const lastTime = useMemo(() => {
    if (!type || isTransfer) return null
    const lastAmount = amount === '' ? suggestAmount(note, type, history) : null
    const lastCategory = categoryId || partsOn || isRefund ? null : ofType[type].find((c) => c.id === suggestCategoryId(note, type, history))
    if (!lastAmount && !lastCategory) return null
    return {
      text: [lastAmount && money(lastAmount), lastCategory?.name].filter(Boolean).join(' · '),
      fill: { ...(lastAmount && { amount: lastAmount.toFixed(2) }), ...(lastCategory && { categoryId: lastCategory.id }) },
    }
  }, [amount, categoryId, history, isRefund, isTransfer, money, note, ofType, partsOn, type])

  // Compras recentes da categoria escolhida, para ligar o reembolso a uma em concreto (opcional).
  const refundCandidates = useMemo(
    () => history.filter((tx) => tx.type === 'expense' && tx.category_id === refundCategoryId).slice(0, 15),
    [history, refundCategoryId],
  )

  // Gasto, ganho e transferência têm campos diferentes: ao trocar só fica o que é comum.
  function changeType(next) {
    if (next === type) return
    const { accountId: account, occurredOn, otherDay, occurredTime, timeOn } = form
    patch({ ...EMPTY_ENTRY, type: next, amount, note, accountId: account, occurredOn, otherDay, occurredTime, timeOn })
  }

  function pickCategory(id) {
    patch({ categoryId: id, type: type || options.find((c) => c.id === id).type })
  }

  // Duas partes à partida, por preencher: a tua e a de outra categoria ou pessoa.
  function toggleParts() {
    patch(partsOn ? { partsOn: false, parts: [] } : { partsOn: true, parts: [emptyPart({ categoryId }), emptyPart()] })
  }

  const problems = entryProblems({ ...form, accountId, categoryId, transferToId })
  const errorFor = (field) => (checked ? problems[field] : undefined)
  const invalid = (field) => (errorFor(field) ? { 'aria-invalid': true, 'aria-describedby': `${field}-error` } : {})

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
    const base = { occurredOn: form.occurredOn, occurredTime: form.occurredTime }
    if (isTransfer) {
      await createTransfer({
        ...base,
        id,
        fromAccountId: accountId,
        toAccountId: transferToId,
        amount: value,
        note: note.trim(),
        categoryId: countsAsExpense ? categoryId : undefined,
        countsAsExpense,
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
    if (isTransfer) return t(countsAsExpense ? 'qe.ok.transferExpense' : 'qe.ok.transfer', { value: eur(value) })
    if (partsOn) return t('parts.created', { value: eur(value), n: parts.length })
    return t(type === 'income' ? 'qe.ok.income' : 'qe.ok.expense', { value: eur(value) })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return
    // O que falta fica dito em cada campo, e o primeiro recebe o foco.
    const [first] = Object.keys(problems)
    setChecked(Boolean(first))
    if (first) {
      formRef.current?.querySelector(`#${first}`)?.focus()
      return
    }
    setSubmitting(true)
    try {
      await saveOnce({ form, accountId, categoryId, transferToId }, save)
      rememberAccount(type, accountId)
      setForm(EMPTY_ENTRY)
      // Aviso pequeno em baixo: ao registar vários seguidos, o do centro tapava o formulário.
      toast.success(savedMessage(), { compact: true })
      onSaved?.()
    } catch (err) {
      toast.error(t('qe.err.save', { msg: errorText(err) }))
    } finally {
      setSubmitting(false)
    }
  }

  const categoryField = (
    <PickField id="qe-category" label={t('common.category')} value={categoryId} onChange={pickCategory} error={errorFor('qe-category')}>
      {type ? (
        optionList(options)
      ) : (
        <>
          <optgroup label={t('kind.expense')}>{optionList(ofType.expense)}</optgroup>
          <optgroup label={t('kind.income')}>{optionList(ofType.income)}</optgroup>
        </>
      )}
    </PickField>
  )

  return (
    <>
      <form ref={formRef} data-draft onSubmit={handleSubmit} noValidate className="space-y-3 rounded-group bg-surface p-4">
        {/* A cor deixou de pintar o botão inteiro: a opção escolhida é a pastilha
            elevada, e a cor (vermelho/verde/azul) fica só no texto dela. A
            Transferência só existe com mais de uma conta, como antes. */}
        <div>
          <Segmented
            id="qe-type"
            tabIndex={-1}
            aria-describedby={errorFor('qe-type') && 'qe-type-error'}
            label={t('qe.typeLabel')}
            value={type}
            onChange={changeType}
            options={[
              { value: 'expense', label: t('kind.expense'), tone: 'negative' },
              { value: 'income', label: t('kind.income'), tone: 'positive' },
              ...(accounts.length > 1 ? [{ value: 'transfer', label: t('kind.transfer'), tone: 'accent' }] : []),
            ]}
          />
          <FieldError id="qe-type" error={errorFor('qe-type')} />
        </div>

        <div>
          <AmountInput
            id="qe-amount"
            aria-label={t('common.amount')}
            placeholder={eur(0)}
            value={amount}
            onChange={(text) => patch({ amount: text })}
            className="w-full rounded-control border-0 bg-fill px-4 py-2.5 text-3xl! leading-tight font-bold tracking-tight text-label placeholder:text-label-3 focus:ring-2 focus:ring-accent"
            {...invalid('qe-amount')}
          />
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

        {lastTime && (
          <button type="button" onClick={() => patch(lastTime.fill)} className={`${textLink} -my-1.5 text-left leading-snug`}>
            <History size={16} strokeWidth={2.2} aria-hidden="true" className="shrink-0" /> {t('qe.sameAsLast', { what: lastTime.text })}
          </button>
        )}

        <div className={partsOn ? '' : 'grid grid-cols-2 gap-3'}>
          {!isTransfer && !partsOn && !isRefund && categoryField}
          {isRefund && (
            <PickField
              id="qe-refund"
              label={t('qe.refundOf')}
              value={refundCategoryId}
              onChange={(id) => patch({ refundCategoryId: id, refundOfId: '' })}
              error={errorFor('qe-refund')}
            >
              {optionList(ofType.expense)}
            </PickField>
          )}
          <PickField
            id="qe-account"
            label={t(isTransfer ? 'qe.fromAccount' : 'common.account')}
            value={accountId}
            onChange={(id) => patch({ accountId: id })}
            error={errorFor('qe-account')}
          >
            {optionList(accounts)}
          </PickField>
          {isTransfer && (
            <PickField
              id="qe-to"
              label={t('qe.toAccount')}
              value={transferToId}
              onChange={(id) => patch({ transferToId: id })}
              error={errorFor('qe-to')}
            >
              {optionList(accounts)}
            </PickField>
          )}
        </div>

        {isRefund && refundCategoryId && refundCandidates.length > 0 && (
          <Field id="qe-refund-of" label={t('qe.refundPurchase')}>
            <select
              id="qe-refund-of"
              value={form.refundOfId}
              onChange={(e) => patch({ refundOfId: e.target.value })}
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
          <div className="space-y-3">
            <div>
              <Segmented
                id="qe-counts"
                tabIndex={-1}
                aria-describedby={errorFor('qe-counts') ? 'qe-counts-error' : 'qe-counts-help'}
                label={t('qe.countsLabel')}
                value={countsAsExpense}
                onChange={(counts) => patch({ countsAsExpense: counts })}
                options={[
                  { value: false, label: t('qe.onlyMoves') },
                  { value: true, label: t('qe.countsShort') },
                ]}
              />
              <FieldError id="qe-counts" error={errorFor('qe-counts')} />
              {countsAsExpense !== null && (
                <p id="qe-counts-help" className="mt-1.5 text-xs leading-snug text-label-2">
                  {t(countsAsExpense ? 'qe.countsHelp' : 'qe.neutralHelp')}
                </p>
              )}
            </div>
            {countsAsExpense && categoryField}
          </div>
        )}

        <WhenField entry={form} onChange={patch} errorFor={errorFor} />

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
          {submitting ? t('common.saving') : t(isTransfer && !countsAsExpense ? 'qe.transfer' : 'qe.register')}
        </button>

        {type && !isTransfer && !partsOn && (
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
