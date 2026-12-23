// Título de uma folha (Modal). O espaço à direita é o do botão de fechar, que a folha já traz.
export default function SheetTitle({ id, className = '', children }) {
  return (
    <h2 id={id} className={`pr-11 text-xl leading-tight font-bold tracking-tight text-label ${className}`}>
      {children}
    </h2>
  )
}
