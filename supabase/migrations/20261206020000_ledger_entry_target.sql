-- Um pagamento pode escolher que dívida paga primeiro (ex.: pagar a mais recente e
-- deixar a mais antiga em aberto). Sem escolha, paga as mais antigas por ordem.
-- O saldo da pessoa não muda: só muda qual linha fica "paga" e qual fica "em falta".
alter table public.ledger_entries
  add column if not exists target_entry_id uuid references public.ledger_entries(id) on delete set null;

-- A dívida escolhida tem de ser tua, da mesma pessoa e do lado contrário do pagamento
-- ("devolveu-me" paga "paguei por ele"; "devolvi-lhe" paga "ele pagou por mim").
create or replace function public.ledger_entries_check_target() returns trigger
language plpgsql
set search_path = public
as $$
declare
  d public.ledger_entries%rowtype;
  expected text;
begin
  if new.target_entry_id is null then return new; end if;
  if new.kind not in ('repaid_to_me', 'repaid_to_them') then
    raise exception 'Só um pagamento escolhe a dívida que paga.';
  end if;
  expected := (case when new.kind = 'repaid_to_me' then 'paid_for_them' else 'paid_for_me' end);
  select * into d from public.ledger_entries where id = new.target_entry_id;
  if not found or d.user_id <> new.user_id or d.friend_id <> new.friend_id or d.kind <> expected then
    raise exception 'Dívida inválida para este pagamento.';
  end if;
  return new;
end $$;

drop trigger if exists ledger_entries_target_check on public.ledger_entries;
create trigger ledger_entries_target_check
  before insert or update of target_entry_id on public.ledger_entries
  for each row execute function public.ledger_entries_check_target();

-- Escolher a dívida de um pagamento já criado, também com um amigo ligado (o movimento é
-- partilhado e o cliente não o pode editar direto).
create or replace function public.set_ledger_entry_target(p_entry_id uuid, p_target_id uuid) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;
  if not exists (select 1 from public.ledger_entries where id = p_entry_id and user_id = uid) then
    raise exception 'Movimento não encontrado.';
  end if;
  update public.ledger_entries set target_entry_id = p_target_id where id = p_entry_id;
end $$;

revoke all on function public.set_ledger_entry_target(uuid, uuid) from public;
grant execute on function public.set_ledger_entry_target(uuid, uuid) to authenticated;
