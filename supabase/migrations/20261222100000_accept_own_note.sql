-- Quem aceita um movimento de um amigo pode ficar com ele com outro nome do seu lado.
--
-- A folha "Devolvi a Ana" escreve a nota "Devolução a Ana". Essa nota ia tal e qual para a Ana, que
-- ficava com um ganho chamado "Devolução a Ana" nas próprias contas. A app passa a mandar o nome visto
-- do lado de quem aceita ("Devolução de Bruno") em `p_note`, que ao aceitar não servia para nada.
-- Base: 20261210000000_linked_loans.sql. Mesma assinatura; sem `p_note` faz o mesmo que antes.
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
    -- O nome com que o movimento fica do lado de quem aceita (nas contas também).
    if nullif(btrim(p_note), '') is not null then
      e.note := btrim(p_note);
      update public.ledger_entries set note = e.note where id = e.id;
    end if;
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
       where user_id = m.user_id and friend_id = m.friend_id and status = 'archived' and not summed_up;
    end if;
  end if;
end $$;

revoke all on function public.respond_entry(uuid, boolean, text, text, uuid, uuid) from public, anon;
grant execute on function public.respond_entry(uuid, boolean, text, text, uuid, uuid) to authenticated;
