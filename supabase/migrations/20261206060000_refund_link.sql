-- O reembolso pode apontar para a compra concreta que reembolsa (opcional). A categoria do
-- reembolso passa a ser a da compra. Sem chave estrangeira de propósito (ver 20261206040000:
-- uma 2.ª ligação a tabelas já embebidas parte as consultas); o trigger valida.
alter table public.transactions
  add column if not exists refund_of_transaction_id uuid;

create or replace function public.transactions_check_refund() returns trigger
language plpgsql
set search_path = public
as $$
declare
  o public.transactions%rowtype;
begin
  if new.refund_of_transaction_id is not null then
    if new.type <> 'income' then
      raise exception 'Só um ganho pode ser o reembolso de uma compra.';
    end if;
    select * into o from public.transactions
      where id = new.refund_of_transaction_id and user_id = new.user_id and type = 'expense' and id <> new.id;
    if not found then
      raise exception 'Compra do reembolso inválida.';
    end if;
    new.refund_category_id := o.category_id;
  end if;
  if new.refund_category_id is null then return new; end if;
  if new.type <> 'income' then
    raise exception 'Só um ganho pode ser o reembolso de uma compra.';
  end if;
  if not exists (
    select 1 from public.categories c
    where c.id = new.refund_category_id and c.user_id = new.user_id and c.type = 'expense' and not c.is_lending
  ) then
    raise exception 'Categoria do reembolso inválida.';
  end if;
  return new;
end $$;

drop trigger if exists transactions_refund_check on public.transactions;
create trigger transactions_refund_check
  before insert or update of refund_category_id, refund_of_transaction_id, type on public.transactions
  for each row execute function public.transactions_check_refund();

-- A vista do Registo expõe a coluna (no fim, para o create or replace aceitar).
create or replace view public.movements
with (security_invoker = true) as
select
  t.id,
  t.user_id,
  'transaction'::text as source,
  t.type,
  t.amount,
  t.account_id,
  a.name as account_name,
  null::uuid as counter_account_id,
  null::text as counter_account_name,
  t.category_id,
  c.name as category_name,
  false as counts_as_expense,
  t.note,
  t.occurred_on,
  t.created_at,
  null::uuid as friend_id,
  null::text as friend_name,
  null::text as ledger_status,
  null::text as ledger_kind,
  t.occurred_time,
  coalesce(((t.occurred_on + t.occurred_time) at time zone 'Europe/Lisbon'), t.manual_sort_at, t.created_at) as sort_at,
  t.group_id,
  t.refund_category_id,
  t.refund_of_transaction_id
from public.transactions t
left join public.accounts a on a.id = t.account_id
left join public.categories c on c.id = t.category_id
where not exists (
  select 1 from public.ledger_entries le
  where le.transaction_id = t.id
    and le.status = 'cancel_requested'
    and le.cancel_requested_by = t.user_id
)
union all
select
  tr.id,
  tr.user_id,
  'transfer'::text as source,
  case when tr.counts_as_expense then 'expense' else 'transfer' end as type,
  tr.amount,
  tr.from_account_id as account_id,
  fa.name as account_name,
  tr.to_account_id as counter_account_id,
  ta.name as counter_account_name,
  tr.category_id,
  tc.name as category_name,
  tr.counts_as_expense,
  tr.note,
  tr.occurred_on,
  tr.created_at,
  null::uuid as friend_id,
  null::text as friend_name,
  null::text as ledger_status,
  null::text as ledger_kind,
  null::time as occurred_time,
  coalesce(tr.manual_sort_at, tr.created_at) as sort_at,
  null::uuid as group_id,
  null::uuid as refund_category_id,
  null::uuid as refund_of_transaction_id
from public.transfers tr
left join public.accounts fa on fa.id = tr.from_account_id
left join public.accounts ta on ta.id = tr.to_account_id
left join public.categories tc on tc.id = tr.category_id
union all
select
  e.id,
  e.user_id,
  'ledger'::text as source,
  case when (case e.kind
               when 'paid_for_them' then e.amount
               when 'repaid_to_them' then e.amount
               else -e.amount
             end) > 0 then 'income' else 'expense' end as type,
  abs(case e.kind
        when 'paid_for_them' then e.amount
        when 'repaid_to_them' then e.amount
        else -e.amount
      end) as amount,
  null::uuid as account_id,
  null::text as account_name,
  null::uuid as counter_account_id,
  null::text as counter_account_name,
  null::uuid as category_id,
  null::text as category_name,
  false as counts_as_expense,
  e.note,
  e.occurred_on,
  e.created_at,
  e.friend_id,
  f.name as friend_name,
  e.status as ledger_status,
  e.kind as ledger_kind,
  null::time as occurred_time,
  e.created_at as sort_at,
  null::uuid as group_id,
  null::uuid as refund_category_id,
  null::uuid as refund_of_transaction_id
from public.ledger_entries e
join public.friends f on f.id = e.friend_id
where not e.hidden_from_feed
  and e.transaction_id is null
  and (
    e.status = 'confirmed'
    or (e.status = 'cancel_requested' and e.cancel_requested_by <> e.user_id)
    or (e.status in ('pending', 'declined') and e.created_by = e.user_id)
  );
