-- Editar no Registo um movimento ligado a um amigo (02/12/2026). Antes, mudar
-- o valor de um empréstimo (ex. 6,20 -> 7,00) só mudava a transação: a ficha
-- do amigo continuava com 6,20 e os números deixavam de bater. Esta função
-- muda as duas coisas numa só transação:
--  - empréstimo/devolução inteiro (uma entrada com o mesmo valor da
--    transação) com amigo não ligado: a entrada acompanha o valor e a data;
--  - com amigo ligado na Stingy: não muda o valor nem a data aqui (o outro
--    lado tem uma cópia que teria de confirmar); muda-se na ficha dele;
--  - gasto dividido (a parte dos amigos é menor que o total): o total pode
--    mudar, mas nunca para menos do que a parte dos amigos.
-- security invoker: o RLS continua a mandar.
create or replace function public.update_linked_transaction(
  p_id uuid,
  p_amount numeric,
  p_category_id uuid,
  p_account_id uuid,
  p_occurred_on date,
  p_note text,
  p_occurred_time time,
  p_change_time boolean
) returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_tx public.transactions%rowtype;
  v_entries int;
  v_entry public.ledger_entries%rowtype;
  v_friend public.friends%rowtype;
  v_shares numeric;
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Escreve um valor maior que zero.'; end if;
  select * into v_tx from public.transactions where id = p_id and user_id = uid for update;
  if not found then raise exception 'Registo não encontrado.'; end if;
  if not exists (select 1 from public.accounts where id = p_account_id and user_id = uid) then
    raise exception 'Conta não encontrada.';
  end if;
  if not exists (select 1 from public.categories where id = p_category_id and user_id = uid and type = v_tx.type) then
    raise exception 'Categoria inválida.';
  end if;

  select count(*) into v_entries from public.ledger_entries where transaction_id = p_id;

  if v_entries = 1 then
    select * into v_entry from public.ledger_entries where transaction_id = p_id;
  end if;

  if v_entries = 1 and round(v_entry.amount, 2) = round(v_tx.amount, 2) then
    -- Empréstimo ou devolução inteiro.
    if round(p_amount, 2) <> round(v_tx.amount, 2) or p_occurred_on <> v_tx.occurred_on then
      select * into v_friend from public.friends where id = v_entry.friend_id;
      if v_friend.status = 'connected' or v_entry.mirror_id is not null then
        raise exception 'Este movimento está ligado a % na Stingy: muda o valor ou a data na ficha dele.', v_friend.name;
      end if;
      update public.ledger_entries
         set amount = p_amount, occurred_on = p_occurred_on
       where id = v_entry.id and user_id = uid;
    end if;
  elsif v_entries > 0 then
    -- Gasto dividido: o total não pode ficar abaixo da parte dos amigos.
    select coalesce(sum(amount), 0) into v_shares
      from public.ledger_entries
     where transaction_id = p_id and status in ('confirmed', 'pending', 'cancel_requested');
    if round(p_amount, 2) < round(v_shares, 2) then
      raise exception 'O valor não pode ser menor do que a parte dos amigos (% €).', replace(to_char(v_shares, 'FM999999990.00'), '.', ',');
    end if;
  end if;

  update public.transactions
     set amount = p_amount,
         category_id = p_category_id,
         account_id = p_account_id,
         occurred_on = p_occurred_on,
         note = nullif(btrim(coalesce(p_note, '')), ''),
         occurred_time = case when p_change_time then p_occurred_time else occurred_time end
   where id = p_id and user_id = uid;
end;
$$;

revoke all on function public.update_linked_transaction(uuid, numeric, uuid, uuid, date, text, time, boolean) from public, anon;
grant execute on function public.update_linked_transaction(uuid, numeric, uuid, uuid, date, text, time, boolean) to authenticated;
