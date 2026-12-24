# Stingy

App de finanças pessoais para o telemóvel, em português e inglês. É uma PWA: abre no browser e instala-se no ecrã principal.

- **Registo**: gastos, ganhos e transferências, compras divididas em partes, recorrentes e pesquisa em todo o histórico.
- **Balanço**: o mês por categoria, a comparação com o mês anterior, o calendário e o relatório em PDF.
- **O teu ano em histórias** (`/ano/2026`, a partir de dezembro): o ano de cada pessoa contado com os registos dela. Acaba numa imagem para partilhar, feita no telemóvel e sem valores.
- **Património**: o saldo de cada conta, com liquidez e investimento em separado.
- **Amigos**: uma conta-corrente por pessoa. Quando as duas pessoas têm conta e se ligam, cada movimento é confirmado pelos dois lados.
- **Gestão**: contas, categorias, orçamentos, recorrentes, regras e importação de extratos.

## Tecnologia

- React 19, Vite 8 e Tailwind CSS 4, com `vite-plugin-pwa` (o service worker está em `src/sw.js`).
- Supabase: Postgres com RLS, autenticação, tempo real, armazenamento (fotografias de perfil) e Edge Functions (notificações).
- Alojamento na Vercel.

## Correr localmente

```bash
npm install
cp .env.example .env.local   # URL e chave pública do projeto Supabase
npm run dev
```

Em desenvolvimento, `/galeria.html` mostra os componentes com dados inventados, sem sessão nem base de dados.

Para trabalhar sem tocar na base de dados de produção, `supabase start` cria uma local, vazia e com todas as migrações. O endereço e a chave para o `.env.local` aparecem em `supabase status`.

## Testes

| Comando | O que verifica |
| --- | --- |
| `npm run lint` | Erros de código |
| `npm test` | A lógica em `src/lib`, os textos nas duas línguas e o guia da app |
| `npm run test:db` | As funções e as permissões da base de dados (`supabase/tests/*.sql`), na base de dados local |
| `npm run test:ecra` | O percurso de uma pessoa nova na app, desde criar a conta até a apagar, na base de dados local |

O GitHub corre tudo isto em cada pull request e em cada publicação na `main` (`.github/workflows/verificar.yml`). A Vercel corre o lint e os testes antes do build: se falharem, a versão anterior continua no ar.

## Regras do código

- **Saldos**: só `balanceAt()` (`src/lib/accountBalance.js`) calcula o saldo de uma conta, a partir do último saldo confirmado e dos movimentos seguintes. Nenhum saldo fica guardado como campo.
- **Movimentos com amigos**: quando contam para o saldo está em `entryCounts()` (`src/lib/ledgerMath.js`) e em `ledger_entry_counts` (base de dados). As duas têm de dizer o mesmo.
- **Gravações com vários passos** (compras divididas, empréstimos, devoluções, recorrentes, tudo o que envolve um amigo ligado): uma só função na base de dados, para nunca ficar metade gravada. O identificador é criado no telemóvel, por isso repetir um pedido cuja resposta se perdeu não duplica o registo (`src/lib/saveOnce.js`).
- **Textos**: em `src/i18n/locales/pt.js` e `en.js`, sempre nas duas. As mensagens que vêm da base de dados precisam também da versão inglesa em `src/lib/serverMessages.js`.
- **Notificações**: o texto nunca leva valores.

## Base de dados

O esquema está em `supabase/migrations`. As migrações aplicam-se à mão, uma a uma e por ordem, **antes** de publicar o código que precisa delas:

```bash
supabase db query --linked -f supabase/migrations/<ficheiro>.sql
```

O `supabase db push` não serve no projeto de produção: o histórico de migrações de lá não corresponde aos ficheiros.

No projeto Supabase, "Confirm email" tem de estar ativo (Authentication > Providers > Email). Os pedidos de amizade por email só chegam a contas com o email confirmado; sem isso, quem se registasse com o email de outra pessoa recebia os pedidos dela.

O email de recuperação de password está em `supabase/templates/recovery.html` e cola-se à mão no painel do Supabase.

## Notificações

As Edge Functions estão em `supabase/functions` e publicam-se com `supabase functions deploy <nome>`:

- `notify-user`: pedidos de amizade e movimentos com amigos. É chamada pela base de dados.
- `send-daily-reminder`: lembrete para quem ainda não registou nada no dia.
- `send-monthly-summary`: aviso de que o mês anterior fechou.
- `send-overdue-debts`: dívidas com a data limite passada.

As três últimas correm com o `pg_cron`. Precisam destes segredos:

- nas funções: `CRON_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT`;
- no Vault da base de dados: `anon_key` e `cron_secret` (o mesmo valor de `CRON_SECRET`).

## Publicar

1. Criar uma branch a partir da `main` e abrir um pull request.
2. Aplicar primeiro as migrações novas e as funções alteradas, se houver.
3. Fazer merge com "Create a merge commit". A Vercel publica a `main` sozinha.

As apps instaladas procuram a versão nova ao abrir e sempre que voltam ao ecrã, e mudam para ela quando não há nada por gravar.

## Outras pastas

- `pitch-video`: vídeos de apresentação, com um projeto próprio.
- `docs`: desenhos e planos das funcionalidades com amigos.
