-- Permissões das tabelas por escrito (auditoria de 22/12/2026, E3). Em produção já existem: os projetos
-- Supabase antigos davam-nas sozinhos a cada tabela nova. Num projeto novo não, e sem isto as migrações
-- criavam uma base de dados onde a app não conseguia ler nada. Quem vê o quê continua a ser a RLS.
-- De fora de propósito: `friend_requests` (só algumas colunas, 20261023000000) e `hub_tokens`.

begin;

grant select, insert, update, delete on
  public.accounts, public.budgets, public.categories, public.category_rules, public.friends, public.goals,
  public.ledger_entries, public.net_worth_snapshots, public.notes, public.profiles, public.push_subscriptions,
  public.recurring_transactions, public.transactions, public.transfers
to authenticated, service_role;

grant select on public.friend_balances, public.movements to authenticated, service_role;
grant select, insert, update, delete on public.friend_requests, public.hub_tokens to service_role;

commit;
