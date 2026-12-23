-- Segurança (auditoria de 2026-11-21): as políticas "só o dono" verificavam o
-- user_id da própria linha, mas não se a conta/categoria referida também é do
-- utilizador. Em teoria dava para gravar uma transação com o account_id de
-- outra pessoa (sem acesso aos dados dela, mas a ligação ficava feita).
-- Agora o WITH CHECK exige que as referências sejam do próprio utilizador.
--
-- Só afeta escritas novas (INSERT/UPDATE); a leitura (USING) fica igual.
-- Verificado antes de aplicar: 0 linhas existentes violam esta regra.
-- O papel (todos vs. só `authenticated`) fica igual ao que cada política já tinha.
-- As funções `security definer` (ex.: create_shared_entry) não passam pela RLS.

begin;

drop policy if exists "transactions_self" on public.transactions;
create policy "transactions_self" on public.transactions
  for all
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (account_id is null or exists (select 1 from public.accounts a where a.id = account_id and a.user_id = auth.uid()))
    and (category_id is null or exists (select 1 from public.categories c where c.id = category_id and c.user_id = auth.uid()))
  );

drop policy if exists "transfers_self" on public.transfers;
create policy "transfers_self" on public.transfers
  for all
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.accounts a where a.id = from_account_id and a.user_id = auth.uid())
    and exists (select 1 from public.accounts a where a.id = to_account_id and a.user_id = auth.uid())
    and (category_id is null or exists (select 1 from public.categories c where c.id = category_id and c.user_id = auth.uid()))
  );

drop policy if exists "net_worth_snapshots_self" on public.net_worth_snapshots;
create policy "net_worth_snapshots_self" on public.net_worth_snapshots
  for all
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.accounts a where a.id = account_id and a.user_id = auth.uid())
  );

drop policy if exists "category_rules_self" on public.category_rules;
create policy "category_rules_self" on public.category_rules
  for all
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.categories c where c.id = category_id and c.user_id = auth.uid())
  );

drop policy if exists "budgets_self" on public.budgets;
create policy "budgets_self" on public.budgets
  for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.categories c where c.id = category_id and c.user_id = auth.uid())
  );

drop policy if exists "recurring_transactions_self" on public.recurring_transactions;
create policy "recurring_transactions_self" on public.recurring_transactions
  for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.accounts a where a.id = account_id and a.user_id = auth.uid())
    and exists (select 1 from public.categories c where c.id = category_id and c.user_id = auth.uid())
  );

commit;
