-- Uma transação ligada a uma devolução (movimento "devolveu-me" ou "devolvi-lhe") tem de
-- ficar numa categoria de empréstimos/devoluções. Noutra categoria normal contava como ganho
-- ou gasto do mês e, no caso de "devolvi-lhe", contava duas vezes (a transação e o consumo
-- que ela paga), ficando a ficha do amigo e o Balanço desencontrados. Vale para qualquer
-- caminho (editar o registo, reclassificar, importar).
create or replace function public.transactions_check_repayment_category() returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.category_id is distinct from old.category_id
     and exists (
       select 1 from public.ledger_entries e
       where e.transaction_id = new.id and e.kind in ('repaid_to_me', 'repaid_to_them')
     )
     and not exists (
       select 1 from public.categories c where c.id = new.category_id and c.is_lending
     ) then
    raise exception 'Esta transação é uma devolução de um amigo: a categoria tem de ser a de empréstimos/devoluções.';
  end if;
  return new;
end $$;

drop trigger if exists transactions_repayment_category_check on public.transactions;
create trigger transactions_repayment_category_check
  before update of category_id on public.transactions
  for each row execute function public.transactions_check_repayment_category();
