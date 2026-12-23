-- Cancelar, anular ou substituir um movimento partilhado apagava sempre a transação ligada a ele.
-- Numa compra dividida essa transação é a compra inteira (registos antigos: uma só transação com
-- várias pessoas) ou uma das partes do registo: cancelar 15 € da Rita num jantar de 60 € fazia
-- desaparecer 60 € (ou 15 €) que saíram mesmo da conta (auditoria de 22/12/2026, A1; já estava na
-- de 28/11 como n.º 1).
--
-- A regra passa a estar num só sítio, `_release_entry_transaction`:
--  * devolução ou empréstimo recebido: a transação nasceu com o movimento e sai com ele;
--  * "paguei por ele" que é só uma parte (a compra vale mais, tem outras pessoas ou é parte de um
--    registo dividido): a transação fica, e o que deixou de ser do amigo passa a gasto teu;
--  * "paguei por ele" do valor todo: sai com o movimento, a não ser que quem cancela peça para a
--    manter como gasto seu (`p_keep_category_id`).
--
-- O cliente antigo continua a funcionar: os parâmetros novos têm valor por omissão.
-- Só funções: não altera nem apaga dados existentes.

begin;

-- true = movimento já resumido num saldo anterior aceite, de uma ligação que entretanto acabou. Não volta a
-- contar, mesmo que um saldo anterior enviado numa ligação nova seja recusado (ver friends_unlinked).
alter table public.ledger_entries add column if not exists summed_up boolean not null default false;

-- Categoria de gasto para uma parte que passou a ser tua: a pedida (se for tua, de gastos e não de
-- empréstimos), a da maior outra parte do mesmo registo, "Outros Gastos" ou a primeira que houver.
create or replace function public._own_expense_category(p_transaction_id uuid, p_preferred uuid)
returns uuid
language plpgsql
stable
set search_path = public
as $$
declare
  tx public.transactions%rowtype;
  v_id uuid;
begin
  select * into tx from public.transactions where id = p_transaction_id;
  if tx.id is null then return null; end if;

  select c.id into v_id from public.categories c
   where c.id = p_preferred and c.user_id = tx.user_id and c.type = 'expense' and not c.is_lending;
  if v_id is not null then return v_id; end if;

  if tx.group_id is not null then
    select c.id into v_id
      from public.transactions s
      join public.categories c on c.id = s.category_id
     where s.group_id = tx.group_id and s.id <> tx.id and s.user_id = tx.user_id
       and c.type = 'expense' and not c.is_lending
     order by s.amount desc, s.created_at, s.id
     limit 1;
    if v_id is not null then return v_id; end if;
  end if;

  select c.id into v_id from public.categories c
   where c.user_id = tx.user_id and c.type = 'expense' and not c.is_lending
   order by (lower(c.name) in ('outros gastos', 'other expenses')) desc, c.name, c.id
   limit 1;
  return v_id;
end $$;

-- Desliga a transação de um movimento que deixou de valer e decide o que lhe acontece.
create or replace function public._release_entry_transaction(p_entry_id uuid, p_keep_category_id uuid default null)
returns void
language plpgsql
set search_path = public
as $$
declare
  e public.ledger_entries%rowtype;
  tx public.transactions%rowtype;
  v_others numeric;
  v_category uuid;
begin
  select * into e from public.ledger_entries where id = p_entry_id;
  if e.transaction_id is null then return; end if;
  select * into tx from public.transactions where id = e.transaction_id and user_id = e.user_id for update;
  update public.ledger_entries set transaction_id = null where id = e.id;
  if tx.id is null then return; end if;

  -- Devolução por conta ou empréstimo recebido: a transação só existe por causa do movimento.
  if e.kind <> 'paid_for_them' then
    delete from public.transactions where id = tx.id;
    return;
  end if;

  -- O que continua a ser de amigos nesta compra.
  select coalesce(sum(o.amount), 0) into v_others
    from public.ledger_entries o
   where o.transaction_id = tx.id and o.user_id = e.user_id and o.kind = 'paid_for_them'
     and o.status in ('pending', 'confirmed', 'declined', 'cancel_requested');

  if p_keep_category_id is null and v_others = 0 and tx.group_id is null
     and round(tx.amount, 2) = round(e.amount, 2) then
    delete from public.transactions where id = tx.id;
    return;
  end if;

  -- A transação fica. Se estava em empréstimos e já não é toda de amigos, o resto é gasto teu.
  if round(v_others, 2) < round(tx.amount, 2)
     and exists (select 1 from public.categories c where c.id = tx.category_id and c.is_lending) then
    v_category := public._own_expense_category(tx.id, p_keep_category_id);
    if v_category is not null then
      update public.transactions set category_id = v_category where id = tx.id;
    end if;
  end if;
end $$;

revoke all on function public._own_expense_category(uuid, uuid) from public, anon, authenticated;
revoke all on function public._release_entry_transaction(uuid, uuid) from public, anon, authenticated;

-- As três funções ganham um parâmetro: apaga-se a versão antiga para não ficarem duas com o mesmo
-- nome (o PostgREST recusava a chamada por ser ambígua).
drop function if exists public.cancel_pending_entry(uuid);
create function public.cancel_pending_entry(p_id uuid, p_keep_category_id uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  e public.ledger_entries%rowtype;
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;
  perform public._lock_pair(p_id, uid);
  select * into e from public.ledger_entries where id = p_id;
  if e.status <> 'pending' or e.created_by is distinct from uid then
    raise exception 'Só podes cancelar um movimento teu que ainda esteja por confirmar.';
  end if;
  update public.ledger_entries set status = 'cancelled' where id in (e.id, e.mirror_id);
  perform public._release_entry_transaction(e.id, p_keep_category_id);
  if e.is_opening then
    update public.ledger_entries set status = 'confirmed'
     where user_id = e.user_id and friend_id = e.friend_id and status = 'archived' and not summed_up;
  end if;
end $$;

drop function if exists public.retire_declined_entry(uuid);
create function public.retire_declined_entry(p_id uuid, p_keep_category_id uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  e public.ledger_entries%rowtype;
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;
  select * into e from public.ledger_entries where id = p_id and user_id = uid for update;
  if not found then raise exception 'Movimento não encontrado.'; end if;
  if e.status <> 'declined' or e.created_by is distinct from uid then
    raise exception 'Só podes substituir um movimento teu contestado.';
  end if;
  update public.ledger_entries set status = 'cancelled' where id = e.id;
  perform public._release_entry_transaction(e.id, p_keep_category_id);
end $$;

-- A categoria escolhida só vale para o lado de quem responde; do outro lado aplica-se a regra geral.
drop function if exists public.respond_cancel(uuid, boolean);
create function public.respond_cancel(p_id uuid, p_accept boolean, p_keep_category_id uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  e public.ledger_entries%rowtype;
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;
  perform public._lock_pair(p_id, uid);
  select * into e from public.ledger_entries where id = p_id;
  if e.status <> 'cancel_requested' then raise exception 'Não há nenhum pedido de anulação para este movimento.'; end if;
  if e.cancel_requested_by = uid then raise exception 'Só a outra pessoa pode responder.'; end if;

  if p_accept then
    update public.ledger_entries set status = 'cancelled' where id in (e.id, e.mirror_id);
    perform public._release_entry_transaction(e.id, p_keep_category_id);
    perform public._release_entry_transaction(e.mirror_id);
  else
    update public.ledger_entries set status = 'confirmed', cancel_requested_by = null
     where id in (e.id, e.mirror_id);
  end if;
end $$;

revoke all on function public.cancel_pending_entry(uuid, uuid) from public, anon;
revoke all on function public.retire_declined_entry(uuid, uuid) from public, anon;
revoke all on function public.respond_cancel(uuid, boolean, uuid) from public, anon;
grant execute on function public.cancel_pending_entry(uuid, uuid) to authenticated;
grant execute on function public.retire_declined_entry(uuid, uuid) to authenticated;
grant execute on function public.respond_cancel(uuid, boolean, uuid) to authenticated;

commit;
