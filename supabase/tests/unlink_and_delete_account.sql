-- Testa 20261222050000_unlink_friend.sql e 20261222060000_delete_my_account.sql. Correr contra uma BD
-- descartável com todas as migrações aplicadas:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/unlink_and_delete_account.sql
-- Tudo dentro de uma transação que termina em rollback; no fim aparece "tudo ok".
begin;

create function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
end $$;
create function pg_temp.saldo(p_friend uuid) returns numeric language sql as $$
  select coalesce((select balance from public.friend_balances where friend_id = p_friend), 0)
$$;
grant execute on function pg_temp.as_user(uuid), pg_temp.saldo(uuid) to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.local');
insert into public.friends (id, owner_id, name, linked_user_id, status) values
  ('f0000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Rita', '00000000-0000-0000-0000-00000000000b', 'connected'),
  ('f0000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Sofia', '00000000-0000-0000-0000-00000000000a', 'connected'),
  ('f0000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a', 'Carla', '00000000-0000-0000-0000-00000000000c', 'connected'),
  ('f0000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000c', 'Sofia', '00000000-0000-0000-0000-00000000000a', 'connected');
insert into public.accounts (id, user_id, name, type) values
  ('a0000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Banco A', 'cash');
insert into public.categories (id, user_id, name, type, is_lending) values
  ('c0000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'T Empréstimos', 'expense', true);
insert into public.transactions (id, user_id, account_id, category_id, amount, type, occurred_on, note) values
  ('70000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a',
   'c0000000-0000-0000-0000-0000000000a1', 15, 'expense', '2026-12-20', 'Sushi');
-- Movimento antigo, de antes de estarem ligadas.
insert into public.ledger_entries (user_id, friend_id, kind, amount) values
  ('00000000-0000-0000-0000-00000000000a', 'f0000000-0000-0000-0000-00000000000a', 'paid_for_them', 50);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
set local role authenticated;

-- (1) Saldo anterior recusado: a dívida de 50 € continua a ser 50 €.
do $$
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  perform public.share_opening_balance('f0000000-0000-0000-0000-00000000000a');
  if pg_temp.saldo('f0000000-0000-0000-0000-00000000000a') <> 50 then raise exception '(1) por responder devia ser 50'; end if;
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  perform public.respond_entry((select id from public.ledger_entries where is_opening), false, 'não', null, null, null);
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  if pg_temp.saldo('f0000000-0000-0000-0000-00000000000a') <> 50 then raise exception '(1) recusado devia continuar 50'; end if;
end $$;

-- Movimentos em todos os estados: A cria 15 € (com transação, por responder) e 8 € (aceite, com
-- anulação pedida por A); B cria 4 € (por responder).
do $$
declare v uuid;
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  insert into ids select 'pendente', public.create_shared_entry('f0000000-0000-0000-0000-00000000000a', 'paid_for_them', 15, 'Sushi', '2026-12-20',
    null, null, null, null, '70000000-0000-0000-0000-000000000001', false);
  insert into ids select 'anular', public.create_shared_entry('f0000000-0000-0000-0000-00000000000a', 'paid_for_them', 8, 'Táxi', '2026-12-20',
    null, null, null, null, null, false);
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  perform public.respond_entry((select id from public.ledger_entries where note = 'Táxi'), true, null, null, null, null);
  perform public.create_shared_entry('f0000000-0000-0000-0000-00000000000b', 'paid_for_them', 4, 'Café', '2026-12-20',
    null, null, null, null, null, false);
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  perform public.request_cancel((select id from ids where name = 'anular'));
end $$;

-- (2) Só se desliga um contacto meu que esteja ligado.
do $$
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  begin
    perform public.unlink_friend('f0000000-0000-0000-0000-00000000000a');
    raise exception '(2) desligar o contacto de outra pessoa devia falhar';
  exception when raise_exception then
    if sqlerrm not like 'Este amigo não está ligado%' then raise; end if;
  end;
end $$;

-- (3) Desligar: cada lado fica com o que era seu e sem par.
do $$
declare r record;
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  perform public.unlink_friend('f0000000-0000-0000-0000-00000000000a');

  if exists (select 1 from public.friends where id = 'f0000000-0000-0000-0000-00000000000a' and (status <> 'local' or linked_user_id is not null)) then
    raise exception '(3) o contacto de A devia voltar a local';
  end if;
  if exists (select 1 from public.ledger_entries where friend_id = 'f0000000-0000-0000-0000-00000000000a' and mirror_id is not null) then
    raise exception '(3) não podia ficar nenhum par do lado de A';
  end if;
  select * into r from public.ledger_entries where id = (select id from ids where name = 'pendente');
  if r.status <> 'confirmed' or r.transaction_id is null then raise exception '(3) os 15 € por responder deviam ficar meus, com a transação'; end if;
  if (select status from public.ledger_entries where id = (select id from ids where name = 'anular')) <> 'confirmed' then
    raise exception '(3) a anulação sem resposta não vale';
  end if;
  if (select status from public.ledger_entries where friend_id = 'f0000000-0000-0000-0000-00000000000a' and note = 'Café') <> 'cancelled' then
    raise exception '(3) o que a Rita criou e A não aceitou devia ficar cancelado';
  end if;
  if pg_temp.saldo('f0000000-0000-0000-0000-00000000000a') <> 73 then
    raise exception '(3) saldo de A: esperado 73, obtido %', pg_temp.saldo('f0000000-0000-0000-0000-00000000000a');
  end if;
  if not exists (select 1 from public.transactions where id = '70000000-0000-0000-0000-000000000001') then raise exception '(3) a compra tinha de ficar'; end if;

  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  if exists (select 1 from public.friends where id = 'f0000000-0000-0000-0000-00000000000b' and status <> 'local') then raise exception '(3) o contacto de B devia voltar a local'; end if;
  if pg_temp.saldo('f0000000-0000-0000-0000-00000000000b') <> -4 then -- +4 do café dela, -8 do táxi
    raise exception '(3) saldo de B: esperado -4, obtido %', pg_temp.saldo('f0000000-0000-0000-0000-00000000000b');
  end if;
end $$;

-- (4) A outra ligação de A não mexeu, e o movimento passou a poder apagar-se como qualquer outro.
do $$
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  if (select status from public.friends where id = 'f0000000-0000-0000-0000-00000000000c') <> 'connected' then raise exception '(4) a Carla devia continuar ligada'; end if;
  delete from public.ledger_entries where id = (select id from ids where name = 'anular');
  if exists (select 1 from public.ledger_entries where id = (select id from ids where name = 'anular')) then raise exception '(4) devia dar para apagar'; end if;
end $$;

-- (5) A Carla apaga a conta: o contacto e o movimento de A ficam.
do $$
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  perform public.create_shared_entry('f0000000-0000-0000-0000-00000000000c', 'paid_for_them', 20, 'Cinema', '2026-12-20', null, null, null, null, null, false);
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
  perform public.delete_my_account();
end $$;
reset role;
do $$
begin
  if exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000000c') then raise exception '(5) a conta devia ter saído'; end if;
  if exists (select 1 from public.friends where owner_id = '00000000-0000-0000-0000-00000000000c')
     or exists (select 1 from public.ledger_entries where user_id = '00000000-0000-0000-0000-00000000000c')
     or exists (select 1 from public.categories where user_id = '00000000-0000-0000-0000-00000000000c')
     or exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000c') then
    raise exception '(5) ficaram dados da conta apagada';
  end if;
  if (select status || coalesce(linked_user_id::text, '') from public.friends where id = 'f0000000-0000-0000-0000-00000000000c') <> 'local' then
    raise exception '(5) o contacto de A devia voltar a local';
  end if;
  if (select balance from public.friend_balances where friend_id = 'f0000000-0000-0000-0000-00000000000c') <> 20 then
    raise exception '(5) A devia ficar com os 20 € a receber';
  end if;
  if not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000000a') then raise exception '(5) a conta de A não podia sair'; end if;
end $$;

-- (6) Conta também usada noutra app do mesmo projeto: recusa e não apaga nada.
create schema outra_app;
create table outra_app.coisas (id int, user_id uuid references auth.users (id) on delete cascade);
insert into outra_app.coisas values (1, '00000000-0000-0000-0000-00000000000a');
set local role authenticated;
do $$
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  begin
    perform public.delete_my_account();
    raise exception '(6) devia recusar';
  exception when raise_exception then
    if sqlerrm not like 'Esta conta também é usada noutra app%' then raise; end if;
  end;
end $$;
reset role;
do $$
begin
  if not exists (select 1 from outra_app.coisas) or not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000000a') then
    raise exception '(6) não podia apagar nada';
  end if;
end $$;

-- (7) Saldo anterior aceite, ligação desfeita e refeita, e um segundo saldo anterior recusado: os
-- movimentos do primeiro não voltam a contar.
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000d1'), ('00000000-0000-0000-0000-0000000000d2');
insert into public.friends (id, owner_id, name, status, linked_user_id) values
  ('f0000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'D2', 'connected', '00000000-0000-0000-0000-0000000000d2'),
  ('f0000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d2', 'D1', 'connected', '00000000-0000-0000-0000-0000000000d1');
insert into public.ledger_entries (user_id, friend_id, kind, amount) values
  ('00000000-0000-0000-0000-0000000000d1', 'f0000000-0000-0000-0000-0000000000d1', 'paid_for_them', 30);
set local role authenticated;
do $$
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
  perform public.share_opening_balance('f0000000-0000-0000-0000-0000000000d1');
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000d2');
  perform public.respond_entry((select id from public.ledger_entries where is_opening), true, null, null, null, null);
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
  perform public.unlink_friend('f0000000-0000-0000-0000-0000000000d1');
  if pg_temp.saldo('f0000000-0000-0000-0000-0000000000d1') <> 30 then raise exception '(7) desligado devia ser 30'; end if;
end $$;
reset role;
update public.friends set status = 'connected', linked_user_id = '00000000-0000-0000-0000-0000000000d2' where id = 'f0000000-0000-0000-0000-0000000000d1';
update public.friends set status = 'connected', linked_user_id = '00000000-0000-0000-0000-0000000000d1' where id = 'f0000000-0000-0000-0000-0000000000d2';
set local role authenticated;
do $$
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
  perform public.share_opening_balance('f0000000-0000-0000-0000-0000000000d1');
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000d2');
  perform public.respond_entry((select id from public.ledger_entries where is_opening and status = 'pending'), false, null, null, null, null);
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
  if pg_temp.saldo('f0000000-0000-0000-0000-0000000000d1') <> 30 then
    raise exception '(7) segundo saldo recusado devia continuar 30, está %', pg_temp.saldo('f0000000-0000-0000-0000-0000000000d1');
  end if;
end $$;

-- (8) Um valor que não é número, ou uma data sem fim, não entra do lado de ninguém.
do $$
declare v text;
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
  begin
    perform public.create_shared_entry('f0000000-0000-0000-0000-0000000000d1', 'repaid_to_me', 'NaN', 'x', '2026-12-23', null, 'cash', null, null);
    v := 'entrou';
  exception when check_violation then v := 'recusado';
  end;
  if v <> 'recusado' then raise exception '(8) NaN devia ser recusado'; end if;
  begin
    perform public.create_shared_entry('f0000000-0000-0000-0000-0000000000d1', 'repaid_to_me', 5, 'x', 'infinity', null, 'cash', null, null);
    v := 'entrou';
  exception when check_violation then v := 'recusado';
  end;
  if v <> 'recusado' then raise exception '(8) data infinita devia ser recusada'; end if;
  perform public.unlink_friend('f0000000-0000-0000-0000-0000000000d1');
end $$;
reset role;

-- (9) Sem sessão não se chama nenhuma das duas.
do $$
begin
  if has_function_privilege('anon', 'public.unlink_friend(uuid)', 'execute')
     or has_function_privilege('anon', 'public.delete_my_account()', 'execute') then
    raise exception '(7) anon não pode ter acesso';
  end if;
end $$;

select 'tudo ok';
rollback;
