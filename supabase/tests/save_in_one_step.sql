-- Testa a migração 20261222110000_save_in_one_step.sql: cada ação grava tudo ou nada, e o mesmo pedido
-- repetido não grava a dobrar.
-- Correr contra uma BD descartável com todas as migrações aplicadas:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/save_in_one_step.sql
-- Tudo dentro de uma transação que termina em rollback.
begin;

create function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
end $$;
-- Uma linha de texto por movimento de conta: "tipo valor categoria nota".
create function pg_temp.money() returns text language sql as $$
  select coalesce(string_agg(concat_ws(' ', t.type, t.amount::numeric(12,2), c.name, t.note), ' | ' order by t.created_at), '')
    from public.transactions t join public.categories c on c.id = t.category_id where t.user_id = auth.uid();
$$;
create function pg_temp.debts(p_friend uuid) returns text language sql as $$
  select coalesce(string_agg(concat_ws(' ', kind, amount::numeric(12,2), status,
           case when is_forgiveness then 'perdão' end, case when is_loan then 'empréstimo' end,
           case when target_entry_id is not null then 'escolhida' end,
           case when transaction_id is not null then 'conta' end), ' | ' order by created_at), '')
    from public.ledger_entries where friend_id = p_friend and user_id = auth.uid();
$$;
create function pg_temp.same(p_what text, p_got text, p_expected text) returns void language plpgsql as $$
begin
  if p_got is distinct from p_expected then
    raise exception E'%\n  esperado: %\n  obtido:   %', p_what, p_expected, p_got;
  end if;
end $$;
-- Corre um comando que tem de falhar; devolve a mensagem.
create function pg_temp.fails(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'não falhou';
exception when others then
  return sqlerrm;
end $$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local');
insert into public.friends (id, owner_id, name, linked_user_id, status) values
  ('f0000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'Bruno', '00000000-0000-0000-0000-00000000000b', 'connected'),
  ('f0000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'Ana', '00000000-0000-0000-0000-00000000000a', 'connected');
insert into public.friends (id, owner_id, name) values
  ('f0000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'João'),
  ('f0000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 'Rui'),
  ('f0000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000000a', 'Eva');
insert into public.accounts (id, user_id, name, type) values
  ('a0000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'Banco', 'cash'),
  ('a0000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 'Carteira', 'cash');
insert into public.categories (id, user_id, name, type, is_lending) values
  ('c0000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'Emprestei', 'expense', true),
  ('c0000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 'Devolvido', 'income', true),
  ('c0000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000000a', 'Comida', 'expense', false),
  ('c0000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-00000000000a', 'Prenda', 'income', false);

set local role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');

do $$
declare
  joao uuid := 'f0000000-0000-0000-0000-0000000000a1';
  rui uuid := 'f0000000-0000-0000-0000-0000000000a2';
  eva uuid := 'f0000000-0000-0000-0000-0000000000a3';
  bruno uuid := 'f0000000-0000-0000-0000-00000000000a';
  banco uuid := 'a0000000-0000-0000-0000-0000000000a1';
  carteira uuid := 'a0000000-0000-0000-0000-0000000000a2';
  emprestei uuid := 'c0000000-0000-0000-0000-0000000000a1';
  devolvido uuid := 'c0000000-0000-0000-0000-0000000000a2';
  comida uuid := 'c0000000-0000-0000-0000-0000000000a3';
  prenda uuid := 'c0000000-0000-0000-0000-0000000000a4';
  v_id uuid;
  v_old uuid;
  v_group uuid := gen_random_uuid();
  v_rec uuid;
  v_text text;
begin
  -- 1. Empréstimo: o dinheiro sai da conta e a dívida fica ligada a ele.
  v_id := gen_random_uuid();
  perform public.save_friend_entry(p_id => v_id, p_friend_id => joao, p_kind => 'paid_for_them', p_amount => 30,
    p_note => ' almoço ', p_occurred_on => '2026-12-10', p_account_id => banco, p_category_id => emprestei);
  perform pg_temp.same('(1) conta', pg_temp.money(), 'expense 30.00 Emprestei almoço');
  perform pg_temp.same('(1) dívida', pg_temp.debts(joao), 'paid_for_them 30.00 confirmed conta');

  -- 2. O mesmo pedido outra vez: recusado, sem gravar nada.
  v_text := pg_temp.fails(format('select public.save_friend_entry(p_id => %L, p_friend_id => %L, p_kind => ''paid_for_them'', p_amount => 30, p_note => ''almoço'', p_occurred_on => ''2026-12-10'', p_account_id => %L, p_category_id => %L)', v_id, joao, banco, emprestei));
  perform pg_temp.same('(2) mensagem', v_text, 'Isto já tinha ficado registado.');
  perform pg_temp.same('(2) conta', pg_temp.money(), 'expense 30.00 Emprestei almoço');

  -- 3. Se um passo falha, não fica nada: a dívida escolhida não existe.
  v_text := pg_temp.fails(format('select public.save_friend_entry(p_id => gen_random_uuid(), p_friend_id => %L, p_kind => ''repaid_to_me'', p_amount => 5, p_note => ''x'', p_occurred_on => ''2026-12-11'', p_settlement => ''bank'', p_account_id => %L, p_category_id => %L, p_target_id => gen_random_uuid())', joao, banco, devolvido));
  perform pg_temp.same('(3) mensagem', v_text, 'Dívida inválida para este pagamento.');
  perform pg_temp.same('(3) conta', pg_temp.money(), 'expense 30.00 Emprestei almoço');

  -- 4. Devolveu a mais e ficou como oferta.
  perform public.save_friend_entry(p_id => gen_random_uuid(), p_friend_id => joao, p_kind => 'repaid_to_me', p_amount => 30,
    p_note => 'devolução', p_occurred_on => '2026-12-12', p_settlement => 'bank', p_account_id => banco,
    p_category_id => devolvido, p_target_id => v_id,
    p_gift => jsonb_build_object('amount', 2.5, 'category_id', prenda, 'note', 'troco'));
  perform pg_temp.same('(4) conta', pg_temp.money(), 'expense 30.00 Emprestei almoço | income 30.00 Devolvido devolução | income 2.50 Prenda troco');
  perform pg_temp.same('(4) dívidas', pg_temp.debts(joao), 'paid_for_them 30.00 confirmed conta | repaid_to_me 30.00 confirmed escolhida conta');

  -- 5. Devolveu a menos e o resto ficou perdoado: primeiro a devolução, depois o perdão.
  perform public.save_friend_entry(p_id => gen_random_uuid(), p_friend_id => rui, p_kind => 'paid_for_them', p_amount => 20,
    p_note => 'bilhete', p_occurred_on => '2026-12-10');
  perform public.save_friend_entry(p_id => gen_random_uuid(), p_friend_id => rui, p_kind => 'repaid_to_me', p_amount => 15,
    p_note => 'devolução', p_occurred_on => '2026-12-12', p_settlement => 'cash',
    p_forgive => jsonb_build_object('amount', 5, 'note', 'resto'));
  perform pg_temp.same('(5) dívidas', pg_temp.debts(rui), 'paid_for_them 20.00 confirmed | repaid_to_me 15.00 confirmed | repaid_to_me 5.00 confirmed perdão');

  -- 6. "Pagou por mim": sem conta, com a categoria do meu gasto. "Emprestou-me": entra na conta.
  perform public.save_friend_entry(p_id => gen_random_uuid(), p_friend_id => eva, p_kind => 'paid_for_me', p_amount => 8,
    p_note => 'jantar', p_occurred_on => '2026-12-10', p_spending_category_id => comida);
  perform public.save_friend_entry(p_id => gen_random_uuid(), p_friend_id => eva, p_kind => 'paid_for_me', p_amount => 100,
    p_note => 'emprestou', p_occurred_on => '2026-12-11', p_is_loan => true, p_account_id => carteira, p_category_id => devolvido);
  perform pg_temp.same('(6) dívidas', pg_temp.debts(eva), 'paid_for_me 8.00 confirmed | paid_for_me 100.00 confirmed empréstimo conta');
  if (select count(*) from public.ledger_entries where friend_id = eva and category_id = comida) <> 1 then
    raise exception '(6) a categoria do gasto não ficou no movimento certo';
  end if;

  -- 7. O que não faz sentido é recusado.
  perform pg_temp.same('(7) sem nota', pg_temp.fails(format('select public.save_friend_entry(gen_random_uuid(), %L, ''paid_for_them'', 5, ''  '', ''2026-12-10'')', joao)), 'Escreve uma nota: é o nome com que o movimento fica.');
  perform pg_temp.same('(7) conta numa compra que não paguei', pg_temp.fails(format('select public.save_friend_entry(gen_random_uuid(), %L, ''paid_for_me'', 5, ''x'', ''2026-12-10'', p_account_id => %L, p_category_id => %L)', joao, banco, devolvido)), 'Operação não permitida.');
  perform pg_temp.same('(7) banco sem conta', pg_temp.fails(format('select public.save_friend_entry(gen_random_uuid(), %L, ''repaid_to_me'', 5, ''x'', ''2026-12-10'', p_settlement => ''bank'')', joao)), 'Escolhe a conta e a categoria.');

  -- 8. Apagar: leva o dinheiro da conta, ou fica como gasto meu.
  select id into v_id from public.ledger_entries where friend_id = eva and is_loan;
  perform public.delete_friend_entry(v_id);
  perform public.delete_friend_entry(v_id); -- já não existe: não falha
  if exists (select 1 from public.transactions where note = 'emprestou') then raise exception '(8) a transação ficou'; end if;
  v_id := gen_random_uuid();
  perform public.save_friend_entry(p_id => v_id, p_friend_id => eva, p_kind => 'paid_for_them', p_amount => 7,
    p_note => 'pizza', p_occurred_on => '2026-12-13', p_account_id => banco, p_category_id => emprestei);
  perform public.delete_friend_entry(v_id, comida);
  if (select category_id from public.transactions where note = 'pizza') is distinct from comida then
    raise exception '(8) devia ficar como gasto meu';
  end if;

  -- 9. Uma compra com várias pessoas fica quando se apaga a parte de uma.
  insert into public.transactions (id, user_id, account_id, category_id, amount, type, occurred_on, note)
  values ('10000000-0000-0000-0000-000000000001', auth.uid(), banco, comida, 60, 'expense', '2026-12-14', 'antigo');
  insert into public.ledger_entries (id, user_id, friend_id, kind, amount, note, occurred_on, transaction_id) values
    ('20000000-0000-0000-0000-000000000001', auth.uid(), joao, 'paid_for_them', 20, 'antigo', '2026-12-14', '10000000-0000-0000-0000-000000000001'),
    ('20000000-0000-0000-0000-000000000002', auth.uid(), rui, 'paid_for_them', 20, 'antigo', '2026-12-14', '10000000-0000-0000-0000-000000000001');
  perform public.delete_friend_entry('20000000-0000-0000-0000-000000000001');
  if not exists (select 1 from public.transactions where id = '10000000-0000-0000-0000-000000000001') then
    raise exception '(9) a compra de todos desapareceu';
  end if;

  -- 10. Registo dividido: um pedido novo repetido não cria outro.
  perform public.save_transaction_parts(v_group, 'expense', banco, '2026-12-15', null, 25, '[]',
    jsonb_build_array(jsonb_build_object('amount', 15, 'category_id', comida, 'note', 'fruta'),
                      jsonb_build_object('amount', 10, 'category_id', emprestei, 'note', 'pão', 'friend_id', joao)),
    '{}', '{}', 'compras');
  v_text := pg_temp.fails(format('select public.save_transaction_parts(%L, ''expense'', %L, ''2026-12-15'', null, 25, ''[]'', ''[{"amount": 25, "category_id": "%s", "note": "x"}, {"amount": 0, "category_id": "%s", "note": "y"}]'', ''{}'', ''{}'', ''compras'')', v_group, banco, comida, comida));
  perform pg_temp.same('(10) mensagem', v_text, 'Isto já tinha ficado registado.');

  -- 11. Mudar a conta, a data e a hora do registo dividido muda todas as partes e a ficha do amigo.
  perform public.save_transaction_parts(v_group, 'expense', carteira, '2026-12-16', '10:30', 25, '[]', '[]',
    array(select id from public.transactions where group_id = v_group), '{}', 'compras');
  if (select count(*) from public.transactions where group_id = v_group and account_id = carteira
        and occurred_on = '2026-12-16' and occurred_time = '10:30') <> 2 then
    raise exception '(11) as partes não ficaram todas iguais';
  end if;
  if (select occurred_on from public.ledger_entries where note = 'pão') <> '2026-12-16' then
    raise exception '(11) a data na ficha do amigo não acompanhou';
  end if;

  -- 11b. Gravar com uma lista de partes desatualizada (faltam partes que lá estão): recusado.
  perform pg_temp.same('(11b) partes em falta', pg_temp.fails(format('select public.save_transaction_parts(%L, ''expense'', %L, ''2026-12-16'', null, 25, ''[]'', ''[{"amount": 10, "category_id": "%s", "note": "x"}]'', array(select id from public.transactions where group_id = %L and note = ''fruta''), ''{}'', ''compras'')', v_group, carteira, comida, v_group)),
    'Este registo mudou entretanto. Fecha e abre outra vez.');

  -- 12. Recorrente: lança uma vez por mês, com o valor corrigido e o nome da categoria se não tem nota.
  insert into public.recurring_transactions (user_id, account_id, category_id, amount, type, day_of_month)
  values (auth.uid(), banco, comida, 40, 'expense', 31) returning id into v_rec;
  v_id := public.launch_recurring(v_rec, '2026-12-01', '2026-12-31', 41.2);
  perform pg_temp.same('(12) movimento', (select concat_ws(' ', amount::numeric(12,2), note, occurred_on) from public.transactions where id = v_id), '41.20 Comida 2026-12-31');
  if public.launch_recurring(v_rec, '2026-12-01', '2026-12-31', 41.2) is not null then
    raise exception '(12) lançou duas vezes';
  end if;

  -- 13. Amigo ligado: empréstimo da conta, partilhado, à espera de resposta.
  v_id := gen_random_uuid();
  perform public.save_friend_entry(p_id => v_id, p_friend_id => bruno, p_kind => 'paid_for_them', p_amount => 50,
    p_note => 'empréstimo', p_occurred_on => '2026-12-17', p_is_loan => true, p_account_id => banco, p_category_id => emprestei);
  perform pg_temp.same('(13) meu lado', pg_temp.debts(bruno), 'paid_for_them 50.00 pending conta');
  perform pg_temp.same('(13) repetido', pg_temp.fails(format('select public.save_friend_entry(%L, %L, ''paid_for_them'', 50, ''empréstimo'', ''2026-12-17'')', v_id, bruno)), 'Isto já tinha ficado registado.');
  perform pg_temp.same('(13) não se apaga à força', pg_temp.fails(format('select public.delete_friend_entry(%L)', v_id)), 'Este movimento é partilhado: usa os botões do movimento.');
  v_old := v_id;
end $$;

-- 14. O outro lado vê o empréstimo e contesta-o; o corrigido substitui-o.
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$
declare v_mine uuid;
begin
  perform pg_temp.same('(14) lado do amigo', pg_temp.debts('f0000000-0000-0000-0000-00000000000b'), 'paid_for_me 50.00 pending empréstimo');
  select id into v_mine from public.ledger_entries where friend_id = 'f0000000-0000-0000-0000-00000000000b';
  perform public.respond_entry(v_mine, false, 'foram 45', null, null, null);
  perform pg_temp.same('(14) amigo de outra pessoa', pg_temp.fails('select public.save_friend_entry(gen_random_uuid(), ''f0000000-0000-0000-0000-0000000000a1'', ''paid_for_them'', 5, ''x'', ''2026-12-10'')'), 'Amigo não encontrado.');
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$
declare
  bruno uuid := 'f0000000-0000-0000-0000-00000000000a';
  v_debt uuid := gen_random_uuid();
  v_shared_part uuid[];
  v_group uuid := gen_random_uuid();
begin
  perform public.save_friend_entry(p_id => v_debt, p_friend_id => bruno, p_kind => 'paid_for_them', p_amount => 45,
    p_note => 'empréstimo', p_occurred_on => '2026-12-17', p_is_loan => true,
    p_account_id => 'a0000000-0000-0000-0000-0000000000a1', p_category_id => 'c0000000-0000-0000-0000-0000000000a1',
    p_replaces => (select id from public.ledger_entries where friend_id = bruno and status = 'declined'));
  perform pg_temp.same('(14) substituído', pg_temp.debts(bruno), 'paid_for_them 50.00 cancelled | paid_for_them 45.00 pending conta');
  if (select count(*) from public.transactions where note = 'empréstimo') <> 1 then
    raise exception '(14) o dinheiro do contestado ficou na conta';
  end if;

  -- 15. Devolução parcial de uma dívida escolhida, com o resto perdoado: as marcas passam aos dois lados.
  perform public.save_friend_entry(p_id => gen_random_uuid(), p_friend_id => bruno, p_kind => 'repaid_to_me', p_amount => 40,
    p_note => 'devolução', p_occurred_on => '2026-12-18', p_settlement => 'bank',
    p_account_id => 'a0000000-0000-0000-0000-0000000000a1', p_category_id => 'c0000000-0000-0000-0000-0000000000a2',
    p_target_id => v_debt, p_forgive => jsonb_build_object('amount', 5, 'note', 'resto', 'target_id', v_debt));
  perform pg_temp.same('(15) meu lado', pg_temp.debts(bruno),
    'paid_for_them 50.00 cancelled | paid_for_them 45.00 pending conta | repaid_to_me 40.00 pending escolhida conta | repaid_to_me 5.00 pending perdão escolhida');

  -- 16. Parte de um amigo ligado: a conta muda-se, a data não.
  perform public.save_transaction_parts(v_group, 'expense', 'a0000000-0000-0000-0000-0000000000a1', '2026-12-19', null, 12, '[]',
    '[{"amount": 7, "category_id": "c0000000-0000-0000-0000-0000000000a3", "note": "minha"},
      {"amount": 5, "category_id": "c0000000-0000-0000-0000-0000000000a1", "note": "dele", "friend_id": "f0000000-0000-0000-0000-00000000000a"}]',
    '{}', '{}', 'meias');
  v_shared_part := array(select id from public.transactions where group_id = v_group);
  perform pg_temp.same('(16) data', pg_temp.fails(format('select public.save_transaction_parts(%L, ''expense'', ''a0000000-0000-0000-0000-0000000000a1'', ''2026-12-20'', null, 12, ''[]'', ''[]'', %L, ''{}'', ''meias'')', v_group, v_shared_part)),
    'Uma das partes está ligada a Bruno na Stingy: muda a data na ficha dele.');
  perform public.save_transaction_parts(v_group, 'expense', 'a0000000-0000-0000-0000-0000000000a2', '2026-12-19', null, 12, '[]', '[]', v_shared_part, '{}', 'meias');
  if (select count(*) from public.transactions where group_id = v_group and account_id = 'a0000000-0000-0000-0000-0000000000a2') <> 2 then
    raise exception '(16) a conta não mudou nas duas partes';
  end if;
end $$;

select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$
begin
  perform pg_temp.same('(15) lado do amigo', pg_temp.debts('f0000000-0000-0000-0000-00000000000b'),
    'paid_for_me 50.00 cancelled empréstimo | paid_for_me 45.00 pending empréstimo | repaid_to_them 40.00 pending escolhida | repaid_to_them 5.00 pending perdão escolhida | paid_for_me 5.00 pending');
end $$;

-- 17. Sem sessão não se chama nenhuma.
reset role;
do $$
declare f text;
begin
  foreach f in array array[
    'public.save_friend_entry(uuid, uuid, text, numeric, text, date, date, text, uuid, uuid, uuid, boolean, uuid, uuid, boolean, jsonb, jsonb, uuid)',
    'public.delete_friend_entry(uuid, uuid)', 'public.launch_recurring(uuid, date, date, numeric)',
    'public.create_shared_entry(uuid, text, numeric, text, date, date, text, uuid, uuid, uuid, boolean, uuid)'] loop
    if has_function_privilege('anon', f, 'execute') or not has_function_privilege('authenticated', f, 'execute') then
      raise exception '(17) permissões erradas em %', f;
    end if;
  end loop;
end $$;

select 'save_in_one_step: ok' as resultado;
rollback;
