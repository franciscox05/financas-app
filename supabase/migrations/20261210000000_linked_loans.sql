-- Empréstimos com amigos ligados (auditoria de 09/12/2026, A1) e categoria das devoluções
-- aceites (M1).
--
-- A1: "Emprestei-lhe dinheiro" com um amigo ligado chegava ao outro lado como "pagou por mim"
-- (consumo dele): sem is_loan, sem categoria e sem transação. Quando ele devolvia, a app dele
-- contava a devolução como gasto, e o dinheiro que lhe entrou nunca era registado. Agora:
--   * create_shared_entry leva p_is_loan (default false, o cliente antigo continua a funcionar):
--     a marca fica na linha que é "paid_for_me" (a do outro lado em "Emprestei-lhe", a de quem
--     cria em "Emprestou-me"), que é o único tipo onde is_loan é permitido (20261206050000).
--   * respond_entry: ao aceitar um empréstimo, quem aceita indica a conta (p_account_id) e
--     cria-se-lhe a transação na categoria de empréstimos/devoluções: ganho se recebeu o
--     dinheiro (paid_for_me + is_loan), gasto se o emprestou (paid_for_them cujo par é
--     is_loan). Sem conta (cliente antigo) aceita-se na mesma, só sem transação.
--   * get_mirror_is_loan: o lado "paid_for_them" não pode ler o par (RLS) para saber que é um
--     empréstimo; esta leitura pontual diz-lho (como get_mirror_settlement).
-- O "Saldo anterior" (share_opening_balance) fica como estava: é a soma líquida de várias
-- dívidas antigas (compras e empréstimos misturados), não dá para saber se é dinheiro
-- emprestado.
--
-- M1: a categoria de uma devolução (repaid_*) escolhida ao criar ou ao aceitar só era
-- verificada como "tua". Passa a ter de ser de empréstimos/devoluções (is_lending) e do tipo
-- certo (ganho em "devolveu-me", gasto em "devolvi-lhe"). O gatilho de 06/12 passa a correr
-- também em INSERT (no INSERT a transação ainda não está ligada a nenhum movimento, por isso a
-- verificação real na criação é a de _check_bank_choice).
--
-- Só funções e um gatilho: não altera nem apaga dados.

-- ---------------------------------------------------------------------------
-- _check_bank_choice: conta e categoria do utilizador, categoria de empréstimos/devoluções e,
-- quando p_type é dado, do tipo certo.
create or replace function public._check_bank_choice(p_uid uuid, p_account uuid, p_category uuid, p_type text)
returns void
language plpgsql
set search_path = public
as $$
begin
  if p_account is null or p_category is null then raise exception 'Escolhe a conta e a categoria.'; end if;
  if not exists (select 1 from public.accounts where id = p_account and user_id = p_uid)
     or not exists (select 1 from public.categories where id = p_category and user_id = p_uid) then
    raise exception 'Escolhe a conta e a categoria.';
  end if;
  if not exists (
    select 1 from public.categories c
     where c.id = p_category and c.user_id = p_uid and c.is_lending
       and (p_type is null or c.type = p_type)
  ) then
    raise exception 'A categoria tem de ser a de empréstimos/devoluções.';
  end if;
end $$;

-- A versão de 3 argumentos passa a delegar (sem verificar o tipo); já ninguém a chama depois
-- desta migração, mas fica coerente se alguma função antiga ainda a usar.
create or replace function public._check_bank_choice(p_uid uuid, p_account uuid, p_category uuid)
returns void
language plpgsql
set search_path = public
as $$
begin
  perform public._check_bank_choice(p_uid, p_account, p_category, null);
end $$;

revoke all on function public._check_bank_choice(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public._check_bank_choice(uuid, uuid, uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- create_shared_entry (base: 20261031000000_unilateral_counting.sql) + p_is_loan.
-- Uma 2.ª versão com mais um argumento com default tornava as chamadas de 10 argumentos
-- ambíguas, por isso a antiga sai (como em 20261029000000).
drop function if exists public.create_shared_entry(uuid, text, numeric, text, date, date, text, uuid, uuid, uuid);

create or replace function public.create_shared_entry(
  p_friend_id uuid, p_kind text, p_amount numeric, p_note text, p_occurred_on date,
  p_due_on date, p_settlement text, p_account_id uuid, p_category_id uuid,
  p_transaction_id uuid default null, p_is_loan boolean default false
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  f public.friends%rowtype;
  v_other_friend uuid;
  v_own uuid;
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

  insert into public.ledger_entries
    (user_id, friend_id, kind, amount, note, occurred_on, due_on, settlement, status, created_by,
     bank_account_id, bank_category_id, transaction_id, is_loan)
  values
    (uid, p_friend_id, p_kind, p_amount, p_note, coalesce(p_occurred_on, current_date), p_due_on,
     p_settlement, 'pending', uid,
     case when p_settlement = 'bank' then p_account_id end,
     case when p_settlement = 'bank' then p_category_id end,
     p_transaction_id,
     v_loan and p_kind = 'paid_for_me')
  returning id into v_own;

  insert into public.ledger_entries
    (user_id, friend_id, kind, amount, note, occurred_on, status, created_by, is_loan)
  values
    (f.linked_user_id, v_other_friend, public._invert_kind(p_kind), p_amount, p_note,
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

revoke all on function public.create_shared_entry(uuid, text, numeric, text, date, date, text, uuid, uuid, uuid, boolean) from public, anon;
grant execute on function public.create_shared_entry(uuid, text, numeric, text, date, date, text, uuid, uuid, uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- respond_entry (base: 20261101000000_no_auto_reversal.sql). Mesma assinatura.
create or replace function public.respond_entry(
  p_id uuid, p_accept boolean, p_note text, p_settlement text, p_account_id uuid, p_category_id uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  e public.ledger_entries%rowtype;
  m public.ledger_entries%rowtype;
  v_loan boolean;
  v_type text;
  v_category uuid;
  v_tx uuid;
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;
  perform public._lock_pair(p_id, uid);
  select * into e from public.ledger_entries where id = p_id;
  select * into m from public.ledger_entries where id = e.mirror_id;

  if e.status <> 'pending' then raise exception 'Este movimento já foi respondido.'; end if;
  if e.created_by is null or e.created_by = uid then raise exception 'Só a outra pessoa pode responder.'; end if;

  -- Empréstimo de dinheiro: recebi-o (a minha linha é paid_for_me + is_loan) ou emprestei-o
  -- (a minha linha é paid_for_them e a do outro é paid_for_me + is_loan).
  v_loan := (e.kind = 'paid_for_me' and e.is_loan)
         or (e.kind = 'paid_for_them' and coalesce(m.is_loan, false));

  if p_accept then
    if e.kind in ('repaid_to_me', 'repaid_to_them') then
      if p_settlement is null or p_settlement not in ('bank', 'cash', 'offset') then raise exception 'Escolhe como foi pago.'; end if;
      if p_settlement = 'bank' then
        perform public._check_bank_choice(uid, p_account_id, p_category_id,
          case e.kind when 'repaid_to_me' then 'income' else 'expense' end);
      end if;
      update public.ledger_entries
         set settlement = p_settlement,
             bank_account_id = case when p_settlement = 'bank' then p_account_id end,
             bank_category_id = case when p_settlement = 'bank' then p_category_id end
       where id = e.id;
    elsif v_loan and p_account_id is not null then
      v_type := case e.kind when 'paid_for_me' then 'income' else 'expense' end;
      v_category := p_category_id;
      if v_category is null then
        select c.id into v_category from public.categories c
         where c.user_id = uid and c.type = v_type and c.is_lending
         order by c.name, c.id
         limit 1;
        if v_category is null then
          raise exception 'Falta a categoria de empréstimos/devoluções. Cria-a em Gestão (Categorias).';
        end if;
      end if;
      perform public._check_bank_choice(uid, p_account_id, v_category, v_type);
    end if;
    update public.ledger_entries set status = 'confirmed' where id in (e.id, m.id);
    perform public._create_bank_transaction(e.id);
    perform public._create_bank_transaction(m.id);
    -- O dinheiro do empréstimo entrou (ou saiu) numa conta de quem aceita.
    if v_category is not null and e.transaction_id is null then
      insert into public.transactions (user_id, account_id, category_id, amount, type, occurred_on, note)
      values (uid, p_account_id, v_category, e.amount, v_type, e.occurred_on,
              coalesce(nullif(btrim(e.note), ''),
                       case v_type when 'income' then 'Empréstimo recebido' else 'Empréstimo' end))
      returning id into v_tx;
      update public.ledger_entries set transaction_id = v_tx where id = e.id;
    end if;
  else
    -- Só um aviso: o lado de quem criou (m) continua a contar e mantém a
    -- transação, se tiver uma — nada se reverte sozinho por causa do outro.
    update public.ledger_entries set status = 'cancelled' where id = e.id;
    update public.ledger_entries set status = 'declined', decline_note = nullif(btrim(p_note), '') where id = m.id;
    if m.is_opening then
      update public.ledger_entries set status = 'confirmed'
       where user_id = m.user_id and friend_id = m.friend_id and status = 'archived';
    end if;
  end if;
end $$;

revoke all on function public.respond_entry(uuid, boolean, text, text, uuid, uuid) from public, anon;
grant execute on function public.respond_entry(uuid, boolean, text, text, uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- O movimento do outro lado é um empréstimo de dinheiro (is_loan)? Para quem tem a linha
-- "paid_for_them" saber, ao aceitar ou ao corrigir e reenviar, que tem de indicar a conta.
create or replace function public.get_mirror_is_loan(p_id uuid) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  e public.ledger_entries%rowtype;
  v_loan boolean;
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;
  select * into e from public.ledger_entries where id = p_id and user_id = uid;
  if not found then raise exception 'Movimento não encontrado.'; end if;
  if e.mirror_id is null then return false; end if;
  select is_loan into v_loan from public.ledger_entries where id = e.mirror_id;
  return coalesce(v_loan, false);
end $$;

revoke all on function public.get_mirror_is_loan(uuid) from public, anon;
grant execute on function public.get_mirror_is_loan(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Gatilho da categoria (base: 20261206050000_loan_received.sql): também em INSERT, e a
-- categoria tem de ser do tipo da transação.
create or replace function public.transactions_check_repayment_category() returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.category_id is not distinct from old.category_id then
    return new;
  end if;
  if exists (
       select 1 from public.ledger_entries e
       where e.transaction_id = new.id
         and (e.kind in ('repaid_to_me', 'repaid_to_them') or (e.kind = 'paid_for_me' and e.is_loan))
     )
     and not exists (
       select 1 from public.categories c
       where c.id = new.category_id and c.is_lending and c.type = new.type
     ) then
    raise exception 'Esta transação é um pagamento ou empréstimo de um amigo: a categoria tem de ser a de empréstimos/devoluções.';
  end if;
  return new;
end $$;

drop trigger if exists transactions_repayment_category_check on public.transactions;
create trigger transactions_repayment_category_check
  before insert or update of category_id on public.transactions
  for each row execute function public.transactions_check_repayment_category();
