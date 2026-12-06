-- "Emprestou-me dinheiro": um amigo emprestou-te dinheiro (entra numa conta tua) em vez de
-- pagar uma compra tua. Não é gasto nem ganho, e quando lho devolves também não conta. É um
-- movimento "ele pagou por mim" marcado como empréstimo: o consumo (gasto) só existe nos que
-- NÃO têm esta marca.
alter table public.ledger_entries
  add column if not exists is_loan boolean not null default false;

alter table public.ledger_entries
  drop constraint if exists ledger_entries_loan_kind;
alter table public.ledger_entries
  add constraint ledger_entries_loan_kind check (not is_loan or kind = 'paid_for_me');

-- A transação do dinheiro que entrou também fica sempre em empréstimos/devoluções (como as
-- devoluções): noutra categoria contava como ganho.
create or replace function public.transactions_check_repayment_category() returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.category_id is distinct from old.category_id
     and exists (
       select 1 from public.ledger_entries e
       where e.transaction_id = new.id
         and (e.kind in ('repaid_to_me', 'repaid_to_them') or (e.kind = 'paid_for_me' and e.is_loan))
     )
     and not exists (
       select 1 from public.categories c where c.id = new.category_id and c.is_lending
     ) then
    raise exception 'Esta transação é um pagamento ou empréstimo de um amigo: a categoria tem de ser a de empréstimos/devoluções.';
  end if;
  return new;
end $$;
