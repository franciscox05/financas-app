-- Testa as migrações 20261222020000_transaction_category_type.sql e
-- 20261222030000_movements_search_time.sql. Correr contra uma BD descartável com todas as
-- migrações aplicadas:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/movements_and_types.sql
-- Tudo dentro de uma transação que termina em rollback; no fim aparece "tudo ok".
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
insert into public.accounts (id, user_id, name, type) values
  ('a0000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Conta à Ordem', 'cash'),
  ('a0000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a', 'Poupança', 'cash');
insert into public.categories (id, user_id, name, type, is_lending) values
  ('c0000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'T Alimentação', 'expense', false),
  ('c0000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 'T Salário', 'income', false),
  ('c0000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', 'T Dela', 'expense', false);

set local role authenticated;

do $$
declare v_tx uuid; r record; n int;
begin
  -- (1) Um ganho não pode ficar numa categoria de gastos, nem ao criar nem ao mudar.
  begin
    insert into public.transactions (user_id, account_id, category_id, amount, type, occurred_on, note)
    values ('00000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-0000000000a1', 900, 'income', '2026-12-01', 'Ordenado');
    raise exception '(1) devia recusar';
  exception when raise_exception then if sqlerrm like '(1)%' then raise; end if;
  end;
  insert into public.transactions (user_id, account_id, category_id, amount, type, occurred_on, note)
  values ('00000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-0000000000a2', 900, 'income', '2026-12-01', 'Ordenado')
  returning id into v_tx;
  begin
    update public.transactions set category_id = 'c0000000-0000-0000-0000-0000000000a1' where id = v_tx;
    raise exception '(1b) devia recusar';
  exception when raise_exception then if sqlerrm like '(1b)%' then raise; end if;
  end;
  -- Mudar o resto continua a funcionar.
  update public.transactions set note = 'Ordenado de dezembro', amount = 901 where id = v_tx;

  -- (2) Hora nas transferências: ordena o dia por ela.
  insert into public.transfers (user_id, from_account_id, to_account_id, amount, occurred_on, note, occurred_time)
  values ('00000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000c', 50, '2026-12-02', 'Mealheiro', '09:30');
  select * into r from public.movements where source = 'transfer';
  if r.occurred_time is distinct from '09:30'::time then raise exception '(2) a hora da transferência devia aparecer'; end if;
  if r.sort_at is distinct from ('2026-12-02 09:30'::timestamp at time zone 'Europe/Lisbon') then raise exception '(2) devia ordenar pela hora'; end if;

  -- (3) Pesquisa sem acentos nem maiúsculas, em nota, categoria e contas.
  insert into public.transactions (user_id, account_id, category_id, amount, type, occurred_on, note)
  values ('00000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-0000000000a1', 2, 'expense', '2026-12-03', 'Café da manhã');
  select count(*) into n from public.movements where search_text like '%cafe%manha%';
  if n <> 1 then raise exception '(3) "cafe" devia encontrar "Café"'; end if;
  select count(*) into n from public.movements where search_text like '%alimentacao%';
  if n <> 1 then raise exception '(3) devia encontrar pela categoria'; end if;
  select count(*) into n from public.movements where search_text like '%poupanca%';
  if n <> 1 then raise exception '(3) devia encontrar a transferência pela conta de destino'; end if;

  -- (4) A vista continua a mostrar só o que é do próprio.
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
  select count(*) into n from public.movements;
  if n <> 0 then raise exception '(4) outra pessoa não pode ver estes movimentos'; end if;
end $$;

reset role;
do $$ begin raise notice 'movements_and_types: tudo ok'; end $$;
rollback;
