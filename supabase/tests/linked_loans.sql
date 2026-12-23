-- Testa a migração 20261210000000_linked_loans.sql (auditoria 09/12/2026, A1 e M1) com um par
-- de utilizadores ligados: A (Francisco) e B (Tiago). Correr contra uma BD descartável com
-- todas as migrações aplicadas:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/linked_loans.sql
-- Tudo dentro de uma transação que termina em rollback. Cada passo que falha levanta uma
-- exceção com a explicação; no fim aparece "linked_loans: tudo ok".
begin;

-- Age como o utilizador p (auth.uid()) com o papel do cliente (authenticated).
create function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
end $$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');

-- Contactos ligados nos dois sentidos.
insert into public.friends (id, owner_id, name, linked_user_id, status) values
  ('f0000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Tiago', '00000000-0000-0000-0000-00000000000b', 'connected'),
  ('f0000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Francisco', '00000000-0000-0000-0000-00000000000a', 'connected');

insert into public.accounts (id, user_id, name, type) values
  ('a0000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Banco A', 'cash'),
  ('a0000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Banco B', 'cash');

insert into public.categories (id, user_id, name, type, is_lending) values
  ('c0000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'T Empréstimos', 'expense', true),
  ('c0000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 'T Devoluções', 'income', true),
  ('c0000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000000a', 'T Outros Ganhos', 'income', false),
  ('c0000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', 'T Empréstimos', 'expense', true),
  ('c0000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-00000000000b', 'T Devoluções', 'income', true),
  ('c0000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-00000000000b', 'T Outros Gastos', 'expense', false);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

set local role authenticated;

-- (1) A empresta 10 € a B ("Emprestei-lhe dinheiro"): o cliente cria o gasto de A em
-- Empréstimos e o movimento partilhado com p_is_loan.
do $$
declare v_tx uuid; v_own uuid;
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  insert into public.transactions (user_id, account_id, category_id, amount, type, occurred_on, note)
  values ('00000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a',
          'c0000000-0000-0000-0000-0000000000a1', 10, 'expense', '2026-12-09', 'Empréstimo')
  returning id into v_tx;
  v_own := public.create_shared_entry(
    p_friend_id => 'f0000000-0000-0000-0000-00000000000a', p_kind => 'paid_for_them', p_amount => 10,
    p_note => 'Empréstimo', p_occurred_on => '2026-12-09', p_due_on => null, p_settlement => null,
    p_account_id => null, p_category_id => null, p_transaction_id => v_tx, p_is_loan => true);
  insert into ids values ('lent_a', v_own);
  if not public.get_mirror_is_loan(v_own) then
    raise exception '(1) get_mirror_is_loan do lado de quem emprestou devia ser true';
  end if;
  if (select is_loan from public.ledger_entries where id = v_own) is distinct from false then
    raise exception '(1) a linha de quem emprestou (paid_for_them) não pode ter is_loan';
  end if;
end $$;

-- (2) O espelho de B: paid_for_me, is_loan, sem categoria, sem transação.
do $$
declare r public.ledger_entries%rowtype;
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  select * into r from public.ledger_entries
   where user_id = '00000000-0000-0000-0000-00000000000b' and status = 'pending';
  if r.kind <> 'paid_for_me' or not r.is_loan or r.category_id is not null or r.transaction_id is not null then
    raise exception '(2) espelho errado: kind=% is_loan=% category=% tx=%', r.kind, r.is_loan, r.category_id, r.transaction_id;
  end if;
  insert into ids values ('mirror_b', r.id);
end $$;

-- (3) B aceita e diz em que conta entrou o dinheiro: ganho em Devoluções (is_lending).
do $$
declare r public.ledger_entries%rowtype; t public.transactions%rowtype;
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  perform public.respond_entry((select id from ids where name = 'mirror_b'), true, null, null,
                               'a0000000-0000-0000-0000-00000000000b', null);
  select * into r from public.ledger_entries where id = (select id from ids where name = 'mirror_b');
  if r.status <> 'confirmed' or r.transaction_id is null then
    raise exception '(3) aceitar devia confirmar e criar a transação: status=% tx=%', r.status, r.transaction_id;
  end if;
  select * into t from public.transactions where id = r.transaction_id;
  if t.type <> 'income' or t.amount <> 10 or t.account_id <> 'a0000000-0000-0000-0000-00000000000b'
     or t.user_id <> '00000000-0000-0000-0000-00000000000b'
     or not (select is_lending from public.categories where id = t.category_id) then
    raise exception '(3) transação errada: type=% amount=% account=% category=%', t.type, t.amount, t.account_id, t.category_id;
  end if;
end $$;

-- (4) M1 ao criar: B devolve 10 € ("Devolvi-lhe") por banco numa categoria normal -> recusado.
do $$
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  begin
    perform public.create_shared_entry('f0000000-0000-0000-0000-00000000000b', 'repaid_to_them', 10, 'Devolução',
      '2026-12-10', null, 'bank', 'a0000000-0000-0000-0000-00000000000b', 'c0000000-0000-0000-0000-0000000000b3');
    raise exception '(4) devolução numa categoria normal devia ser recusada';
  exception when raise_exception then
    if sqlerrm not like 'A categoria tem de ser%' then raise; end if;
  end;
  -- Categoria de empréstimos mas do tipo errado (ganho numa saída de dinheiro) -> recusado.
  begin
    perform public.create_shared_entry('f0000000-0000-0000-0000-00000000000b', 'repaid_to_them', 10, 'Devolução',
      '2026-12-10', null, 'bank', 'a0000000-0000-0000-0000-00000000000b', 'c0000000-0000-0000-0000-0000000000b2');
    raise exception '(4) devolução numa categoria de empréstimos do tipo errado devia ser recusada';
  exception when raise_exception then
    if sqlerrm not like 'A categoria tem de ser%' then raise; end if;
  end;
end $$;

-- (5) B devolve na categoria certa (chamada à moda antiga, 9 argumentos posicionais).
do $$
declare v_own uuid; r public.ledger_entries%rowtype;
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  v_own := public.create_shared_entry('f0000000-0000-0000-0000-00000000000b', 'repaid_to_them', 10, 'Devolução',
    '2026-12-10', null, 'bank', 'a0000000-0000-0000-0000-00000000000b', 'c0000000-0000-0000-0000-0000000000b1');
  select * into r from public.ledger_entries where id = v_own;
  if r.transaction_id is null or r.is_loan then raise exception '(5) devolução sem transação ou marcada como empréstimo'; end if;
  insert into ids values ('repay_b', v_own), ('repay_a', r.mirror_id);
end $$;

-- (6) Consumo de B: o empréstimo é is_loan (owedPaymentSlices ignora-o) e nenhuma transação de
-- B está numa categoria de gasto normal -> os Gastos dele não sobem.
do $$
declare v numeric;
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  select coalesce(sum(t.amount), 0) into v from public.transactions t
    join public.categories c on c.id = t.category_id
   where t.user_id = '00000000-0000-0000-0000-00000000000b' and t.type = 'expense' and not c.is_lending;
  if v <> 0 then raise exception '(6) B tem % em gastos normais (devia ser 0)', v; end if;
  if exists (select 1 from public.ledger_entries
              where user_id = '00000000-0000-0000-0000-00000000000b' and kind = 'paid_for_me' and not is_loan) then
    raise exception '(6) B tem um "pagou por mim" sem is_loan: contava como consumo';
  end if;
  -- Saldo de B com A: 10 emprestados - 10 devolvidos = 0.
  select balance into v from public.friend_balances
   where user_id = '00000000-0000-0000-0000-00000000000b' and friend_id = 'f0000000-0000-0000-0000-00000000000b';
  if v <> 0 then raise exception '(6) saldo de B com A devia ser 0, deu %', v; end if;
end $$;

-- (7) M1 ao aceitar: A aceita a devolução numa categoria normal -> recusado; do tipo errado ->
-- recusado; em Devoluções -> aceite.
do $$
declare r public.ledger_entries%rowtype;
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  begin
    perform public.respond_entry((select id from ids where name = 'repay_a'), true, null, 'bank',
      'a0000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-0000000000a3');
    raise exception '(7) aceitar numa categoria normal devia ser recusado';
  exception when raise_exception then
    if sqlerrm not like 'A categoria tem de ser%' then raise; end if;
  end;
  begin
    perform public.respond_entry((select id from ids where name = 'repay_a'), true, null, 'bank',
      'a0000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-0000000000a1');
    raise exception '(7) aceitar numa categoria de empréstimos do tipo errado devia ser recusado';
  exception when raise_exception then
    if sqlerrm not like 'A categoria tem de ser%' then raise; end if;
  end;
  perform public.respond_entry((select id from ids where name = 'repay_a'), true, null, 'bank',
    'a0000000-0000-0000-0000-00000000000a', 'c0000000-0000-0000-0000-0000000000a2');
  select * into r from public.ledger_entries where id = (select id from ids where name = 'repay_a');
  if r.status <> 'confirmed' or r.transaction_id is null then raise exception '(7) devolução não ficou aceite'; end if;
  if (select category_id from public.transactions where id = r.transaction_id) <> 'c0000000-0000-0000-0000-0000000000a2' then
    raise exception '(7) transação da devolução de A na categoria errada';
  end if;
end $$;

-- (8) Gatilho (antes só em UPDATE): mudar a transação do empréstimo de B para uma categoria
-- normal é recusado; criar uma transação normal (sem ligação) continua a funcionar.
do $$
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  begin
    update public.transactions set category_id = 'c0000000-0000-0000-0000-0000000000b3'
     where id = (select transaction_id from public.ledger_entries where id = (select id from ids where name = 'mirror_b'));
    raise exception '(8) mudar a categoria do empréstimo recebido para uma normal devia ser recusado';
  exception when raise_exception then
    if sqlerrm not like 'Esta transação é um pagamento%' then raise; end if;
  end;
  insert into public.transactions (user_id, account_id, category_id, amount, type, occurred_on, note)
  values ('00000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-00000000000b',
          'c0000000-0000-0000-0000-0000000000b3', 3, 'expense', '2026-12-10', 'Café');
end $$;

-- (9) "Emprestou-me dinheiro" com amigo ligado: B pede 20 € a A. A linha de B é paid_for_me +
-- is_loan (com o ganho dele em Devoluções); a de A é paid_for_them e, ao aceitar, A indica a
-- conta de onde saiu o dinheiro: gasto em Empréstimos.
do $$
declare v_tx uuid; v_own uuid; v_mirror uuid; r public.ledger_entries%rowtype; t public.transactions%rowtype;
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  insert into public.transactions (user_id, account_id, category_id, amount, type, occurred_on, note)
  values ('00000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-00000000000b',
          'c0000000-0000-0000-0000-0000000000b2', 20, 'income', '2026-12-10', 'Empréstimo')
  returning id into v_tx;
  v_own := public.create_shared_entry('f0000000-0000-0000-0000-00000000000b', 'paid_for_me', 20, null,
    '2026-12-10', null, null, null, null, v_tx, true);
  select * into r from public.ledger_entries where id = v_own;
  if not r.is_loan then raise exception '(9) a linha de quem pediu emprestado devia ter is_loan'; end if;
  v_mirror := r.mirror_id;

  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  if not public.get_mirror_is_loan(v_mirror) then raise exception '(9) get_mirror_is_loan devia ser true'; end if;
  perform public.respond_entry(v_mirror, true, null, null, 'a0000000-0000-0000-0000-00000000000a', null);
  select * into r from public.ledger_entries where id = v_mirror;
  select * into t from public.transactions where id = r.transaction_id;
  if r.status <> 'confirmed' or t.type is distinct from 'expense' or t.amount <> 20
     or not (select is_lending from public.categories where id = t.category_id) then
    raise exception '(9) A devia ter um gasto de 20 em Empréstimos: status=% type=% amount=%', r.status, t.type, t.amount;
  end if;
end $$;

-- (10) Compatibilidade: um cliente antigo aceita um empréstimo sem conta -> aceite, sem transação.
-- Um "Paguei uma compra dele" (sem p_is_loan, 10 argumentos com nome) continua sem is_loan.
do $$
declare v_own uuid; v_mirror uuid; r public.ledger_entries%rowtype;
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  v_own := public.create_shared_entry(
    p_friend_id => 'f0000000-0000-0000-0000-00000000000a', p_kind => 'paid_for_them', p_amount => 5,
    p_note => 'Bilhete', p_occurred_on => '2026-12-10', p_due_on => null, p_settlement => null,
    p_account_id => null, p_category_id => null, p_transaction_id => null);
  select mirror_id into v_mirror from public.ledger_entries where id = v_own;
  v_own := public.create_shared_entry('f0000000-0000-0000-0000-00000000000a', 'paid_for_them', 7, null,
    '2026-12-10', null, null, null, null, null, true);

  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  select * into r from public.ledger_entries where id = v_mirror;
  if r.is_loan then raise exception '(10) uma compra paga não é empréstimo'; end if;
  -- v_own é de A; B só vê a sua linha (RLS): procura-a pelo valor.
  select * into r from public.ledger_entries
   where user_id = '00000000-0000-0000-0000-00000000000b' and amount = 7 and status = 'pending';
  perform public.respond_entry(r.id, true, null, null, null, null);
  select * into r from public.ledger_entries where id = r.id;
  if r.status <> 'confirmed' or r.transaction_id is not null then
    raise exception '(10) aceitar sem conta devia confirmar sem transação: status=% tx=%', r.status, r.transaction_id;
  end if;
end $$;

-- (11) p_is_loan só vale em paid_*.
do $$
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  begin
    perform public.create_shared_entry('f0000000-0000-0000-0000-00000000000a', 'repaid_to_me', 1, null,
      '2026-12-10', null, 'offset', null, null, null, true);
    raise exception '(11) p_is_loan numa devolução devia ser recusado';
  exception when raise_exception then
    if sqlerrm <> 'Operação não permitida.' then raise; end if;
  end;
end $$;

-- (12) anon não executa as funções novas.
reset role;
do $$
begin
  if has_function_privilege('anon', 'public.get_mirror_is_loan(uuid)', 'execute')
     or has_function_privilege('anon', 'public.create_shared_entry(uuid, text, numeric, text, date, date, text, uuid, uuid, uuid, boolean, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public._check_bank_choice(uuid, uuid, uuid, text)', 'execute') then
    raise exception '(12) privilégios a mais';
  end if;
  raise notice 'linked_loans: tudo ok';
end $$;

rollback;
