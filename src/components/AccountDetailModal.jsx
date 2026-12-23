import { useId, useState } from 'react'
import { useToast } from '../context/toastContext'
import { useT } from '../i18n'
import { deleteSnapshot } from '../lib/db'
import { errorText } from '../lib/errorText'
import { eur, eurSigned, listDate } from '../lib/format'
import { useAccountStatement } from '../lib/useAccountStatement'
import BalanceAdjust from './BalanceAdjust'
import ConfirmDialog from './ConfirmDialog'
import { EmptyState, ErrorNotice, ListSkeleton, Pager } from './Feedback'
import Modal from './Modal'
import Money from './Money'
import MovementButton from './MovementButton'
import { useMovementDetail } from './MovementDetail'

// Linhas por página do extrato (paginado no cliente: o extrato precisa de todos
// os movimentos da conta para saber o saldo em cada um).
const PAGE_SIZE = 20

// Folha de uma conta, por cima do Património: saldo, "Acertar saldo" e o extrato como nos bancos:
// transações, transferências e acertos de saldo numa só lista, do mais recente para o mais antigo, cada
// um com o saldo da conta depois dele (cálculo em `accountStatement`, com a regra de `balanceAt()`).
// `account` = uma das contas de `netWorthView`; `version` muda quando os dados foram lidos outra vez.
export default function AccountDetailModal({ account, version, onChanged, onClose }) {
  const titleId = useId()
  return (
    <Modal open={Boolean(account)} onClose={onClose} labelledBy={titleId}>
      {account && (
        <AccountDetailBody key={account.id} account={account} version={version} titleId={titleId} onChanged={onChanged} />
      )}
    </Modal>
  )
}

function lineTitle({ kind, item }, account, t) {
  if (kind === 'snapshot') return t('stmt.snapshot')
  if (kind === 'transaction') return item.note || item.categories?.name || t('stmt.noNote')
  if (item.note) return item.note
  return item.from_account_id === account.id
    ? t('stmt.transferTo', { name: item.to_account?.name ?? t('stmt.account') })
    : t('stmt.transferFrom', { name: item.from_account?.name ?? t('stmt.account') })
}

function StatementRow({ line, account, onClick }) {
  const t = useT()
  const { kind, item, delta, balanceAfter } = line
  const isSnapshot = kind === 'snapshot'
  const meta = [
    listDate(line.date, item.occurred_time),
    isSnapshot ? t('stmt.snapshotDiff', { value: eurSigned(delta) }) : item.note && item.categories?.name,
    kind === 'transfer' && t('kind.transfer'),
    line.future && t('stmt.scheduled'),
  ]
  return (
    <li className={line.future ? 'opacity-60' : ''}>
      <MovementButton
        title={lineTitle(line, account, t)}
        meta={meta}
        amount={isSnapshot ? eur(balanceAfter) : eurSigned(delta)}
        amountNote={isSnapshot ? undefined : t('stmt.after', { value: eur(balanceAfter) })}
        tone={isSnapshot ? 'text-label' : delta >= 0 ? 'text-positive' : 'text-negative'}
        onClick={onClick}
      />
    </li>
  )
}

function AccountDetailBody({ account, version, titleId, onChanged }) {
  const t = useT()
  const toast = useToast()
  const { lines, error, retry } = useAccountStatement(account.id, version)
  const movement = useMovementDetail(onChanged)
  const [snapshot, setSnapshot] = useState(null) // acerto a apagar
  const [page, setPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil((lines?.length ?? 0) / PAGE_SIZE))
  const pageLines = lines?.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) ?? []

  async function removeSnapshot() {
    const { id } = snapshot
    setSnapshot(null)
    try {
      await deleteSnapshot(id)
      toast.success(t('stmt.snapshotDeleted'))
      onChanged()
    } catch (err) {
      toast.error(t('common.deleteFailed', { msg: errorText(err) }))
    }
  }

  return (
    <div className="space-y-5">
      <div className="pr-11">
        <h2 id={titleId} className="truncate text-sm font-semibold text-label-2">
          {account.name}
        </h2>
        <p className="amount display mt-0.5 text-3xl leading-tight font-bold tracking-tight text-label">
          <Money value={account.balance} />
        </p>
      </div>

      <BalanceAdjust account={account} balance={account.balance} onChanged={onChanged} />

      <section>
        <h3 className="text-xs font-semibold tracking-wide text-label-2 uppercase">{t('stmt.title')}</h3>
        {error ? (
          <div className="mt-2">
            <ErrorNotice message={error} onRetry={retry} />
          </div>
        ) : lines === null ? (
          <ListSkeleton />
        ) : lines.length === 0 ? (
          <div className="mt-2">
            <EmptyState title={t('stmt.empty.title')} description={t('stmt.empty.body')} />
          </div>
        ) : (
          <>
            <ul className="divide-y divide-separator">
              {pageLines.map((line) => (
                <StatementRow
                  key={`${line.kind}:${line.item.id}`}
                  line={line}
                  account={account}
                  onClick={() => (line.kind === 'snapshot' ? setSnapshot(line.item) : movement.open({ source: line.kind, id: line.item.id }))}
                />
              ))}
            </ul>
            <Pager page={page} totalPages={totalPages} onChange={setPage} />
          </>
        )}
      </section>

      {movement.detail}
      <ConfirmDialog
        open={snapshot !== null}
        title={t('stmt.deleteSnapshotQ')}
        message={snapshot ? t('stmt.deleteSnapshotMsg', { date: listDate(snapshot.snapshot_date) }) : ''}
        confirmLabel={t('common.delete')}
        onConfirm={removeSnapshot}
        onCancel={() => setSnapshot(null)}
      />
    </div>
  )
}
