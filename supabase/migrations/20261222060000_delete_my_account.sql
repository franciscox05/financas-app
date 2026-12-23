-- Apagar a própria conta (auditoria de 22/12/2026, D3; exigido pelo RGPD). Substitui a Edge Function
-- que estava em `feat/apagar-conta`: uma função na base de dados não precisa da chave de serviço.
--
-- Apaga o utilizador em auth.users; os dados vão em cascata (todas as tabelas com user_id/owner_id têm
-- `on delete cascade`). Do lado dos amigos ligados, `friends_unlinked` deixa-lhes o contacto e os
-- movimentos deles. O id vem só da sessão, nunca de um parâmetro.
--
-- O projeto Supabase é partilhado com outras apps, com a mesma tabela de utilizadores: se a pessoa
-- também tiver dados nalguma delas, a função recusa em vez de os apagar por arrasto.
-- A fotografia está no Storage e só a API a pode apagar: a app apaga-a antes de chamar a função.

begin;

create or replace function public.delete_my_account() returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  r record;
  v_used boolean;
begin
  if uid is null then raise exception 'Inicia sessão para continuar.'; end if;

  for r in
    select n.nspname, c.relname, a.attname
      from pg_catalog.pg_constraint k
      join pg_catalog.pg_class c on c.oid = k.conrelid
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attnum = k.conkey[1]
     where k.contype = 'f' and k.confrelid = 'auth.users'::regclass and n.nspname not in ('auth', 'storage')
       and not (n.nspname = 'public' and c.relname = any (array[
         'accounts', 'budgets', 'categories', 'category_rules', 'friend_requests', 'friends', 'goals', 'hub_tokens',
         'ledger_entries', 'net_worth_snapshots', 'notes', 'profiles', 'push_subscriptions',
         'recurring_transactions', 'transactions', 'transfers']))
  loop
    execute format('select exists (select 1 from %I.%I where %I = $1)', r.nspname, r.relname, r.attname)
      into v_used using uid;
    if v_used then
      raise exception 'Esta conta também é usada noutra app e não pode ser apagada a partir daqui.';
    end if;
  end loop;

  if exists (select 1 from storage.objects where bucket_id = 'avatars' and name like uid::text || '/%') then
    raise exception 'Não foi possível apagar a fotografia. Tenta outra vez.';
  end if;

  delete from auth.users where id = uid;
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

commit;
