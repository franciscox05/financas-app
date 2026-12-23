-- Duas coisas na vista `movements` (a lista do Registo), auditoria de 22/12/2026:
--
-- A12: o formulário pedia a hora também nas transferências, mas a tabela não a guardava. Coluna
--      `transfers.occurred_time`, e a vista passa a mostrá-la e a ordenar o dia por ela, como já
--      fazia nas transações.
-- B4:  a pesquisa só procurava na nota e distinguia acentos ("cafe" não encontrava "Café").
--      Coluna nova `search_text`: nota, nome do registo dividido, categoria, contas e amigo, em
--      minúsculas e sem acentos. É calculada ao ler, não ocupa espaço.
--
-- Só acrescenta colunas (no fim da vista): o cliente antigo continua a funcionar.
-- Sem chaves estrangeiras novas (partiam os pedidos do PostgREST a categories/accounts).

begin;

alter table public.transfers add column if not exists occurred_time time;

create or replace view public.movements
with (security_invoker = true) as
 SELECT t.id,
    t.user_id,
    'transaction'::text AS source,
    t.type,
    t.amount,
    t.account_id,
    a.name AS account_name,
    NULL::uuid AS counter_account_id,
    NULL::text AS counter_account_name,
    t.category_id,
    c.name AS category_name,
    false AS counts_as_expense,
    t.note,
    t.occurred_on,
    t.created_at,
    NULL::uuid AS friend_id,
    NULL::text AS friend_name,
    NULL::text AS ledger_status,
    NULL::text AS ledger_kind,
    t.occurred_time,
    COALESCE(((t.occurred_on + t.occurred_time) AT TIME ZONE 'Europe/Lisbon'::text), t.manual_sort_at, t.created_at) AS sort_at,
    t.group_id,
    t.refund_category_id,
    t.refund_of_transaction_id,
    translate(lower(concat_ws(' ', t.note, t.group_title, c.name, a.name)), 'áàâãäåāéèêëēíìîïīóòôõöōúùûüūçñýÿšž', 'aaaaaaaeeeeeiiiiioooooouuuuucnyysz') AS search_text
   FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
  WHERE NOT (EXISTS ( SELECT 1
           FROM ledger_entries le
          WHERE le.transaction_id = t.id AND le.status = 'cancel_requested'::text AND le.cancel_requested_by = t.user_id))
UNION ALL
 SELECT tr.id,
    tr.user_id,
    'transfer'::text AS source,
        CASE
            WHEN tr.counts_as_expense THEN 'expense'::text
            ELSE 'transfer'::text
        END AS type,
    tr.amount,
    tr.from_account_id AS account_id,
    fa.name AS account_name,
    tr.to_account_id AS counter_account_id,
    ta.name AS counter_account_name,
    tr.category_id,
    tc.name AS category_name,
    tr.counts_as_expense,
    tr.note,
    tr.occurred_on,
    tr.created_at,
    NULL::uuid AS friend_id,
    NULL::text AS friend_name,
    NULL::text AS ledger_status,
    NULL::text AS ledger_kind,
    tr.occurred_time,
    COALESCE(((tr.occurred_on + tr.occurred_time) AT TIME ZONE 'Europe/Lisbon'::text), tr.manual_sort_at, tr.created_at) AS sort_at,
    NULL::uuid AS group_id,
    NULL::uuid AS refund_category_id,
    NULL::uuid AS refund_of_transaction_id,
    translate(lower(concat_ws(' ', tr.note, tc.name, fa.name, ta.name)), 'áàâãäåāéèêëēíìîïīóòôõöōúùûüūçñýÿšž', 'aaaaaaaeeeeeiiiiioooooouuuuucnyysz') AS search_text
   FROM transfers tr
     LEFT JOIN accounts fa ON fa.id = tr.from_account_id
     LEFT JOIN accounts ta ON ta.id = tr.to_account_id
     LEFT JOIN categories tc ON tc.id = tr.category_id
UNION ALL
 SELECT e.id,
    e.user_id,
    'ledger'::text AS source,
        CASE
            WHEN
            CASE e.kind
                WHEN 'paid_for_them'::text THEN e.amount
                WHEN 'repaid_to_them'::text THEN e.amount
                ELSE - e.amount
            END > 0::numeric THEN 'income'::text
            ELSE 'expense'::text
        END AS type,
    abs(
        CASE e.kind
            WHEN 'paid_for_them'::text THEN e.amount
            WHEN 'repaid_to_them'::text THEN e.amount
            ELSE - e.amount
        END) AS amount,
    NULL::uuid AS account_id,
    NULL::text AS account_name,
    NULL::uuid AS counter_account_id,
    NULL::text AS counter_account_name,
    NULL::uuid AS category_id,
    NULL::text AS category_name,
    false AS counts_as_expense,
    e.note,
    e.occurred_on,
    e.created_at,
    e.friend_id,
    f.name AS friend_name,
    e.status AS ledger_status,
    e.kind AS ledger_kind,
    NULL::time without time zone AS occurred_time,
    e.created_at AS sort_at,
    NULL::uuid AS group_id,
    NULL::uuid AS refund_category_id,
    NULL::uuid AS refund_of_transaction_id,
    translate(lower(concat_ws(' ', e.note, f.name)), 'áàâãäåāéèêëēíìîïīóòôõöōúùûüūçñýÿšž', 'aaaaaaaeeeeeiiiiioooooouuuuucnyysz') AS search_text
   FROM ledger_entries e
     JOIN friends f ON f.id = e.friend_id
  WHERE NOT e.hidden_from_feed AND e.transaction_id IS NULL AND (e.status = 'confirmed'::text OR e.status = 'cancel_requested'::text AND e.cancel_requested_by <> e.user_id OR (e.status = ANY (ARRAY['pending'::text, 'declined'::text])) AND e.created_by = e.user_id);

commit;
