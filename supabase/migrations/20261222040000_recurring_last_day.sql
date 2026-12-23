-- Recorrentes em qualquer dia do mês. Até aqui só de 1 a 28; agora também 29, 30 e 31, que nos meses
-- mais curtos caem no último dia (a data é calculada na app, em src/lib/recurring.js).
alter table public.recurring_transactions
  drop constraint if exists recurring_transactions_day_of_month_check;
alter table public.recurring_transactions
  add constraint recurring_transactions_day_of_month_check check (day_of_month between 1 and 31);
