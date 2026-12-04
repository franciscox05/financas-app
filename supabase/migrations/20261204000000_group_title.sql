-- Nome do registo dividido (04/12/2026), ex.: "Compras KFC". Fica igual em
-- todas as partes do grupo (coluna group_title); o Registo mostra uma linha com
-- este nome e o total, e as descrições de cada parte aparecem ao abrir.
-- A função passa a receber o nome (último argumento, opcional: clientes antigos
-- que não o enviem continuam a funcionar). O drop e o create vão na mesma
-- transação, por isso nunca falta a função.
begin;

alter table public.transactions add column if not exists group_title text;

drop function if exists public.save_transaction_parts(uuid, text, uuid, date, time, numeric, jsonb, jsonb, uuid[], uuid[]);

create or replace function public.save_transaction_parts(
  p_group_id uuid,
  p_type text,
  p_account_id uuid,
  p_occurred_on date,
  p_occurred_time time,
  p_total numeric,
  p_updates jsonb,
  p_inserts jsonb,
  p_keep uuid[],
  p_deletes uuid[],
  p_group_title text default null
) returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_count int;
  v_parts int;
  v_group uuid;
  v_final uuid[] := '{}';
  v_id uuid;
  v_item jsonb;
  v_friend public.friends%rowtype;
  v_sum numeric;
  v_title text := nullif(btrim(coalesce(p_group_title, '')), '');
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;
  if p_type not in ('expense', 'income') then raise exception 'Tipo inválido.'; end if;
  if p_total is null or p_total <= 0 then raise exception 'Escreve primeiro o valor total.'; end if;
  if not exists (select 1 from public.accounts where id = p_account_id and user_id = uid) then
    raise exception 'Conta não encontrada.';
  end if;

  v_parts := coalesce(jsonb_array_length(p_updates), 0) + coalesce(jsonb_array_length(p_inserts), 0)
             + coalesce(cardinality(p_keep), 0);
  if v_parts < 1 then raise exception 'Faltam as partes.'; end if;
  -- Com uma só parte deixa de ser um registo dividido.
  v_group := case when v_parts > 1 then coalesce(p_group_id, gen_random_uuid()) else null end;

  -- Todas as partes existentes (a mudar, a manter, a tirar) têm de ser tuas,
  -- do mesmo tipo e do mesmo registo.
  select count(*) into v_count
    from public.transactions t
   where t.user_id = uid and t.type = p_type
     and t.id = any (
       array(select (u->>'id')::uuid from jsonb_array_elements(coalesce(p_updates, '[]')) u)
       || coalesce(p_keep, '{}') || coalesce(p_deletes, '{}')
     )
     and (case when p_group_id is null then t.group_id is null else t.group_id = p_group_id end);
  if v_count <> coalesce(jsonb_array_length(p_updates), 0) + coalesce(cardinality(p_keep), 0)
               + coalesce(cardinality(p_deletes), 0) then
    raise exception 'Este registo mudou entretanto. Fecha e abre outra vez.';
  end if;

  -- Categorias usadas: tuas e do tipo certo.
  if exists (
    select 1
      from (select (x->>'category_id')::uuid as cid
              from jsonb_array_elements(coalesce(p_updates, '[]') || coalesce(p_inserts, '[]')) x) c
      left join public.categories cat on cat.id = c.cid and cat.user_id = uid and cat.type = p_type
     where cat.id is null
  ) then
    raise exception 'Categoria inválida numa das partes.';
  end if;

  -- Partes a tirar: nunca uma que tenha movimentos de amigos ligados.
  if exists (select 1 from public.ledger_entries where transaction_id = any (coalesce(p_deletes, '{}'))) then
    raise exception 'Uma das partes está ligada a um amigo: muda-a na ficha dele.';
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_updates, '[]')) loop
    if (v_item->>'amount')::numeric <= 0 then raise exception 'Cada parte precisa de um valor maior que zero.'; end if;
    update public.transactions
       set amount = (v_item->>'amount')::numeric,
           category_id = (v_item->>'category_id')::uuid,
           note = nullif(btrim(coalesce(v_item->>'note', '')), ''),
           group_id = v_group
     where id = (v_item->>'id')::uuid and user_id = uid;
    v_final := v_final || (v_item->>'id')::uuid;
  end loop;

  if coalesce(cardinality(p_keep), 0) > 0 then
    update public.transactions set group_id = v_group where id = any (p_keep) and user_id = uid;
    v_final := v_final || p_keep;
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_inserts, '[]')) loop
    if (v_item->>'amount')::numeric <= 0 then raise exception 'Cada parte precisa de um valor maior que zero.'; end if;
    -- clock_timestamp (e não o now() da transação): cada parte fica com a sua
    -- hora de criação, pela ordem em que vem, para "Parte 1 de 2" sair certo.
    insert into public.transactions (user_id, account_id, category_id, amount, type, occurred_on, occurred_time, note, group_id, created_at)
    values (uid, p_account_id, (v_item->>'category_id')::uuid, (v_item->>'amount')::numeric, p_type,
            p_occurred_on, p_occurred_time, nullif(btrim(coalesce(v_item->>'note', '')), ''), v_group, clock_timestamp())
    returning id into v_id;
    v_final := v_final || v_id;

    if nullif(v_item->>'friend_id', '') is not null then
      if p_type <> 'expense' then raise exception 'Num ganho as partes só podem ter categorias.'; end if;
      select * into v_friend from public.friends where id = (v_item->>'friend_id')::uuid and owner_id = uid;
      if not found then raise exception 'Amigo não encontrado.'; end if;
      if v_friend.status = 'connected' then
        perform public.create_shared_entry(
          v_friend.id, 'paid_for_them', (v_item->>'amount')::numeric,
          nullif(btrim(coalesce(v_item->>'note', '')), ''), p_occurred_on,
          null, null, null, null, v_id);
      else
        insert into public.ledger_entries (user_id, friend_id, kind, amount, note, occurred_on, transaction_id)
        values (uid, v_friend.id, 'paid_for_them', (v_item->>'amount')::numeric,
                nullif(btrim(coalesce(v_item->>'note', '')), ''), p_occurred_on, v_id);
      end if;
    end if;
  end loop;

  if coalesce(cardinality(p_deletes), 0) > 0 then
    delete from public.transactions where id = any (p_deletes) and user_id = uid;
  end if;

  -- Blindagem final: as partes que ficam somam exatamente o total.
  select coalesce(sum(amount), 0) into v_sum from public.transactions where id = any (v_final);
  if round(v_sum, 2) <> round(p_total, 2) then
    raise exception 'As partes têm de somar %.', replace(to_char(p_total, 'FM999999990.00'), '.', ',');
  end if;

  -- Nome do registo dividido: igual em todas as partes (nulo se deixou de ser dividido).
  update public.transactions
     set group_title = case when v_group is null then null else v_title end
   where id = any (v_final) and user_id = uid;

  return v_group;
end;
$$;

revoke all on function public.save_transaction_parts(uuid, text, uuid, date, time, numeric, jsonb, jsonb, uuid[], uuid[], text) from public, anon;
grant execute on function public.save_transaction_parts(uuid, text, uuid, date, time, numeric, jsonb, jsonb, uuid[], uuid[], text) to authenticated;

commit;
