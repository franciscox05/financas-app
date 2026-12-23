import test from 'node:test'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { buildCsvRows, decodeCsv, detectColumns, parseAmountText, parseCsvText } from './csvImportParser.js'

test('S2-6: milhares sem cêntimos, espaços e sinal no fim', () => {
  const casos = [
    ['1.500', 1500],
    ['1,500', 1500],
    ['1.234.567', 1234567],
    ['-1.500', -1500],
    ['1 234,56', 1234.56],
    ['1 234,56 €', 1234.56],
    ['123,45-', -123.45],
    ['0.500', 0.5],
    ['12,5', 12.5],
    ['12.50', 12.5],
    ['1234,56', 1234.56],
    ['1.234,56', 1234.56],
    ['1,234.56', 1234.56],
    ['(40,00)', -40],
    ['1.234,56 EUR', 1234.56],
    ['EUR 12.50', 12.5],
    ['\u221212,34', -12.34],
    ['REF123', null],
    ['abc', null],
  ]
  for (const [texto, esperado] of casos) assert.equal(parseAmountText(texto), esperado, texto)
})

const cols = { date: 'Data', amount: 'Valor', debit: null, credit: null, description: 'Descricao' }

test('data que não existe no calendário fica inválida em vez de ir para a gravação', () => {
  // 31/02 passava como "2026-02-31" e fazia o Postgres rejeitar o lote inteiro.
  const [row] = buildCsvRows([{ Data: '31/02/2026', Valor: '-10,00', Descricao: 'x' }], cols)
  assert.equal(row.invalid, true)
  assert.equal(row.occurredOn, null)
})

test('29 de fevereiro conta em ano bissexto e não conta fora dele', () => {
  const [bissexto] = buildCsvRows([{ Data: '29/02/2024', Valor: '-10,00', Descricao: 'x' }], cols)
  assert.equal(bissexto.occurredOn, '2024-02-29')
  const [comum] = buildCsvRows([{ Data: '29/02/2026', Valor: '-10,00', Descricao: 'x' }], cols)
  assert.equal(comum.invalid, true)
})

test('formatos de valor PT e EN, parênteses e milhares', () => {
  const rows = buildCsvRows(
    [
      { Data: '2026-01-05', Valor: '1.234,56', Descricao: 'pt' },
      { Data: '2026-01-05', Valor: '1,234.56', Descricao: 'en' },
      { Data: '2026-01-05', Valor: '(40,00)', Descricao: 'parenteses' },
      { Data: '2026-01-05', Valor: '-4.490,00', Descricao: 'negativo pt' },
    ],
    cols,
  )
  assert.deepEqual(
    rows.map((r) => [r.type, r.amount]),
    [
      ['income', 1234.56],
      ['income', 1234.56],
      ['expense', 40],
      ['expense', 4490],
    ],
  )
})

test('linha sem valor ou com valor zero fica inválida', () => {
  const rows = buildCsvRows(
    [
      { Data: '2026-01-05', Valor: '', Descricao: 'vazio' },
      { Data: '2026-01-05', Valor: '0,00', Descricao: 'zero' },
    ],
    cols,
  )
  assert.deepEqual(rows.map((r) => r.invalid), [true, true])
})

test('colunas Débito/Crédito separadas em vez de uma coluna com sinal', () => {
  const headers = ['Data Mov', 'Descritivo', 'Débito', 'Crédito']
  const { columns, confident } = detectColumns(headers, [{ 'Data Mov': '05-01-2026' }])
  assert.equal(confident, true)
  assert.equal(columns.debit, 'Débito')
  assert.equal(columns.credit, 'Crédito')
  const rows = buildCsvRows(
    [
      { 'Data Mov': '05-01-2026', Descritivo: 'saiu', 'Débito': '30,00', 'Crédito': '' },
      { 'Data Mov': '06-01-2026', Descritivo: 'entrou', 'Débito': '', 'Crédito': '12,50' },
    ],
    columns,
  )
  assert.deepEqual(
    rows.map((r) => [r.occurredOn, r.type, r.amount]),
    [
      ['2026-01-05', 'expense', 30],
      ['2026-01-06', 'income', 12.5],
    ],
  )
})

// O que o ecrã faz com um ficheiro: lê, reconhece as colunas e mostra cada movimento.
function readFile(text) {
  const { headers, data } = parseCsvText(text)
  const { columns, confident } = detectColumns(headers, data.slice(0, 20))
  assert.equal(confident, true, `colunas por reconhecer: ${headers.join(' | ')}`)
  return buildCsvRows(data, columns).map((r) => (r.invalid ? `? ${r.note}` : `${r.occurredOn} ${r.type} ${r.amount} ${r.note}`))
}

test('decodeCsv: UTF-8, Windows-1252 e UTF-16', () => {
  const text = 'Descrição;Débito'
  assert.equal(decodeCsv(new TextEncoder().encode(text)), text)
  assert.equal(decodeCsv(new TextEncoder().encode(`\ufeff${text}`)), text)
  assert.equal(decodeCsv(Uint8Array.from(Buffer.from(text, 'latin1'))), text)
  assert.equal(decodeCsv(Uint8Array.from(Buffer.from(`\ufeff${text}`, 'utf16le'))), text)
})

test('extrato com linhas antes do cabeçalho e rodapé', () => {
  const text = [
    'Consultar saldos e movimentos à ordem - 23-12-2026',
    'Conta ;0123456789 - EUR - Conta Extracto',
    'Data de início ;01-12-2026',
    'Data de fim ;23-12-2026',
    '',
    'Data mov. ;Data valor ;Descrição ;Débito ;Crédito ;Saldo contabilístico ;Saldo disponível ;Categoria ;',
    '03-12-2026;02-12-2026;COMPRAS C DEB CONTINENTE;12,34;;1.234,56;1.234,56;COMPRAS ;',
    '05-12-2026;05-12-2026;TRF ORDENADO;;1.500,00;2.734,56;2.734,56;Diversos ;',
    ' ; ; ; ;Saldo contabilístico ;2.734,56 EUR ;',
  ].join('\r\n')
  assert.deepEqual(readFile(text), ['2026-12-02 expense 12.34 COMPRAS C DEB CONTINENTE', '2026-12-05 income 1500 TRF ORDENADO'])
})

test('extrato com data e hora', () => {
  const text = [
    'Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance',
    'CARD_PAYMENT,Current,2026-12-01 10:22:33,2026-12-02 03:00:00,Continente,-12.34,0.00,EUR,COMPLETED,100.00',
    'TOPUP,Current,2026-12-03 09:00:00,2026-12-03 09:00:01,Carregamento,50.00,0.00,EUR,COMPLETED,150.00',
  ].join('\n')
  assert.deepEqual(readFile(text), ['2026-12-01 expense 12.34 Continente', '2026-12-03 income 50 Carregamento'])
})

test('"Data valor" e "Saldo" nunca são o valor do movimento', () => {
  assert.deepEqual(readFile('Data;Data valor;Débito;Crédito;Saldo\n01/12/2026;02/12/2026;7,50;;10,00'), ['2026-12-01 expense 7.5 '])
})

test('separador vírgula com decimais entre aspas, e tabulações', () => {
  assert.deepEqual(readFile('Data,Descrição,Valor\n01/12/2026,Café,"-0,85"'), ['2026-12-01 expense 0.85 Café'])
  assert.deepEqual(readFile('Data\tDescrição\tValor\n01/12/2026\tCafé, bolo\t-1,85'), ['2026-12-01 expense 1.85 Café, bolo'])
})

test('cabeçalho desconhecido: ficam os nomes das colunas para a pessoa escolher', () => {
  const { headers, data } = parseCsvText('Conta 123\nFecha;Importe;Concepto;;\n01/12/2026;-3,20;Pan;;')
  assert.deepEqual(headers, ['Fecha', 'Importe', 'Concepto'])
  assert.deepEqual(data, [{ Fecha: '01/12/2026', Importe: '-3,20', Concepto: 'Pan' }])
})

test('colunas repetidas ou sem nome continuam a poder ser escolhidas', () => {
  const { headers } = parseCsvText('Fecha;Importe;Importe;\n01/12/2026;1;2;3')
  assert.deepEqual(headers, ['Fecha', 'Importe', 'Importe (3)', 'Coluna 4'])
})

test('linha com data mas sem valor continua à vista', () => {
  assert.deepEqual(readFile('Data;Descrição;Valor\n01/12/2026;Café;-1,00\n02/12/2026;Por ler;abc\n;Sem data;-2,00'), [
    '2026-12-01 expense 1 Café',
    '? Por ler',
    '? Sem data',
  ])
})

test('ficheiro vazio ou só com cabeçalho avisa', () => {
  assert.throws(() => parseCsvText(''), /Não consegui ler/)
  assert.throws(() => parseCsvText('Data;Descrição;Valor'), /Não consegui ler/)
})
