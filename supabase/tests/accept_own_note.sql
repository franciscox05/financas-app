-- Testa a migração 20261222100000_accept_own_note.sql com um par de utilizadores ligados (A e B).
-- Correr contra uma BD descartável com todas as migrações aplicadas:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/accept_own_note.sql
-- Tudo dentro de uma transação que termina em rollback.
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
  ('f0000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Bruno', '00000000-0000-0000-0000-00000000000b', 'connected'),
  ('f0000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Ana', '00000000-0000-0000-0000-00000000000a', 'connected');
insert into public.accounts (id, user_id, name, type) values
  ('a0000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Banco A', 'cash'),
  ('a0000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Banco B', 'cash');
insert into public.categories (id, user_id, name, type, is_lending) values
  ('c0000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 'T Devoluções', 'income', true),
  ('c0000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', 'T Empréstimos', 'expense', true);

set local role authenticated;

do $$
declare
  v_theirs uuid;
  v_mine uuid;
  r record;
begin
  -- B devolve 5 € a A pelo banco, com a nota por omissão.
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  v_theirs := public.create_shared_entry(
    p_friend_id => 'f0000000-0000-0000-0000-00000000000b', p_kind => 'repaid_to_them', p_amount => 5,
    p_note => 'Devolução a Ana', p_occurred_on => '2026-12-22', p_due_on => null, p_settlement => 'bank',
    p_account_id => 'a0000000-0000-0000-0000-00000000000b', p_category_id => 'c0000000-0000-0000-0000-0000000000b1');

  -- A aceita e fica com o nome visto do seu lado, na conta-corrente e na conta.
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  select id into v_mine from public.ledger_entries where friend_id = 'f0000000-0000-0000-0000-00000000000a';
  perform public.respond_entry(v_mine, true, ' Devolução de Bruno ', 'bank',
    'a0000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-0000000000a2');
  select e.note, e.status, t.note as tx_note into r
    from public.ledger_entries e join public.transactions t on t.id = e.transaction_id where e.id = v_mine;
  if r.note <> 'Devolução de Bruno' or r.tx_note <> 'Devolução de Bruno' or r.status <> 'confirmed' then
    raise exception '(1) lado de quem aceita errado: %', r;
  end if;

  -- O lado de quem registou não muda.
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  select e.note, e.status, t.note as tx_note into r
    from public.ledger_entries e join public.transactions t on t.id = e.transaction_id where e.id = v_theirs;
  if r.note <> 'Devolução a Ana' or r.tx_note <> 'Devolução a Ana' or r.status <> 'confirmed' then
    raise exception '(2) o lado de quem registou mudou: %', r;
  end if;

  -- Sem nota, fica a do amigo.
  v_theirs := public.create_shared_entry(
    p_friend_id => 'f0000000-0000-0000-0000-00000000000b', p_kind => 'paid_for_them', p_amount => 3,
    p_note => 'Café', p_occurred_on => '2026-12-22', p_due_on => null, p_settlement => null,
    p_account_id => null, p_category_id => null);
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  select id into v_mine from public.ledger_entries
    where friend_id = 'f0000000-0000-0000-0000-00000000000a' and status = 'pending';
  perform public.respond_entry(v_mine, true, null, null, null, null);
  if (select note from public.ledger_entries where id = v_mine) <> 'Café' then
    raise exception '(3) a nota do amigo perdeu-se';
  end if;
  raise notice 'accept_own_note: tudo ok';
end $$;

rollback;
