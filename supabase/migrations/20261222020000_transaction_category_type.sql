-- Um ganho podia ficar numa categoria de gastos (e ao contrário): na importação de extrato,
-- "Aplicar" uma categoria a tudo gravava o ordenado em Alimentação, e nem a app nem a base de
-- dados recusavam (auditoria de 22/12/2026, A8). A app passa a aplicar só às linhas do mesmo tipo;
-- isto garante-o para qualquer caminho.
--
-- Só verifica escritas que criem a transação ou lhe mudem a categoria ou o tipo: registos antigos
-- continuam editáveis no resto. Não altera dados.

begin;

create or replace function public.transactions_check_category_type()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.category_id is not distinct from old.category_id and new.type is not distinct from old.type then
    return new;
  end if;
  if exists (select 1 from public.categories c where c.id = new.category_id and c.type <> new.type) then
    raise exception 'Essa categoria é de %: escolhe uma de %.',
      case new.type when 'income' then 'gastos' else 'ganhos' end,
      case new.type when 'income' then 'ganhos' else 'gastos' end;
  end if;
  return new;
end $$;

revoke all on function public.transactions_check_category_type() from public, anon, authenticated;

-- Os gatilhos correm por ordem alfabética: este fica depois de transactions_repayment_category_check,
-- que tem uma mensagem mais concreta para as devoluções de amigos.
drop trigger if exists transactions_type_category_check on public.transactions;
create trigger transactions_type_category_check
  before insert or update of category_id, type on public.transactions
  for each row execute function public.transactions_check_category_type();

commit;
