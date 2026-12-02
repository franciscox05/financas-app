-- Apagar no Registo um registo ligado a amigos ou dividido em partes
-- (02/12/2026). Antes, um registo com a parte de um amigo não se podia apagar
-- no Registo, e um registo dividido apagava-se parte a parte. Esta função
-- apaga, numa só transação, as transações pedidas e os movimentos de amigos
-- ligados a elas: não fica nada na ficha do amigo nem no Registo.
-- Com um amigo ligado na Stingy não apaga (ele tem uma cópia): aí usa-se a
-- ficha dele, que pede a anulação ao outro lado.
-- security invoker: o RLS continua a mandar.
create or replace function public.delete_transactions_with_links(p_ids uuid[])
returns int
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_name text;
  v_count int;
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;
  if p_ids is null or cardinality(p_ids) = 0 then return 0; end if;

  select count(*) into v_count from public.transactions where id = any (p_ids) and user_id = uid;
  if v_count <> cardinality(p_ids) then
    raise exception 'Este registo mudou entretanto. Fecha e abre outra vez.';
  end if;

  select f.name into v_name
    from public.ledger_entries l
    join public.friends f on f.id = l.friend_id
   where l.transaction_id = any (p_ids)
     and (f.status = 'connected' or l.mirror_id is not null or l.status <> 'confirmed')
   limit 1;
  if v_name is not null then
    raise exception 'Este registo está ligado a % na Stingy: apaga-o na ficha dele.', v_name;
  end if;

  delete from public.ledger_entries where transaction_id = any (p_ids) and user_id = uid;
  delete from public.transactions where id = any (p_ids) and user_id = uid;
  return v_count;
end;
$$;

revoke all on function public.delete_transactions_with_links(uuid[]) from public, anon;
grant execute on function public.delete_transactions_with_links(uuid[]) to authenticated;
