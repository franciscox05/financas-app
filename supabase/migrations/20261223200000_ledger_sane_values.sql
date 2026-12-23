-- `NaN` passa em `amount > 0` (para o Postgres é maior do que qualquer número) e uma data infinita passa em
-- `date`. Num movimento partilhado isso ficava também do lado da outra pessoa: a soma do saldo passava a dar
-- erro e ela já não conseguia desligar-se nem apagar a conta (revisão de segurança de 23/12/2026).
alter table public.ledger_entries
  add constraint ledger_entries_sane_values
  check (amount <> 'NaN'::numeric and isfinite(occurred_on) and (due_on is null or isfinite(due_on)));
