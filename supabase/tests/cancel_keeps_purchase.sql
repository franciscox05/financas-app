-- Testa as migrações 20261222000000_cancel_keeps_purchase.sql e
-- 20261222010000_merge_duplicate_repayment.sql com um par de utilizadores ligados (A e B) e um
-- amigo local de A (C). Correr contra uma BD descartável com todas as migrações aplicadas:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/cancel_keeps_purchase.sql
-- Tudo dentro de uma transação que termina em rollback; no fim aparece "tudo ok".
begin;

create function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
end $$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');

insert into public.friends (id, owner_id, name, linked_user_id, status) values
  ('f0000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Rita', '00000000-0000-0000-0000-00000000000b', 'connected'),
  ('f0000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Sofia', '00000000-0000-0000-0000-00000000000a', 'connected'),
  ('f0000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a', 'Miguel', null, 'local');

insert into public.accounts (id, user_id, name, type) values
  ('a0000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Banco A', 'cash'),
  ('a0000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Banco B', 'cash');

insert into public.categories (id, user_id, name, type, is_lending) values
  ('c0000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'T Empréstimos', 'expense', true),
  ('c0000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 'T Devoluções', 'income', true),
  ('c0000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000000a', 'T Restaurantes', 'expense', false),
  ('c0000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-00000000000a', 'T Animais', 'expense', false),
  ('c0000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-00000000000a', 'T Salário', 'income', false),
  ('c0000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', 'T Empréstimos', 'expense', true),
  ('c0000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-00000000000b', 'T Devoluções', 'income', true),
  ('c0000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-00000000000b', 'T Lazer', 'expense', false);

-- O registo cria à parte (gatilho de conta nova) categorias por omissão: fora daqui, para os
-- nomes dos testes serem os únicos.
delete from public.categories where user_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b') and name not like 'T %';
insert into public.categories (id, user_id, name, type) values
  ('c0000000-0000-0000-0000-0000000000a9', '00000000-0000-0000-0000-00000000000a', 'Outros Gastos', 'expense');

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

-- Compra de A na conta dela; devolve o id.
create function pg_temp.compra(p_amount numeric, p_category uuid, p_note text, p_group uuid default null) returns uuid
language sql as $$
  insert into public.transactions (user_id, account_id, category_id, amount, type, occurred_on, note, group_id)
  values ('00000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a', p_category, p_amount,
          'expense', '2026-12-20', p_note, p_group)
  returning id
$$;
-- "Paguei por ela" partilhado com a Rita, ligado a uma compra; devolve o id da linha de A.
create function pg_temp.parte(p_amount numeric, p_tx uuid, p_loan boolean default false) returns uuid
language sql as $$
  select public.create_shared_entry(
    p_friend_id => 'f0000000-0000-0000-0000-00000000000a', p_kind => 'paid_for_them', p_amount => p_amount,
    p_note => 'parte', p_occurred_on => '2026-12-20', p_due_on => null, p_settlement => null,
    p_account_id => null, p_category_id => null, p_transaction_id => p_tx, p_is_loan => p_loan)
$$;
grant execute on function pg_temp.compra(numeric, uuid, text, uuid), pg_temp.parte(numeric, uuid, boolean) to authenticated;

set local role authenticated;

-- (1) Compra de 60 € dividida numa só transação (registos antigos), com 15 € da Rita por
-- confirmar e 15 € do Miguel: cancelar a parte da Rita não pode mexer na compra.
do $$
declare v_tx uuid; v_e uuid; v_c uuid; r record;
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  v_tx := pg_temp.compra(60, 'c0000000-0000-0000-0000-0000000000a3', 'Sushi');
  v_e := pg_temp.parte(15, v_tx);
  insert into public.ledger_entries (user_id, friend_id, kind, amount, occurred_on, transaction_id)
  values ('00000000-0000-0000-0000-00000000000a', 'f0000000-0000-0000-0000-00000000000c', 'paid_for_them', 15, '2026-12-20', v_tx)
  returning id into v_c;
  perform public.cancel_pending_entry(v_e);
  select * into r from public.transactions where id = v_tx;
  if r.id is null then raise exception '(1) cancelar uma parte apagou a compra inteira'; end if;
  if r.amount <> 60 or r.category_id <> 'c0000000-0000-0000-0000-0000000000a3' then
    raise exception '(1) a compra devia ficar igual (60 €, Restaurantes)';
  end if;
  select * into r from public.ledger_entries where id = v_e;
  if r.status <> 'cancelled' or r.transaction_id is not null then raise exception '(1) a parte devia ficar cancelada e desligada da compra'; end if;
  if (select transaction_id from public.ledger_entries where id = v_c) is distinct from v_tx then
    raise exception '(1) a parte do Miguel devia continuar ligada à compra';
  end if;
end $$;

-- (2) Registo dividido em partes (35 € meus + 15 € da Rita): cancelar deixa os 50 € na conta e a
-- parte dela passa a gasto meu, na categoria da outra parte.
do $$
declare v_g uuid := gen_random_uuid(); v_own uuid; v_part uuid; v_e uuid;
begin
  v_own := pg_temp.compra(35, 'c0000000-0000-0000-0000-0000000000a3', 'Jantar', v_g);
  v_part := pg_temp.compra(15, 'c0000000-0000-0000-0000-0000000000a1', 'Jantar da Rita', v_g);
  v_e := pg_temp.parte(15, v_part);
  perform public.cancel_pending_entry(v_e);
  if (select coalesce(sum(amount), 0) from public.transactions where group_id = v_g) <> 50 then
    raise exception '(2) o registo dividido devia continuar com 50 €';
  end if;
  if (select category_id from public.transactions where id = v_part) <> 'c0000000-0000-0000-0000-0000000000a3' then
    raise exception '(2) a parte cancelada devia passar à categoria da outra parte';
  end if;
end $$;

-- (3) Igual, mas com a categoria escolhida por quem cancela.
do $$
declare v_g uuid := gen_random_uuid(); v_part uuid; v_e uuid;
begin
  perform pg_temp.compra(35, 'c0000000-0000-0000-0000-0000000000a3', 'Jantar', v_g);
  v_part := pg_temp.compra(15, 'c0000000-0000-0000-0000-0000000000a1', 'Jantar da Rita', v_g);
  v_e := pg_temp.parte(15, v_part);
  perform public.cancel_pending_entry(v_e, 'c0000000-0000-0000-0000-0000000000a4');
  if (select category_id from public.transactions where id = v_part) <> 'c0000000-0000-0000-0000-0000000000a4' then
    raise exception '(3) a parte devia ir para a categoria escolhida';
  end if;
end $$;

-- (4) Valor todo pago por ela (30 €), sem divisão: cancelar apaga também o registo da conta.
-- (5) ... a não ser que peça para o manter como gasto. (6) Categoria inválida: fica em "Outros Gastos".
do $$
declare v_tx uuid; v_e uuid;
begin
  v_tx := pg_temp.compra(30, 'c0000000-0000-0000-0000-0000000000a1', 'Cinema');
  v_e := pg_temp.parte(30, v_tx);
  perform public.cancel_pending_entry(v_e);
  if exists (select 1 from public.transactions where id = v_tx) then raise exception '(4) a transação devia ser apagada com o movimento'; end if;

  v_tx := pg_temp.compra(30, 'c0000000-0000-0000-0000-0000000000a1', 'Cinema');
  v_e := pg_temp.parte(30, v_tx);
  perform public.cancel_pending_entry(v_e, 'c0000000-0000-0000-0000-0000000000a4');
  if (select category_id from public.transactions where id = v_tx) is distinct from 'c0000000-0000-0000-0000-0000000000a4'::uuid then
    raise exception '(5) a transação devia ficar, na categoria escolhida';
  end if;

  v_tx := pg_temp.compra(30, 'c0000000-0000-0000-0000-0000000000a1', 'Cinema');
  v_e := pg_temp.parte(30, v_tx);
  perform public.cancel_pending_entry(v_e, 'c0000000-0000-0000-0000-0000000000b3');
  if (select category_id from public.transactions where id = v_tx) is distinct from 'c0000000-0000-0000-0000-0000000000a9'::uuid then
    raise exception '(6) categoria de outra pessoa: devia cair em Outros Gastos';
  end if;
end $$;

-- (7) Devolução por banco: a transação nasceu com o movimento, sai com ele.
do $$
declare v_e uuid; v_tx uuid;
begin
  v_e := public.create_shared_entry('f0000000-0000-0000-0000-00000000000a', 'repaid_to_me', 12, 'dev', '2026-12-20', null, 'bank',
    'a0000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-0000000000a2');
  select transaction_id into v_tx from public.ledger_entries where id = v_e;
  if v_tx is null then raise exception '(7) devia ter criado a transação'; end if;
  perform public.cancel_pending_entry(v_e);
  if exists (select 1 from public.transactions where id = v_tx) then raise exception '(7) a transação da devolução devia sair com ela'; end if;
end $$;

-- (8) A Rita contesta a parte de um registo dividido e eu corrijo e reenvio: o movimento novo usa a
-- mesma compra; o antigo sai sem a apagar. Pelo mesmo valor a parte continua a ser dela; por menos,
-- a parte passa a gasto meu com 12 € dela dentro.
do $$
declare v_g uuid := gen_random_uuid(); v_part uuid; v_e uuid; v_m uuid; v_new uuid;
begin
  perform pg_temp.compra(35, 'c0000000-0000-0000-0000-0000000000a3', 'Jantar', v_g);
  v_part := pg_temp.compra(15, 'c0000000-0000-0000-0000-0000000000a1', 'Jantar da Rita', v_g);
  v_e := pg_temp.parte(15, v_part);
  insert into ids values ('decl', v_e), ('decl_part', v_part) on conflict (name) do update set id = excluded.id;
end $$;
reset role;
insert into ids select 'decl_m', mirror_id from public.ledger_entries where id = (select id from ids where name = 'decl');
set local role authenticated;
do $$
declare v_new uuid; v_part uuid := (select id from ids where name = 'decl_part');
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  perform public.respond_entry((select id from ids where name = 'decl_m'), false, 'não fui', null, null, null);
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  if (select status from public.ledger_entries where id = (select id from ids where name = 'decl')) <> 'declined' then
    raise exception '(8) devia estar contestado';
  end if;
  v_new := pg_temp.parte(15, v_part);
  perform public.retire_declined_entry((select id from ids where name = 'decl'));
  if (select category_id from public.transactions where id = v_part) is distinct from 'c0000000-0000-0000-0000-0000000000a1'::uuid then
    raise exception '(8) reenviado pelo mesmo valor: a parte continua a ser da Rita';
  end if;
  perform public.cancel_pending_entry(v_new);
  update public.transactions set category_id = 'c0000000-0000-0000-0000-0000000000a1' where id = v_part;
  insert into ids values ('decl2', pg_temp.parte(15, v_part));
end $$;
reset role;
insert into ids select 'decl2_m', mirror_id from public.ledger_entries where id = (select id from ids where name = 'decl2');
set local role authenticated;
do $$
declare v_new uuid; v_part uuid := (select id from ids where name = 'decl_part');
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  perform public.respond_entry((select id from ids where name = 'decl2_m'), false, null, null, null, null);
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  v_new := pg_temp.parte(12, v_part);
  perform public.retire_declined_entry((select id from ids where name = 'decl2'));
  if (select amount from public.transactions where id = v_part) is distinct from 15::numeric then raise exception '(8b) a parte devia ficar com 15 €'; end if;
  if (select category_id from public.transactions where id = v_part) is distinct from 'c0000000-0000-0000-0000-0000000000a3'::uuid then
    raise exception '(8b) com só 12 € dela, a parte devia passar a gasto meu';
  end if;
  if (select transaction_id from public.ledger_entries where id = v_new) is distinct from v_part then raise exception '(8b) o movimento novo devia ficar ligado à compra'; end if;
end $$;

-- (9) Anular a parte de uma compra dividida já aceite: a compra fica.
-- (10) Anular um valor todo, com quem aceita a escolher ficar com o gasto.
-- (11) Anular um empréstimo aceite para uma conta: saem as duas transações.
do $$
declare v_tx uuid;
begin
  v_tx := pg_temp.compra(60, 'c0000000-0000-0000-0000-0000000000a3', 'Sushi 2');
  insert into ids values ('tx9', v_tx), ('e9', pg_temp.parte(15, v_tx));
  v_tx := pg_temp.compra(30, 'c0000000-0000-0000-0000-0000000000a1', 'Cinema 2');
  insert into ids values ('tx10', v_tx), ('e10', pg_temp.parte(30, v_tx));
  v_tx := pg_temp.compra(10, 'c0000000-0000-0000-0000-0000000000a1', 'Empréstimo');
  insert into ids values ('tx11', v_tx), ('e11', pg_temp.parte(10, v_tx, true));
end $$;
reset role;
insert into ids select i.name || 'm', e.mirror_id from ids i join public.ledger_entries e on e.id = i.id where i.name in ('e9', 'e10', 'e11');
set local role authenticated;
do $$
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  perform public.respond_entry((select id from ids where name = 'e9m'), true, null, null, null, null);
  perform public.respond_entry((select id from ids where name = 'e10m'), true, null, null, null, null);
  perform public.respond_entry((select id from ids where name = 'e11m'), true, null, null, 'a0000000-0000-0000-0000-00000000000b', null);
  if (select transaction_id from public.ledger_entries where id = (select id from ids where name = 'e11m')) is null then
    raise exception '(11) o empréstimo aceite devia ter criado a transação da Rita';
  end if;
  perform public.request_cancel((select id from ids where name = 'e10m'));
  perform public.request_cancel((select id from ids where name = 'e11m'));
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  perform public.request_cancel((select id from ids where name = 'e9'));
  perform public.respond_cancel((select id from ids where name = 'e10'), true, 'c0000000-0000-0000-0000-0000000000a4');
  perform public.respond_cancel((select id from ids where name = 'e11'), true);
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  perform public.respond_cancel((select id from ids where name = 'e9m'), true);
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  if (select amount from public.transactions where id = (select id from ids where name = 'tx9')) is distinct from 60::numeric then
    raise exception '(9) anular uma parte apagou a compra';
  end if;
  if (select category_id from public.transactions where id = (select id from ids where name = 'tx10')) is distinct from 'c0000000-0000-0000-0000-0000000000a4'::uuid then
    raise exception '(10) devia ficar como gasto na categoria escolhida';
  end if;
  if exists (select 1 from public.transactions where id = (select id from ids where name = 'tx11')) then
    raise exception '(11) a transação de quem emprestou devia sair';
  end if;
end $$;
reset role;
do $$
begin
  if exists (select 1 from public.transactions where user_id = '00000000-0000-0000-0000-00000000000b') then
    raise exception '(11) a transação de quem recebeu o empréstimo devia sair';
  end if;
  if exists (select 1 from public.ledger_entries where id in (select id from ids where name in ('e9','e9m','e10','e10m','e11','e11m')) and status <> 'cancelled') then
    raise exception '(9-11) as duas pontas deviam ficar anuladas';
  end if;
end $$;

-- (12) A mesma devolução registada pelos dois lados: "É a mesma" fica com uma só.
delete from public.ledger_entries;
delete from public.transactions;
set local role authenticated;
do $$
declare v_tx uuid;
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  v_tx := pg_temp.compra(40, 'c0000000-0000-0000-0000-0000000000a1', 'Bilhetes');
  insert into ids values ('d12', pg_temp.parte(40, v_tx));
end $$;
reset role;
insert into ids select 'd12m', mirror_id from public.ledger_entries where id = (select id from ids where name = 'd12');
set local role authenticated;
do $$
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  perform public.respond_entry((select id from ids where name = 'd12m'), true, null, null, null, null);
  -- As duas registam a mesma devolução, cada uma na sua conta.
  insert into ids values ('r_b', public.create_shared_entry('f0000000-0000-0000-0000-00000000000b', 'repaid_to_them', 40, 'mbway', '2026-12-21', null, 'bank',
    'a0000000-0000-0000-0000-00000000000b', 'c0000000-0000-0000-0000-0000000000b1'));
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  insert into ids values ('r_a', public.create_shared_entry('f0000000-0000-0000-0000-00000000000a', 'repaid_to_me', 40, 'a Rita pagou', '2026-12-21', null, 'bank',
    'a0000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-0000000000a2'));
  insert into ids select 'r_a_tx', transaction_id from public.ledger_entries where id = (select id from ids where name = 'r_a');
end $$;
reset role;
insert into ids select 'r_b_m', mirror_id from public.ledger_entries where id = (select id from ids where name = 'r_b');
insert into ids select 'r_a_m', mirror_id from public.ledger_entries where id = (select id from ids where name = 'r_a');
set local role authenticated;
do $$
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  begin
    perform public.merge_duplicate_repayment((select id from ids where name = 'r_a'), (select id from ids where name = 'r_b_m'));
    raise exception '(12) trocar os papéis devia ser recusado';
  exception when raise_exception then
    if sqlerrm like '(12)%' then raise; end if;
  end;
  perform public.merge_duplicate_repayment((select id from ids where name = 'r_b_m'), (select id from ids where name = 'r_a'));
end $$;
reset role;
do $$
begin
  if (select balance from public.friend_balances where user_id = '00000000-0000-0000-0000-00000000000a') <> 0
     or (select balance from public.friend_balances where user_id = '00000000-0000-0000-0000-00000000000b') <> 0 then
    raise exception '(12) os dois saldos deviam ficar a zero';
  end if;
  if (select count(*) from public.transactions where user_id = '00000000-0000-0000-0000-00000000000a' and type = 'income') <> 1
     or not exists (select 1 from public.transactions where id = (select id from ids where name = 'r_a_tx') and note = 'a Rita pagou') then
    raise exception '(12) o meu registo na conta devia ser o mesmo e um só';
  end if;
  if (select count(*) from public.transactions where user_id = '00000000-0000-0000-0000-00000000000b') <> 1 then
    raise exception '(12) a Rita devia ficar com um registo na conta';
  end if;
  if (select transaction_id from public.ledger_entries where id = (select id from ids where name = 'r_b_m')) is distinct from (select id from ids where name = 'r_a_tx') then
    raise exception '(12) o movimento aceite devia ficar ligado ao meu registo';
  end if;
  if (select status from public.ledger_entries where id = (select id from ids where name = 'r_a')) <> 'cancelled'
     or (select status from public.ledger_entries where id = (select id from ids where name = 'r_a_m')) <> 'cancelled'
     or (select status from public.ledger_entries where id = (select id from ids where name = 'r_b')) <> 'confirmed'
     or (select status from public.ledger_entries where id = (select id from ids where name = 'r_b_m')) <> 'confirmed' then
    raise exception '(12) estados errados depois de juntar';
  end if;
end $$;

-- (13) Só se juntam devoluções iguais.
set local role authenticated;
do $$
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  insert into ids values ('x_b', public.create_shared_entry('f0000000-0000-0000-0000-00000000000b', 'repaid_to_them', 5, null, '2026-12-21', null, 'cash', null, null));
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  insert into ids values ('x_a', public.create_shared_entry('f0000000-0000-0000-0000-00000000000a', 'repaid_to_me', 6, null, '2026-12-21', null, 'cash', null, null));
end $$;
reset role;
insert into ids select 'x_b_m', mirror_id from public.ledger_entries where id = (select id from ids where name = 'x_b');
set local role authenticated;
do $$
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  begin
    perform public.merge_duplicate_repayment((select id from ids where name = 'x_b_m'), (select id from ids where name = 'x_a'));
    raise exception '(13) valores diferentes deviam ser recusados';
  exception when raise_exception then
    if sqlerrm like '(13)%' then raise; end if;
  end;
end $$;

-- (14) Privilégios: nem anónimos nem as funções internas.
reset role;
do $$
begin
  if has_function_privilege('anon', 'public.cancel_pending_entry(uuid, uuid)', 'execute')
     or has_function_privilege('anon', 'public.retire_declined_entry(uuid, uuid)', 'execute')
     or has_function_privilege('anon', 'public.respond_cancel(uuid, boolean, uuid)', 'execute')
     or has_function_privilege('anon', 'public.merge_duplicate_repayment(uuid, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public._release_entry_transaction(uuid, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public._own_expense_category(uuid, uuid)', 'execute') then
    raise exception '(14) privilégios a mais';
  end if;
  if not has_function_privilege('authenticated', 'public.cancel_pending_entry(uuid, uuid)', 'execute')
     or not has_function_privilege('authenticated', 'public.merge_duplicate_repayment(uuid, uuid)', 'execute') then
    raise exception '(14) falta permissão a quem tem sessão';
  end if;
  raise notice 'cancel_keeps_purchase: tudo ok';
end $$;

rollback;
