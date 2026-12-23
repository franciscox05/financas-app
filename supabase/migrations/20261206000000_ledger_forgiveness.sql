-- Dívida perdoada: um movimento do conta-corrente que zera a ficha do amigo sem
-- mexer em nenhuma conta. A coluna marca os que devem contar nos totais do mês
-- (perdoar o que te devem = gasto teu; ser perdoado = ganho), no dia do registo.
-- Só acrescenta uma coluna com valor por omissão: nada do que existe muda.
alter table public.ledger_entries
  add column if not exists is_forgiveness boolean not null default false;
