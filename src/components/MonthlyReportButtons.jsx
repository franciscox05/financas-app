import { Copy, FileDown, ReceiptText } from 'lucide-react'
import { useState } from 'react'
import { useMoneyText, usePrivacy } from '../context/privacyContext'
import { useToast } from '../context/toastContext'
import { t } from '../i18n'
import { monthKey, monthText } from '../lib/dates'
import { errorText } from '../lib/errorText'
import { monthlyReportText } from '../lib/monthlyReport'
import { monthReceipt } from '../lib/receipt'
import ReceiptSheet from './receipt/ReceiptSheet'
import Group, { Row } from './ui/Group'

// Exportar o mês que está no ecrã (o do seletor em cima, dito no título): o talão, o PDF para guardar ou
// imprimir, ou o resumo em texto para colar numa conversa.
export default function MonthlyReportButtons({ report, disabled }) {
  const toast = useToast()
  const money = useMoneyText()
  const { hidden } = usePrivacy()
  const [generating, setGenerating] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const makeReceipt = () => monthReceipt(report, { money, showDays: !hidden })

  async function handleDownloadPdf() {
    setGenerating(true)
    try {
      // O jsPDF só se carrega aqui, no primeiro toque: são centenas de KB que quase nunca se usam.
      const { downloadMonthlyReportPdf } = await import('../lib/monthlyReportPdf')
      await downloadMonthlyReportPdf(report)
      toast.success(t('rep.pdfDone'))
    } catch (err) {
      toast.error(t('rep.pdfFailed', { msg: errorText(err) }))
    } finally {
      setGenerating(false)
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(monthlyReportText(report))
      toast.success(t('rep.copied'))
    } catch {
      toast.error(t('rep.copyFailed'))
    }
  }

  const iconClass = 'shrink-0 text-accent'
  return (
    <Group header={t('rep.title', { month: monthText(report.month) })} footer={t('rep.desc')} list inset="3.25rem">
      {makeReceipt() && (
        <Row
          as="button"
          disabled={disabled}
          onClick={() => setReceipt(makeReceipt())}
          leading={<ReceiptText size={20} className={iconClass} aria-hidden="true" />}
          title={t('tal.seeMonth')}
        />
      )}
      <Row
        as="button"
        disabled={disabled || generating}
        onClick={handleDownloadPdf}
        leading={<FileDown size={20} className={iconClass} aria-hidden="true" />}
        title={generating ? t('rep.generating') : t('rep.download')}
      />
      <Row
        as="button"
        disabled={disabled}
        onClick={handleCopy}
        leading={<Copy size={20} className={iconClass} aria-hidden="true" />}
        title={t('rep.copy')}
      />
      <ReceiptSheet receipt={receipt} fileName={`stingy-talao-${monthKey(report.month)}.png`} onClose={() => setReceipt(null)} />
    </Group>
  )
}
