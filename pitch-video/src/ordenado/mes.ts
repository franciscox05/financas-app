// O mês inventado do vídeo "Para onde foi o ordenado?": é o que se imprime no talão e o que as capturas da app
// mostram, para as contas baterem certo. Sem imports, para o capture-ordenado.mjs (node) o ler.
export type Movement = { name: string; amount: number; day: string; category?: string; type?: 'income' }
export const MONTH: Movement[] = [
  { name: 'Ordenado', amount: 1150, day: '2026-12-01', category: 'Salário', type: 'income' },
  { name: 'Renda do quarto', amount: 350, day: '2026-12-01', category: 'Casa' },
  { name: 'Ginásio', amount: 29.99, day: '2026-12-02', category: 'Saúde' },
  { name: 'Supermercado', amount: 85.95, day: '2026-12-05', category: 'Alimentação' },
  { name: 'Passe Navegante', amount: 40, day: '2026-12-02', category: 'Transporte' },
  { name: 'Reforço ETF', amount: 200, day: '2026-12-03', category: 'Investimentos' },
  { name: 'Jantar fora', amount: 24.5, day: '2026-12-12', category: 'Alimentação' },
  { name: 'Spotify', amount: 12.99, day: '2026-12-08', category: 'Lazer' },
  { name: 'Cinema', amount: 14, day: '2026-12-19', category: 'Lazer' },
  { name: 'Café e pastel', amount: 3.5, day: '2026-12-24', category: 'Alimentação' },
]
export const COFFEE = MONTH[MONTH.length - 1]
export const LIMIT = { category: 'Alimentação', amount: 150 }
export const OLD_COFFEE = { name: 'Café do aeroporto', amount: 4.8, day: '2026-05-12' }
export const eur = (v: number) => {
  const [whole, cents] = Math.abs(v).toFixed(2).split('.')
  return `${whole},${cents} €`
}
