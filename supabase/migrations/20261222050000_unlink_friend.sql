-- 1) Saldo anterior recusado contava a dobrar. Partilhar o saldo anterior arquiva os movimentos que
--    ele resume e cria uma linha "Saldo anterior"; se o amigo recusa, os movimentos voltam a contar,
--    mas a linha recusada também contava para quem a criou (uma dívida de 50 € passava a 100 €).
--    A regra "que movimentos contam" passa a excluir o saldo anterior recusado. Não se altera nenhuma
--    linha: quem estiver nesse caso fica logo com o saldo certo.
-- 2) Desligar um amigo ligado (auditoria de 22/12/2026, D4): `unlink_friend`.
-- 3) `friends_unlinked` (também corre quando o amigo apaga a conta) deixa de cancelar os movimentos
--    que criei e já contavam do meu lado: ficam como movimentos meus, com a transação que tiverem.
--
-- Só funções, uma vista e um gatilho: não altera nem apaga dados.

begin;

create or replace function public.ledger_entry_counts(
  p_status text,
  p_cancel_requested_by uuid,
  p_created_by uuid,
  p_user_id uuid,
  p_is_opening boolean
) returns boolean
language sql
immutable
as $$
  select case p_status
    when 'confirmed' then true
    when 'cancel_requested' then p_cancel_requested_by is distinct from p_user_id
    when 'pending' then p_created_by = p_user_id
    when 'declined' then p_created_by = p_user_id and not p_is_opening
    else false
  end
$$;

-- Mesmas colunas e permissões (create or replace mantém os grants).
create or replace view public.friend_balances with (security_invoker = true) as
select
  friend_id,
  user_id,
  sum(case kind
    when 'paid_for_them' then amount
    when 'repaid_to_them' then amount
    else -amount
  end) as balance
from public.ledger_entries
where public.ledger_entry_counts(status, cancel_requested_by, created_by, user_id, is_opening)
group by friend_id, user_id;

create or replace function public._hide_settled_ledger_entries() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cents bigint;
begin
  select coalesce(sum(round(amount * 100) * case kind
           when 'paid_for_them' then 1 when 'repaid_to_them' then 1 else -1 end), 0)::bigint
    into v_cents
    from public.ledger_entries
   where user_id = new.user_id and friend_id = new.friend_id
     and public.ledger_entry_counts(status, cancel_requested_by, created_by, user_id, is_opening);

  -- Só quando o saldo fica exatamente a zero (quites) — uma devolução que
  -- passe para o lado contrário (overshoot sem "perdão da diferença") não
  -- fecha nada, fica tudo visível como dívida em aberto na direção inversa.
  if v_cents = 0 then
    update public.ledger_entries
       set hidden_from_feed = true
     where user_id = new.user_id and friend_id = new.friend_id
       and status in ('confirmed', 'cancel_requested')
       and hidden_from_feed = false
       and id <> new.id;
  end if;
  return null;
end $$;

-- A versão de 4 parâmetros já não tem quem a use.
drop function if exists public.ledger_entry_counts(text, uuid, uuid, uuid);

-- A ligação acabou: este lado fica só com o que é seu.
--  * criado por mim e por responder (ou contestado): já contava, passa a movimento meu;
--  * criado pelo outro e por responder: nunca contou, fica cancelado;
--  * anulação pedida e sem resposta: ninguém a aceitou, o movimento fica como estava;
--  * saldo anterior por responder: sai, e os movimentos que resumia voltam a contar.
create or replace function public.friends_unlinked() returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (select 1 from public.ledger_entries
              where user_id = new.owner_id and friend_id = new.id
                and is_opening and status = 'pending' and created_by = new.owner_id) then
    update public.ledger_entries set status = 'confirmed'
     where user_id = new.owner_id and friend_id = new.id and status = 'archived' and not summed_up;
  end if;
  -- Os que ficam arquivados estão dentro de um saldo anterior já aceite: ficam lá de vez.
  update public.ledger_entries set summed_up = true
   where user_id = new.owner_id and friend_id = new.id and status = 'archived' and not summed_up;

  -- mirror_id = null: já não há par (ao apagar a conta, a linha do outro lado sai em cascata).
  update public.ledger_entries
     set status = case
           when status = 'cancel_requested' then 'confirmed'
           when status in ('pending', 'declined') and created_by = new.owner_id and not is_opening then 'confirmed'
           when status in ('pending', 'declined') then 'cancelled'
           else status
         end,
         cancel_requested_by = null,
         mirror_id = null
   where user_id = new.owner_id and friend_id = new.id
     and (mirror_id is not null or status in ('pending', 'declined', 'cancel_requested'));

  update public.friends set status = 'local' where id = new.id and status <> 'local';
  return null;
end $$;

-- Desliga os dois contactos um do outro. Cada pessoa fica com o seu contacto, os seus movimentos e o
-- seu saldo; o que registar a partir daqui só fica do seu lado. O gatilho acima faz o resto.
create or replace function public.unlink_friend(p_friend_id uuid) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_other uuid;
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;
  select linked_user_id into v_other from public.friends
   where id = p_friend_id and owner_id = uid and status = 'connected';
  if v_other is null then raise exception 'Este amigo não está ligado.'; end if;

  -- Os dois contactos pela mesma ordem, para os dois poderem carregar ao mesmo tempo.
  perform 1 from public.friends
    where (id = p_friend_id and owner_id = uid) or (owner_id = v_other and linked_user_id = uid)
    order by id
    for update;
  update public.friends set linked_user_id = null
   where (id = p_friend_id and owner_id = uid) or (owner_id = v_other and linked_user_id = uid);
end $$;

revoke all on function public.unlink_friend(uuid) from public, anon;
grant execute on function public.unlink_friend(uuid) to authenticated;

commit;
