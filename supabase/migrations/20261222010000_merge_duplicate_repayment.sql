-- A mesma devolução registada pelos dois amigos ligados e aceite pelos dois contava duas vezes: uma
-- dívida de 40 € paga uma vez ficava em -40/+40 em vez de 0/0 (auditoria de 22/12/2026, A3; M5 da de
-- 09/12). A app passa a avisar; se quem responde disser que é a mesma, esta função fica só com uma:
-- a que o amigo registou fica confirmada, ligada ao registo que eu já tinha na conta, e a minha sai.
--
-- p_theirs: a minha linha do movimento criado pelo amigo (por confirmar).
-- p_mine:   a minha linha da devolução que eu próprio registei (por confirmar ou contestada).
--
-- Só uma função nova: não altera nem apaga dados existentes.

begin;

create or replace function public.merge_duplicate_repayment(p_theirs uuid, p_mine uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  t public.ledger_entries%rowtype;
  m public.ledger_entries%rowtype;
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;
  perform 1 from public.ledger_entries
   where id in (p_theirs, p_mine) or mirror_id in (p_theirs, p_mine)
   order by id for update;
  select * into t from public.ledger_entries where id = p_theirs and user_id = uid;
  select * into m from public.ledger_entries where id = p_mine and user_id = uid;
  if t.id is null or m.id is null or t.mirror_id is null or m.mirror_id is null then
    raise exception 'Movimento não encontrado.';
  end if;
  if t.status <> 'pending' or t.created_by is null or t.created_by = uid then
    raise exception 'Este movimento já foi respondido.';
  end if;
  if m.created_by is distinct from uid or m.status not in ('pending', 'declined') then
    raise exception 'A tua devolução já foi respondida: recarrega a página.';
  end if;
  if t.friend_id <> m.friend_id or t.kind <> m.kind or t.kind not in ('repaid_to_me', 'repaid_to_them')
     or round(t.amount, 2) <> round(m.amount, 2) or t.is_forgiveness <> m.is_forgiveness then
    raise exception 'Estes dois movimentos não são a mesma devolução.';
  end if;

  -- O meu registo na conta (e a dívida que escolhi pagar) passa para o movimento que fica.
  update public.ledger_entries set transaction_id = null where id = m.id;
  update public.ledger_entries set status = 'cancelled' where id in (m.id, m.mirror_id);
  update public.ledger_entries
     set settlement = m.settlement,
         bank_account_id = m.bank_account_id,
         bank_category_id = m.bank_category_id,
         transaction_id = m.transaction_id,
         target_entry_id = coalesce(t.target_entry_id, m.target_entry_id)
   where id = t.id;
  update public.ledger_entries set status = 'confirmed' where id in (t.id, t.mirror_id);
end $$;

revoke all on function public.merge_duplicate_repayment(uuid, uuid) from public, anon;
grant execute on function public.merge_duplicate_repayment(uuid, uuid) to authenticated;

commit;
