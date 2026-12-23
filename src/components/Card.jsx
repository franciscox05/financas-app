// Contentor padrão de toda a app. Antes havia dois estilos a competir — uns
// blocos só com borda (`rounded-control border`) e outros com borda e fundo
// (`bg-surface`) — e várias secções sem contentor nenhum,
// com o título e a lista soltos sobre o fundo da página. Daí vinha a sensação
// de margens e paddings desencontrados: não eram as margens, era a falta de um
// único conceito de "caixa".
//
// No tema escuro o fundo é que resolve a leitura: a página é neutral-950 e o
// cartão neutral-900, por isso cada bloco levanta-se do fundo em vez de
// depender só de uma borda de 1px. Os campos de escrita dentro do cartão são
// neutral-800, mais claros que ele, mantendo a hierarquia página < cartão <
// campo.
//
// Redesenho 2026-11: a caixa passa a ser uma superfície agrupada ao estilo iOS
// — sem borda, raio maior, e as cores vêm dos tokens de index.css (página
// --canvas < cartão --surface), que já trazem o par claro/escuro.
const CARD = 'rounded-group bg-surface'

const PADDING = { none: '', sm: 'p-3', md: 'p-4' }

export default function Card({ as: Tag = 'div', padding = 'md', className = '', children, ...rest }) {
  return (
    <Tag className={`${CARD} ${PADDING[padding]} ${className}`.trim()} {...rest}>
      {children}
    </Tag>
  )
}
