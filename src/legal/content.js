// Termos e privacidade: VERSÃO PROVISÓRIA. Só factos tirados do código (base em
// Cerebro/Projetos/FinancasApp/material/privacidade_termos_rascunho_2026-11-21.md).
// O texto final é do Francisco: substituir aqui, mantendo a mesma forma
// ({ title, updated, sections: [{ heading, items }] }) em pt e en.
export const LEGAL = {
  pt: {
    terms: {
      title: 'Termos de utilização',
      updated: '23 de dezembro de 2026',
      sections: [
        {
          heading: 'O que é a Stingy',
          items: [
            'Uma app para registares e organizares as tuas finanças pessoais: contas, movimentos, categorias, orçamentos e o que emprestas ou te emprestam.',
            'Os valores são os que tu registas ou importas de um extrato. A app não se liga ao teu banco e não faz pagamentos.',
          ],
        },
        {
          heading: 'A tua conta',
          items: [
            'Entras com email e palavra-passe. A palavra-passe é gerida pelo Supabase Auth e a app nunca a vê.',
            'Podes exportar todos os teus dados em Definições > Os teus dados.',
            'Podes apagar a conta e tudo o que está nela em Definições > Apagar a minha conta. Os amigos ligados a ti ficam com os movimentos deles.',
          ],
        },
        {
          heading: 'Amigos',
          items: [
            'Quando ligas um amigo, essa pessoa vê os movimentos que partilham (empréstimos, devoluções e divisões) e pode confirmá-los ou recusá-los.',
          ],
        },
        {
          heading: 'Por definir',
          items: ['Responsável, idade mínima, lei aplicável e condições de uso ainda estão a ser escritos.'],
        },
      ],
    },
    privacy: {
      title: 'Política de privacidade',
      updated: '23 de dezembro de 2026',
      sections: [
        {
          heading: 'O que guardamos',
          items: [
            'Conta: email e palavra-passe (gerida pelo Supabase Auth).',
            'Perfil: nome, telefone (para o MB WAY e para os amigos te encontrarem) e foto, se a puseres.',
            'Finanças: contas, acertos de saldo, movimentos, transferências, categorias e regras, orçamentos, objetivos, recorrentes e notas.',
            'Amigos: pedidos e ligações, empréstimos e devoluções partilhados.',
            'Notificações: a subscrição push do aparelho, se as ativares.',
            'Definições: tema, como contam os empréstimos e que notificações queres receber.',
          ],
        },
        {
          heading: 'O que fica só no teu aparelho',
          items: [
            'Valores escondidos e o bloqueio com Face ID (a chave fica no aparelho e nunca é enviada).',
            'Uma cópia do que viste da última vez, para a app abrir depressa e sem rede. Apaga-se quando terminas sessão.',
          ],
        },
        {
          heading: 'Serviços usados',
          items: [
            'Supabase: base de dados e contas.',
            'Vercel: alojamento da app.',
            'Serviço de notificações do navegador ou da Apple (Web Push), se ativares as notificações.',
            'Sentry (registo de erros), só se estiver configurado: sem IP, sem dados teus e sem gravação de sessão.',
          ],
        },
        {
          heading: 'Os teus direitos',
          items: [
            'Podes exportar todos os teus dados em Definições > Os teus dados.',
            'Podes apagar a conta e tudo o que está nela em Definições > Apagar a minha conta. Os amigos ligados a ti ficam com os movimentos deles.',
            'Não há publicidade nem venda ou partilha de dados com terceiros para fins comerciais.',
          ],
        },
        {
          heading: 'Por definir',
          items: ['Responsável pelos dados, contacto e prazo de conservação ainda estão a ser escritos.'],
        },
      ],
    },
  },
  en: {
    terms: {
      title: 'Terms of use',
      updated: '23 December 2026',
      sections: [
        {
          heading: 'What Stingy is',
          items: [
            'An app to log and organise your personal finances: accounts, transactions, categories, budgets and what you lend or borrow.',
            'The amounts are the ones you log or import from a statement. The app does not connect to your bank and makes no payments.',
          ],
        },
        {
          heading: 'Your account',
          items: [
            'You sign in with email and password. The password is handled by Supabase Auth and the app never sees it.',
            'You can export all your data in Settings > Your data.',
            'You can delete the account and everything in it in Settings > Delete my account. Friends linked to you keep their own entries.',
          ],
        },
        {
          heading: 'Friends',
          items: [
            'When you link a friend, they see the entries you share with them (loans, repayments and splits) and can confirm or decline them.',
          ],
        },
        {
          heading: 'To be defined',
          items: ['Controller, minimum age, applicable law and conditions of use are still being written.'],
        },
      ],
    },
    privacy: {
      title: 'Privacy policy',
      updated: '23 December 2026',
      sections: [
        {
          heading: 'What we store',
          items: [
            'Account: email and password (handled by Supabase Auth).',
            'Profile: name, phone (for MB WAY and so friends can find you) and photo, if you add one.',
            'Finances: accounts, balance adjustments, transactions, transfers, categories and rules, budgets, goals, recurring items and notes.',
            'Friends: requests and links, shared loans and repayments.',
            'Notifications: the device push subscription, if you turn them on.',
            'Settings: theme, how loans count and which notifications you want.',
          ],
        },
        {
          heading: 'What stays on your device',
          items: [
            'Hidden amounts and the Face ID lock (the key stays on the device and is never sent).',
            'A copy of what you last saw, so the app opens fast and without a connection. It is cleared when you sign out.',
          ],
        },
        {
          heading: 'Services used',
          items: [
            'Supabase: database and accounts.',
            'Vercel: app hosting.',
            'Browser or Apple notification service (Web Push), if you turn notifications on.',
            'Sentry (error reporting), only if configured: no IP, none of your data and no session recording.',
          ],
        },
        {
          heading: 'Your rights',
          items: [
            'You can export all your data in Settings > Your data.',
            'You can delete the account and everything in it in Settings > Delete my account. Friends linked to you keep their own entries.',
            'There is no advertising and no selling or sharing of data with third parties for commercial purposes.',
          ],
        },
        {
          heading: 'To be defined',
          items: ['Data controller, contact and retention period are still being written.'],
        },
      ],
    },
  },
}
