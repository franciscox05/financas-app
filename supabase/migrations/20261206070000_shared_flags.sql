-- Perdão e dívida escolhida também com amigos ligados a uma conta Stingy. Com um amigo ligado o
-- movimento é partilhado (cada um tem a sua linha, ligadas por mirror_id) e o cliente não o edita
-- direto: estas funções do servidor marcam as DUAS linhas, para os dois lados contarem igual.

-- Marca um perdão (um pagamento "offset" que não mexe em dinheiro nenhum).
create or replace function public.set_ledger_entry_forgiveness(p_entry_id uuid) returns void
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
  if e.kind not in ('repaid_to_me', 'repaid_to_them') or e.settlement is distinct from 'offset' then
    raise exception 'Só um acerto sem dinheiro pode ser um perdão.';
  end if;
  update public.ledger_entries set is_forgiveness = true
    where id = e.id or (e.mirror_id is not null and id = e.mirror_id);
end $$;

revoke all on function public.set_ledger_entry_forgiveness(uuid) from public;
grant execute on function public.set_ledger_entry_forgiveness(uuid) to authenticated;

-- A dívida escolhida passa também para a linha do outro lado (a linha espelho da dívida).
create or replace function public.set_ledger_entry_target(p_entry_id uuid, p_target_id uuid) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  e public.ledger_entries%rowtype;
  v_mirror_target uuid;
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;
  select * into e from public.ledger_entries where id = p_entry_id and user_id = uid;
  if not found then raise exception 'Movimento não encontrado.'; end if;
  update public.ledger_entries set target_entry_id = p_target_id where id = e.id;
  if e.mirror_id is not null then
    select mirror_id into v_mirror_target from public.ledger_entries where id = p_target_id;
    update public.ledger_entries set target_entry_id = v_mirror_target where id = e.mirror_id;
  end if;
end $$;
