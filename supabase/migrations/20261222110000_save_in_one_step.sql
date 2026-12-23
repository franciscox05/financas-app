-- Gravar de uma vez o que antes eram vários pedidos seguidos (auditoria de 22/12/2026, E4).
--
-- Um empréstimo criava o movimento na conta e depois a dívida; uma devolução com oferta ou perdão fazia
-- até quatro pedidos; mudar a conta de um registo dividido, um por parte. Se a rede caísse a meio ficava
-- metade: dinheiro fora da conta sem dívida, ou uma dívida paga sem o dinheiro entrar. Agora cada ação é
-- uma só função: ou fica tudo, ou não fica nada.
--
-- E se o pedido chega ao servidor mas a resposta se perde (ecrã bloqueado, elevador), a app diz que
-- falhou e a pessoa carrega outra vez. O pedido repetido leva o mesmo id e é recusado com
-- 'Isto já tinha ficado registado.' (unique_violation), em vez de gravar a dobrar.
--
-- A app antiga continua a funcionar: os parâmetros novos têm valor por omissão e as funções que ela usa
-- mantêm-se. Só funções: não altera nem apaga dados existentes.

begin;

-- Igual à versão de 20261210000000_linked_loans.sql, com o id escolhido por quem chama.
drop function public.create_shared_entry(uuid, text, numeric, text, date, date, text, uuid, uuid, uuid, boolean);

create function public.create_shared_entry(
  p_friend_id uuid,
  p_kind text,
  p_amount numeric,
  p_note text,
  p_occurred_on date,
  p_due_on date,
  p_settlement text,
  p_account_id uuid,
  p_category_id uuid,
  p_transaction_id uuid default null,
  p_is_loan boolean default false,
  p_id uuid default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  f public.friends%rowtype;
  v_other_friend uuid;
  v_own uuid := coalesce(p_id, gen_random_uuid());
  v_mirror uuid;
  v_loan boolean := coalesce(p_is_loan, false);
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;
  select * into f from public.friends where id = p_friend_id and owner_id = uid;
  if not found then raise exception 'Amigo não encontrado.'; end if;
  if f.status <> 'connected' or f.linked_user_id is null then
    raise exception 'Este amigo ainda não está ligado.';
  end if;
  select id into v_other_friend from public.friends
   where owner_id = f.linked_user_id and linked_user_id = uid and status = 'connected';
  if v_other_friend is null then raise exception 'Este amigo ainda não está ligado.'; end if;

  if p_kind not in ('paid_for_them', 'paid_for_me', 'repaid_to_me', 'repaid_to_them') then
    raise exception 'Operação não permitida.';
  end if;
  if v_loan and p_kind not in ('paid_for_them', 'paid_for_me') then
    raise exception 'Operação não permitida.';
  end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Escreve um valor maior que zero.'; end if;
  if p_transaction_id is not null
     and not exists (select 1 from public.transactions where id = p_transaction_id and user_id = uid) then
    raise exception 'Transação não encontrada.';
  end if;
  if p_kind in ('repaid_to_me', 'repaid_to_them') then
    if p_settlement is null or p_settlement not in ('bank', 'cash', 'offset') then raise exception 'Escolhe como foi pago.'; end if;
    if p_settlement = 'bank' then
      perform public._check_bank_choice(uid, p_account_id, p_category_id,
        case p_kind when 'repaid_to_me' then 'income' else 'expense' end);
    end if;
  elsif p_settlement is not null then
    raise exception 'Operação não permitida.';
  end if;

  -- clock_timestamp e não now(): uma devolução e o perdão do resto gravam-se na mesma transação e a
  -- ordem entre os dois decide que dívidas cada um paga.
  insert into public.ledger_entries
    (id, created_at, user_id, friend_id, kind, amount, note, occurred_on, due_on, settlement, status, created_by,
     bank_account_id, bank_category_id, transaction_id, is_loan)
  values
    (v_own, clock_timestamp(), uid, p_friend_id, p_kind, p_amount, p_note, coalesce(p_occurred_on, current_date), p_due_on,
     p_settlement, 'pending', uid,
     case when p_settlement = 'bank' then p_account_id end,
     case when p_settlement = 'bank' then p_category_id end,
     p_transaction_id,
     v_loan and p_kind = 'paid_for_me');

  insert into public.ledger_entries
    (created_at, user_id, friend_id, kind, amount, note, occurred_on, status, created_by, is_loan)
  values
    (clock_timestamp(), f.linked_user_id, v_other_friend, public._invert_kind(p_kind), p_amount, p_note,
     coalesce(p_occurred_on, current_date), 'pending', uid,
     v_loan and p_kind = 'paid_for_them')
  returning id into v_mirror;

  update public.ledger_entries set mirror_id = v_mirror where id = v_own;
  update public.ledger_entries set mirror_id = v_own where id = v_mirror;

  -- Conta já do lado de quem cria: numa devolução por banco, a transação é
  -- criada agora (não só quando o outro lado aceitar).
  if p_settlement = 'bank' then
    perform public._create_bank_transaction(v_own);
  end if;

  return v_own;
end $$;

revoke all on function public.create_shared_entry(uuid, text, numeric, text, date, date, text, uuid, uuid, uuid, boolean, uuid) from public, anon;
grant execute on function public.create_shared_entry(uuid, text, numeric, text, date, date, text, uuid, uuid, uuid, boolean, uuid) to authenticated;

-- Um movimento com um amigo e tudo o que vem com ele:
--  * o dinheiro que saiu ou entrou numa conta (`p_account_id`; sem conta, nada mexe);
--  * a dívida que uma devolução paga primeiro (`p_target_id`);
--  * o que veio a mais e ficou como oferta (`p_gift`: amount, category_id, note), na mesma conta;
--  * o que faltou e ficou perdoado (`p_forgive`: amount, note, target_id);
--  * o movimento contestado que este substitui (`p_replaces`).
-- Com um amigo ligado o movimento é partilhado e fica à espera da resposta dele.
-- security invoker: o RLS e as verificações das tabelas continuam a mandar.
create or replace function public.save_friend_entry(
  p_id uuid,
  p_friend_id uuid,
  p_kind text,
  p_amount numeric,
  p_note text,
  p_occurred_on date,
  p_due_on date default null,
  p_settlement text default null,
  p_account_id uuid default null,
  p_category_id uuid default null,
  p_transaction_id uuid default null,
  p_is_loan boolean default false,
  p_spending_category_id uuid default null,
  p_target_id uuid default null,
  p_is_forgiveness boolean default false,
  p_gift jsonb default null,
  p_forgive jsonb default null,
  p_replaces uuid default null
) returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  f public.friends%rowtype;
  v_shared boolean;
  v_repayment boolean := p_kind in ('repaid_to_me', 'repaid_to_them');
  v_type text := case when p_kind in ('repaid_to_me', 'paid_for_me') then 'income' else 'expense' end;
  v_note text := nullif(btrim(p_note), '');
  v_transaction uuid := p_transaction_id;
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;
  if exists (select 1 from public.ledger_entries where id = p_id and user_id = uid) then
    raise unique_violation using message = 'Isto já tinha ficado registado.';
  end if;
  select * into f from public.friends where id = p_friend_id and owner_id = uid;
  if not found then raise exception 'Amigo não encontrado.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Escreve um valor maior que zero.'; end if;
  if v_note is null then raise exception 'Escreve uma nota: é o nome com que o movimento fica.'; end if;
  if (p_settlement = 'bank' or p_gift is not null) and (p_account_id is null or p_category_id is null) then
    raise exception 'Escolhe a conta e a categoria.';
  end if;
  if p_account_id is not null
     and (p_transaction_id is not null or (p_kind = 'paid_for_me' and not p_is_loan)
          or (v_repayment and p_settlement is distinct from 'bank')) then
    raise exception 'Operação não permitida.';
  end if;
  v_shared := f.status = 'connected';

  -- Numa devolução partilhada é create_shared_entry que cria o movimento na conta.
  if p_account_id is not null and not (v_shared and v_repayment) then
    insert into public.transactions (user_id, account_id, category_id, amount, type, occurred_on, note, created_at)
    values (uid, p_account_id, p_category_id, p_amount, v_type, p_occurred_on, v_note, clock_timestamp())
    returning id into v_transaction;
  end if;

  if v_shared then
    perform public.create_shared_entry(
      p_friend_id, p_kind, p_amount, v_note, p_occurred_on, p_due_on, p_settlement,
      case when v_repayment then p_account_id end, case when v_repayment then p_category_id end,
      v_transaction, p_is_loan, p_id);
    if p_target_id is not null then perform public.set_ledger_entry_target(p_id, p_target_id); end if;
    if p_is_forgiveness then perform public.set_ledger_entry_forgiveness(p_id); end if;
    if p_spending_category_id is not null then
      perform public.set_ledger_entry_category(p_id, p_spending_category_id);
    end if;
    if p_replaces is not null then perform public.retire_declined_entry(p_replaces); end if;
  else
    insert into public.ledger_entries
      (id, created_at, user_id, friend_id, kind, amount, note, occurred_on, due_on, settlement,
       transaction_id, is_loan, category_id, target_entry_id, is_forgiveness)
    values
      (p_id, clock_timestamp(), uid, p_friend_id, p_kind, p_amount, v_note, p_occurred_on, p_due_on, p_settlement,
       v_transaction, p_is_loan and p_kind = 'paid_for_me',
       case when p_kind = 'paid_for_me' then p_spending_category_id end, p_target_id, p_is_forgiveness);
  end if;

  if p_gift is not null then
    insert into public.transactions (user_id, account_id, category_id, amount, type, occurred_on, note, created_at)
    values (uid, p_account_id, (p_gift->>'category_id')::uuid, (p_gift->>'amount')::numeric, v_type, p_occurred_on,
            nullif(btrim(p_gift->>'note'), ''), clock_timestamp());
  end if;

  if p_forgive is not null then
    perform public.save_friend_entry(
      p_id => gen_random_uuid(), p_friend_id => p_friend_id, p_kind => p_kind,
      p_amount => (p_forgive->>'amount')::numeric, p_note => p_forgive->>'note', p_occurred_on => p_occurred_on,
      p_settlement => 'offset', p_target_id => (p_forgive->>'target_id')::uuid, p_is_forgiveness => true);
  end if;
end $$;

revoke all on function public.save_friend_entry(uuid, uuid, text, numeric, text, date, date, text, uuid, uuid, uuid, boolean, uuid, uuid, boolean, jsonb, jsonb, uuid) from public, anon;
grant execute on function public.save_friend_entry(uuid, uuid, text, numeric, text, date, date, text, uuid, uuid, uuid, boolean, uuid, uuid, boolean, jsonb, jsonb, uuid) to authenticated;

-- Apaga um movimento que não é partilhado e o que ele tinha na conta. A transação só sai se era toda
-- deste movimento: uma compra com mais pessoas, ou de que isto era só uma parte, fica como está. Com
-- `p_keep_category_id` também fica, e passa a gasto teu nessa categoria.
create or replace function public.delete_friend_entry(p_id uuid, p_keep_category_id uuid default null)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  e public.ledger_entries%rowtype;
  tx public.transactions%rowtype;
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;
  select * into e from public.ledger_entries where id = p_id and user_id = uid for update;
  if not found then return; end if; -- já tinha sido apagado
  delete from public.ledger_entries where id = e.id; -- recusado por ledger_entries_guard se for partilhado
  select * into tx from public.transactions where id = e.transaction_id and user_id = uid;
  if tx.id is null or round(tx.amount, 2) <> round(e.amount, 2)
     or exists (select 1 from public.ledger_entries where transaction_id = tx.id) then
    return;
  end if;
  if p_keep_category_id is null then
    delete from public.transactions where id = tx.id;
  else
    update public.transactions set category_id = p_keep_category_id where id = tx.id;
  end if;
end $$;

revoke all on function public.delete_friend_entry(uuid, uuid) from public, anon;
grant execute on function public.delete_friend_entry(uuid, uuid) to authenticated;

-- Lança um recorrente num mês (`p_month` = dia 1): marca o mês e cria o movimento. Devolve o id do
-- movimento, ou null se esse mês já estava tratado (dois toques, dois aparelhos, pedido repetido).
create or replace function public.launch_recurring(p_id uuid, p_month date, p_occurred_on date, p_amount numeric)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  r public.recurring_transactions%rowtype;
  v_transaction uuid;
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Escreve um valor maior que zero.'; end if;
  update public.recurring_transactions
     set last_generated_month = p_month
   where id = p_id and user_id = uid and (last_generated_month is null or last_generated_month < p_month)
  returning * into r;
  if not found then return null; end if;
  insert into public.transactions (user_id, account_id, category_id, amount, type, occurred_on, note)
  values (uid, r.account_id, r.category_id, p_amount, r.type, p_occurred_on,
          -- Recorrentes antigos sem nota: o movimento leva o nome da categoria.
          coalesce(nullif(btrim(r.note), ''), (select name from public.categories where id = r.category_id)))
  returning id into v_transaction;
  return v_transaction;
end $$;

revoke all on function public.launch_recurring(uuid, date, date, numeric) from public, anon;
grant execute on function public.launch_recurring(uuid, date, date, numeric) to authenticated;

-- Igual à versão de 20261204000000_group_title.sql, mais isto: a conta, a data e a hora passam também às
-- partes que já existiam; um registo novo repetido é recusado; e recusa-se gravar sem todas as partes.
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
  v_existing uuid[] := array(select (u->>'id')::uuid from jsonb_array_elements(coalesce(p_updates, '[]')) u) || coalesce(p_keep, '{}');
  v_final uuid[] := '{}';
  v_name text;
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
  -- Registo novo com um grupo que já existe: é o mesmo pedido, repetido porque a resposta se perdeu.
  if p_group_id is not null and cardinality(v_existing || coalesce(p_deletes, '{}')) = 0
     and exists (select 1 from public.transactions where group_id = p_group_id and user_id = uid) then
    raise unique_violation using message = 'Isto já tinha ficado registado.';
  end if;
  -- Com uma só parte deixa de ser um registo dividido.
  v_group := case when v_parts > 1 then coalesce(p_group_id, gen_random_uuid()) else null end;

  -- As partes existentes (a mudar, a manter, a tirar) têm de ser tuas, do mesmo tipo e exatamente as do
  -- registo: se entretanto ganhou ou perdeu alguma, gravar por cima mudava-lhe o total.
  select count(*) into v_count
    from public.transactions t
   where t.user_id = uid and t.type = p_type
     and t.id = any (v_existing || coalesce(p_deletes, '{}'))
     and (case when p_group_id is null then t.group_id is null else t.group_id = p_group_id end);
  if v_count <> cardinality(v_existing) + coalesce(cardinality(p_deletes), 0)
     or exists (select 1 from public.transactions
                 where group_id = p_group_id and user_id = uid
                   and id <> all (v_existing || coalesce(p_deletes, '{}'))) then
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

  -- Conta, data e hora são do registo todo: as partes que já existiam ficam com as novas. A data de um
  -- movimento partilhado com um amigo ligado é dos dois e muda-se na ficha dele.
  select f.name into v_name
    from public.transactions t
    join public.ledger_entries e on e.transaction_id = t.id and e.user_id = uid
    join public.friends f on f.id = e.friend_id
   where t.id = any (v_existing) and t.occurred_on <> p_occurred_on
     and (f.status = 'connected' or e.mirror_id is not null)
   limit 1;
  if v_name is not null then
    raise exception 'Uma das partes está ligada a % na Stingy: muda a data na ficha dele.', v_name;
  end if;
  -- Só os movimentos do valor da parte toda (num gasto antigo com várias pessoas, a data é a da compra).
  update public.ledger_entries e
     set occurred_on = p_occurred_on
    from public.transactions t
   where t.id = any (v_existing) and t.user_id = uid and t.occurred_on <> p_occurred_on
     and e.transaction_id = t.id and e.user_id = uid
     and e.status = 'confirmed' and round(e.amount, 2) = round(t.amount, 2);
  update public.transactions
     set account_id = p_account_id, occurred_on = p_occurred_on, occurred_time = p_occurred_time
   where id = any (v_existing) and user_id = uid;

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
end $$;

commit;
