-- Mensagens das funções sem assumir o género da outra pessoa.
-- Parte da definição que está na base (pg_get_functiondef) e troca só o texto,
-- para não repor por engano uma versão antiga de nenhuma destas funções.
do $$
declare
  alvo record;
  def text;
  novo text;
begin
  for alvo in
    select * from (values
      ('update_linked_transaction', 'muda o valor ou a data na ficha dele.', 'muda o valor ou a data em Amigos.'),
      ('delete_transactions_with_links', 'apaga-o na ficha dele.', 'apaga-o em Amigos.'),
      ('save_transaction_parts', 'muda-a na ficha dele.', 'muda-a em Amigos.'),
      ('share_opening_balance', 'Este amigo ainda não está ligado.', 'Ainda não há ligação com esta pessoa.'),
      ('create_shared_entry', 'Este amigo ainda não está ligado.', 'Ainda não há ligação com esta pessoa.')
    ) as v(nome, antes, depois)
  loop
    select pg_get_functiondef(p.oid) into strict def
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = alvo.nome;
    -- Correr duas vezes não faz mal: o que já tem o texto novo fica como está.
    if position(alvo.depois in def) > 0 then
      continue;
    end if;
    novo := replace(def, alvo.antes, alvo.depois);
    if novo = def then
      raise exception 'texto não encontrado em %', alvo.nome;
    end if;
    execute novo;
  end loop;
end
$$;
