-- Apagar uma conta apaga também os saldos registados nela. Com movimentos (transações ou transferências)
-- a conta continua a não se poder apagar: essas referências são RESTRICT.
-- Antes, uma conta criada com "Quanto tem hoje" já não se conseguia apagar.
alter table public.net_worth_snapshots
  drop constraint net_worth_snapshots_account_id_fkey,
  add constraint net_worth_snapshots_account_id_fkey
    foreign key (account_id) references public.accounts (id) on delete cascade;

notify pgrst, 'reload schema';
