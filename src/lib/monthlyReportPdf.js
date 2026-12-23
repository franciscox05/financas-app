// Relatório de um mês em PDF, feito no aparelho com os dados que já estão no ecrã (ver monthlyReport.js):
// nunca pode discordar do Balanço. Desenha-se à mão com o jsPDF; as tabelas são do jspdf-autotable.
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { languageInfo, t } from '../i18n/index.js'
import { monthKey, monthLabel } from './dates.js'
import { eur, eurSigned, shortDate } from './format.js'
import { averageDailyExpense, expenseByAccount, netSavings, peakExpenseDay, savingsRate, topExpenses } from './monthlyReport.js'
import { pdfText } from './pdfText.js'

// A4, em milímetros.
const PAGE = { width: 210, height: 297 }
const MARGIN = 16
const CONTENT_WIDTH = PAGE.width - MARGIN * 2
const SECTION_GAP = 11
const FOOTER_ZONE = 20 // reservado em baixo em todas as páginas
const CONTINUATION_TOP = 27 // onde o conteúdo recomeça numa página nova

// As cores do tema claro da app (index.css) e o azul do ícone.
const BRAND = '#001260'
const INK = '#1c1c1e'
const MUTED = '#66666c'
const LINE = '#dcdce2'
const HEAD = '#f2f2f7'
const POSITIVE = '#1a7f37'
const NEGATIVE = '#d1242f'

const right = (content) => ({ content, styles: { halign: 'right' } })
const money = (value) => pdfText(eur(value))
const noteOf = (tx) => pdfText(tx.note) || t('rc.noNote')
const categoryOf = (tx) => pdfText(tx.categories?.name) || t('common.noCategory')

function write(doc, text, x, y, { size, color = INK, bold = false, ...options }) {
  doc.setFont('helvetica', bold ? 'bold' : 'normal')
  doc.setFontSize(size)
  doc.setTextColor(color)
  doc.text(pdfText(text), x, y, options)
}

function drawHeader(doc, month, logo) {
  const today = new Date().toLocaleDateString(languageInfo().locale, { day: 'numeric', month: 'long', year: 'numeric' })
  doc.setFillColor(BRAND)
  doc.rect(0, 0, PAGE.width, 30, 'F')
  if (logo) doc.addImage(logo, 'PNG', MARGIN - 2, 6.5, 17, 17) // o ícone tem margem própria
  const x = MARGIN + (logo ? 18 : 0)
  write(doc, 'Stingy', x, 14.5, { size: 17, color: '#ffffff', bold: true })
  write(doc, t('pdf.monthly'), x, 20.5, { size: 9, color: '#c9cfe6' })
  write(doc, month, PAGE.width - MARGIN, 14.5, { size: 13, color: '#ffffff', bold: true, align: 'right' })
  write(doc, t('pdf.issued', { date: today }), PAGE.width - MARGIN, 20.5, { size: 9, color: '#c9cfe6', align: 'right' })
  return 30 + SECTION_GAP
}

function drawContinuationHeader(doc, month) {
  write(doc, 'Stingy', MARGIN, 15, { size: 9, bold: true })
  write(doc, `${t('pdf.monthly')} · ${month}`, PAGE.width - MARGIN, 15, { size: 9, color: MUTED, align: 'right' })
  doc.setDrawColor(LINE)
  doc.setLineWidth(0.3)
  doc.line(MARGIN, 19.5, PAGE.width - MARGIN, 19.5)
  return CONTINUATION_TOP
}

// Muda de página antes de um bloco que já não caiba, para nada ficar cortado a meio.
function ensureSpace(doc, y, height, month) {
  if (y + height <= PAGE.height - FOOTER_ZONE) return y
  doc.addPage()
  return drawContinuationHeader(doc, month)
}

// Números lado a lado, separados por linhas finas: { label, value, color, caption }.
function drawFigures(doc, y, figures) {
  const width = CONTENT_WIDTH / figures.length
  figures.forEach((f, i) => {
    const x = MARGIN + i * width + (i > 0 ? 5 : 0)
    const maxWidth = width - 8
    write(doc, f.label, x, y + 3, { size: 9, color: MUTED, maxWidth })
    write(doc, f.value, x, y + 10.5, { size: 15, color: f.color, bold: true, maxWidth })
    if (f.caption) write(doc, f.caption, x, y + 16, { size: 8.5, color: MUTED, maxWidth })
    if (i > 0) {
      doc.setDrawColor(LINE)
      doc.setLineWidth(0.3)
      doc.line(MARGIN + i * width, y - 0.5, MARGIN + i * width, y + 17)
    }
  })
  return y + 17 + SECTION_GAP
}

// Tabela com título. As curtas passam inteiras para a página seguinte se não couberem; `long` pode
// partir-se, com o cabeçalho repetido.
function drawTable(doc, startY, month, { title, head, body, columnStyles, long = false }) {
  if (body.length === 0) return startY
  const y = ensureSpace(doc, startY, 28, month)
  write(doc, title, MARGIN, y, { size: 12, bold: true })
  const firstPage = doc.getNumberOfPages()
  autoTable(doc, {
    theme: 'plain',
    startY: y + 4,
    margin: { top: CONTINUATION_TOP, left: MARGIN, right: MARGIN, bottom: FOOTER_ZONE },
    pageBreak: long ? 'auto' : 'avoid',
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
    styles: { fontSize: 9, cellPadding: { vertical: 2.4, horizontal: 2.5 }, textColor: INK, lineColor: LINE, lineWidth: { bottom: 0.15 } },
    headStyles: { fillColor: HEAD, textColor: MUTED, fontStyle: 'bold', fontSize: 8.5 },
    head: [head],
    body,
    columnStyles,
    // A página do documento: a que o autoTable passa conta só as desta tabela.
    didDrawPage: () => doc.getCurrentPageInfo().pageNumber > firstPage && drawContinuationHeader(doc, month),
  })
  return doc.lastAutoTable.finalY + SECTION_GAP
}

function breakdown(title, nameHeader, rows, total) {
  return {
    title,
    head: [nameHeader, right(t('r.value')), right(t('r.pctTotal'))],
    body: rows.map((r) => [pdfText(r.name), money(r.amount), total > 0 ? `${Math.round((r.amount / total) * 100)}%` : '-']),
    columnStyles: { 1: { cellWidth: 34, halign: 'right', fontStyle: 'bold' }, 2: { cellWidth: 28, halign: 'right', textColor: MUTED } },
  }
}

function drawFooters(doc) {
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    const y = PAGE.height - 11
    write(doc, t('pdf.madeBy'), MARGIN, y, { size: 8, color: MUTED })
    write(doc, t('pdf.page', { i, n: pages }), PAGE.width - MARGIN, y, { size: 8, color: MUTED, align: 'right' })
  }
}

// `logo`: bytes do ícone em PNG (opcional). `data` vem do Balanço: `spending` são os gastos e ganhos que
// contam para os totais, `statement` os movimentos todos do mês, com os empréstimos.
export function buildMonthlyReportPdf(data, logo) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const { income, expense } = data
  const month = monthLabel(data.month)
  const net = netSavings(income, expense)
  const rate = savingsRate(income, expense)
  const peak = peakExpenseDay(data.spending)

  let y = drawHeader(doc, month, logo)
  y = drawFigures(doc, y, [
    { label: t('list.incomes'), value: eur(income), color: POSITIVE },
    { label: t('list.expenses'), value: eur(expense), color: NEGATIVE },
    {
      label: net >= 0 ? t('r.saved') : t('r.overspent'),
      value: eur(Math.abs(net)),
      caption: rate !== null && net >= 0 ? t('pdf.ofIncome', { rate }) : '',
    },
  ])
  y = drawFigures(doc, y, [
    { label: t('pdf.avgDay'), value: eur(averageDailyExpense(expense, monthKey(data.month))) },
    { label: t('pdf.peak'), value: peak ? eur(peak.amount) : '-', caption: peak ? shortDate(peak.date) : '' },
  ])

  const tables = [
    breakdown(t('r.expenseByCat'), t('r.category'), data.expenseByCategory, expense),
    breakdown(t('r.incomeByCat'), t('r.category'), data.incomeByCategory, income),
    breakdown(t('r.expenseByAccount'), t('r.account'), expenseByAccount(data.spending), expense),
    {
      title: t('r.topExpenses'),
      head: [t('r.date'), t('common.note'), t('r.category'), right(t('r.value'))],
      body: topExpenses(data.spending).map((tx) => [shortDate(tx.occurred_on), noteOf(tx), categoryOf(tx), money(tx.amount)]),
      columnStyles: { 0: { cellWidth: 20 }, 2: { cellWidth: 48 }, 3: { cellWidth: 32, halign: 'right', fontStyle: 'bold' } },
    },
    {
      title: t('r.statement'),
      long: true,
      head: [t('r.date'), t('common.note'), t('r.category'), t('r.account'), right(t('r.value'))],
      body: [...data.statement]
        .sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))
        .map((tx) => [
          shortDate(tx.occurred_on),
          noteOf(tx),
          categoryOf(tx),
          pdfText(tx.accounts?.name) || '-',
          { content: pdfText(eurSigned(tx.type === 'income' ? tx.amount : -tx.amount)), styles: { textColor: tx.type === 'income' ? POSITIVE : INK } },
        ]),
      columnStyles: { 0: { cellWidth: 20 }, 2: { cellWidth: 38 }, 3: { cellWidth: 32 }, 4: { cellWidth: 30, halign: 'right', fontStyle: 'bold' } },
    },
  ]
  for (const table of tables) y = drawTable(doc, y, month, table)
  drawFooters(doc)
  return doc
}

export async function downloadMonthlyReportPdf(data) {
  // Sem o ícone (ex.: sem rede e por guardar) o relatório sai só com o nome.
  const logo = await fetch('/pwa-192x192.png')
    .then((res) => (res.ok ? res.arrayBuffer() : null))
    .then((bytes) => bytes && new Uint8Array(bytes))
    .catch(() => null)
  buildMonthlyReportPdf(data, logo).save(`stingy-relatorio-${monthKey(data.month)}.pdf`)
}
