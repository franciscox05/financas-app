-- "Ele pagou por mim" é um gasto teu (consumiste), por isso tem categoria: conta nos
-- Gastos do mês, no dia do movimento, na categoria escolhida. A coluna fica vazia
-- nos movimentos que já existem (contam como "sem categoria") até a escolheres.
alter table public.ledger_entries
  add column if not exists category_id uuid references public.categories(id) on delete set null;

-- A categoria tem de ser tua (qualquer inserção ou alteração direta passa por aqui).
create or replace function public.ledger_entries_check_category() returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.category_id is not null and not exists (
    select 1 from public.categories c where c.id = new.category_id and c.user_id = new.user_id
  ) then
    raise exception 'Categoria inválida.';
  end if;
  return new;
end $$;

drop trigger if exists ledger_entries_category_check on public.ledger_entries;
create trigger ledger_entries_category_check
  before insert or update of category_id on public.ledger_entries
  for each row execute function public.ledger_entries_check_category();

-- Escolher/mudar a categoria de um "ele pagou por mim", também quando o amigo está
-- ligado (nesse caso o movimento é partilhado e o cliente não o pode editar direto).
create or replace function public.set_ledger_entry_category(p_entry_id uuid, p_category_id uuid) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  e public.ledger_entries%rowtype;
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;
  select * into e from public.ledger_entries where id = p_entry_id and user_id = uid;
  if not found then raise exception 'Movimento não encontrado.'; end if;
  if e.kind <> 'paid_for_me' then raise exception 'Só um gasto pago por um amigo tem categoria.'; end if;
  if p_category_id is not null and not exists (
    select 1 from public.categories c
    where c.id = p_category_id and c.user_id = uid and c.type = 'expense' and not c.is_lending
  ) then
    raise exception 'Categoria inválida.';
  end if;
  update public.ledger_entries set category_id = p_category_id where id = p_entry_id;
end $$;

revoke all on function public.set_ledger_entry_category(uuid, uuid) from public;
grant execute on function public.set_ledger_entry_category(uuid, uuid) to authenticated;
