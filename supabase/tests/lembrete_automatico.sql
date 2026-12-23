-- Testa a migração 20261206000000_lembrete_automatico.sql. Correr contra uma BD
-- descartável com TODAS as migrações aplicadas:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/lembrete_automatico.sql
-- Tudo dentro de uma transação que termina em rollback.
begin;

insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000000c1'),
  ('00000000-0000-0000-0000-0000000000c2');
insert into public.accounts (id, user_id, name, type) values
  ('00000000-0000-0000-0000-00000000acc1', '00000000-0000-0000-0000-0000000000c1', 'Teste', 'cash'),
  ('00000000-0000-0000-0000-00000000acc2', '00000000-0000-0000-0000-0000000000c2', 'Teste', 'cash');

insert into public.categories (id, user_id, name, type) values
  ('00000000-0000-0000-0000-00000000ca01', '00000000-0000-0000-0000-0000000000c1', 'Teste lembrete', 'expense'),
  ('00000000-0000-0000-0000-00000000ca02', '00000000-0000-0000-0000-0000000000c2', 'Teste lembrete', 'expense');

-- n registos há `d` dias, à hora de Lisboa `h`.
create function pg_temp.regista(u int, d int, h int, n int default 1) returns void language sql as $$
  insert into public.transactions (user_id, account_id, category_id, amount, type, occurred_on, created_at)
  select ('00000000-0000-0000-0000-0000000000c' || u)::uuid, ('00000000-0000-0000-0000-00000000acc' || u)::uuid,
         ('00000000-0000-0000-0000-00000000ca0' || u)::uuid,
         1, 'expense', current_date - d,
         ((current_date - d) + make_time(h, 15, 0)) at time zone 'Europe/Lisbon'
  from generate_series(1, n)
$$;

create function pg_temp.sugerida(u int) returns int language sql as $$
  select public.suggested_reminder_hour(('00000000-0000-0000-0000-0000000000c' || u)::uuid)::int
$$;

do $$
begin
  if pg_temp.sugerida(1) is not null then raise exception 'sem registos não há sugestão'; end if;

  -- 40 registos num só dia (extrato importado) não contam como hábito.
  perform pg_temp.regista(1, 2, 14, 40);
  perform pg_temp.regista(1, 3, 21);
  perform pg_temp.regista(1, 4, 21);
  if pg_temp.sugerida(1) is not null then raise exception 'dois dias ainda não chegam'; end if;

  perform pg_temp.regista(1, 5, 21);
  if pg_temp.sugerida(1) <> 22 then raise exception 'esperava 22, veio %', pg_temp.sugerida(1); end if;

  -- Fora dos 30 dias não conta.
  perform pg_temp.regista(2, 40, 12); perform pg_temp.regista(2, 41, 12); perform pg_temp.regista(2, 42, 12);
  if pg_temp.sugerida(2) is not null then raise exception 'registos antigos não contam'; end if;

  -- De madrugada: nunca antes das 09:00. Às 23: fica nas 23.
  perform pg_temp.regista(2, 2, 2); perform pg_temp.regista(2, 3, 2); perform pg_temp.regista(2, 4, 2);
  if pg_temp.sugerida(2) <> 9 then raise exception 'madrugada devia dar 9, veio %', pg_temp.sugerida(2); end if;
  for d in 5..8 loop perform pg_temp.regista(2, d, 23); end loop;
  if pg_temp.sugerida(2) <> 23 then raise exception '23h devia dar 23, veio %', pg_temp.sugerida(2); end if;
end $$;

-- Como a app faz (upsert com RLS): ligar calcula logo; escolher uma hora desliga.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);

insert into public.profiles (id, reminder_auto) values ('00000000-0000-0000-0000-0000000000c1', true)
  on conflict (id) do update set reminder_auto = excluded.reminder_auto;

do $$
begin
  if (select reminder_hour from public.profiles where id = '00000000-0000-0000-0000-0000000000c1') <> 22 then
    raise exception 'ligar o automático devia pôr 22';
  end if;
  -- Os registos de outra pessoa não se veem através da função.
  if public.suggested_reminder_hour('00000000-0000-0000-0000-0000000000c2') is not null then
    raise exception 'RLS: não devia sugerir a partir dos registos de outro';
  end if;
end $$;

insert into public.profiles (id, reminder_hour, reminder_auto) values ('00000000-0000-0000-0000-0000000000c1', 8, false)
  on conflict (id) do update set reminder_hour = excluded.reminder_hour, reminder_auto = excluded.reminder_auto;

reset role;

do $$
begin
  if (select reminder_hour from public.profiles where id = '00000000-0000-0000-0000-0000000000c1') <> 8 then
    raise exception 'a hora escolhida à mão devia ficar';
  end if;
end $$;

-- O comando agendado: só mexe em quem tem o automático.
update public.profiles set reminder_hour = 10 where id = '00000000-0000-0000-0000-0000000000c2';
do $$
declare cmd text;
begin
  select command into cmd from cron.job where jobname = 'refresh-auto-reminder-hour';
  if cmd is null then raise exception 'falta o cron'; end if;
  execute cmd;
  if (select reminder_hour from public.profiles where id = '00000000-0000-0000-0000-0000000000c2') <> 10 then
    raise exception 'sem automático a hora não muda';
  end if;
  update public.profiles set reminder_auto = true where id = '00000000-0000-0000-0000-0000000000c2';
  update public.profiles set reminder_hour = 10 where id = '00000000-0000-0000-0000-0000000000c2';
  execute cmd;
  if (select reminder_hour from public.profiles where id = '00000000-0000-0000-0000-0000000000c2') <> 23 then
    raise exception 'o cron devia repor 23';
  end if;
end $$;

select 'lembrete_automatico: OK' as resultado;
rollback;
