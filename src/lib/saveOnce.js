// Gravar uma só vez, mesmo que a resposta se perca. Com a rede a falhar, o pedido pode ter chegado ao
// servidor sem a app saber: diz que falhou, a pessoa carrega outra vez e ficava registado a dobrar.
// Enquanto o conteúdo for o mesmo, o pedido leva o mesmo id; se já lá estiver, conta como gravado.
// Um por formulário: const [saveOnce] = useState(createSaveOnce)
export function createSaveOnce(newId = () => crypto.randomUUID()) {
  let last = null
  return async function saveOnce(content, save) {
    const key = JSON.stringify(content)
    if (last?.key !== key) last = { key, id: newId() }
    try {
      await save(last.id)
    } catch (err) {
      if (!isAlreadySaved(err)) throw err
    }
    last = null
  }
}

// unique_violation da chave da tabela, ou da mensagem das funções da base de dados
// (migração 20261222110000). Outros valores repetidos (nome de categoria) continuam a ser erro.
function isAlreadySaved(err) {
  return err?.code === '23505' && /_pkey|já tinha ficado registado/.test(err.message)
}
