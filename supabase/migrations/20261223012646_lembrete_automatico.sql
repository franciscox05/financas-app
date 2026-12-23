-- Lembrete diário "Automático": em vez de escolher a hora, a app usa a hora a seguir
-- àquela em que a pessoa costuma registar. Só escreve em profiles.reminder_hour, por
-- isso o cron de envio e a function send-daily-reminder ficam como estão.
-- Pode correr mais de uma vez.

alter table public.profiles
  add column if not exists reminder_auto boolean not null default false;

-- Hora (Lisboa) em que houve registos em mais dias distintos nos últimos 30 dias,
-- mais uma, sempre entre as 09:00 e as 23:00. null enquanto essa hora não tiver
-- pelo menos 3 dias: nesse caso mantém-se a hora que já estava.
-- Contam dias e não registos, para um extrato importado de uma vez valer um só dia.
create or replace function public.suggested_reminder_hour(p_user uuid)
returns smallint
language sql
stable
set search_path to 'public'
as $$
  with local as (
    select created_at at time zone 'Europe/Lisbon' as at
    from public.transactions
    where user_id = p_user and created_at > now() - interval '30 days'
  )
  select least(23, greatest(9, extract(hour from at)::int + 1))::smallint
  from local
  group by extract(hour from at)
  having count(distinct at::date) >= 3
  order by count(distinct at::date) desc, max(at) desc
  limit 1
$$;

-- Ao ligar o "Automático" a hora calcula-se logo, sem esperar pela noite.
create or replace function public.apply_auto_reminder_hour()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if new.reminder_auto then
    new.reminder_hour := coalesce(public.suggested_reminder_hour(new.id), new.reminder_hour);
  end if;
  return new;
end $$;

drop trigger if exists profiles_auto_reminder on public.profiles;
create trigger profiles_auto_reminder
  before insert or update of reminder_auto on public.profiles
  for each row execute function public.apply_auto_reminder_hour();

-- Todas as madrugadas (UTC) acompanha a mudança de hábitos. Só SQL, sem pedidos HTTP.
select cron.schedule(
  'refresh-auto-reminder-hour',
  '30 3 * * *',
  $$
  update public.profiles
     set reminder_hour = coalesce(public.suggested_reminder_hour(id), reminder_hour)
   where reminder_auto
  $$
);
