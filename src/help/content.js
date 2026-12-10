// Guia "Como usar a Stingy" (Definições > Como usar a Stingy, rota /ajuda).
// Só descreve o que a app faz hoje, com os nomes dos botões tal como
// aparecem; quando um ecrã mudar, atualizar aqui também. O Francisco pode
// reescrever o texto à vontade: a página só mostra o que estiver aqui.
//
// Cada tema: `when` (para que serve), `steps` (passos numerados), `example`
// (opcional, um caso real) e `notes` (opcional, o que convém saber).
export const HELP = {
  pt: {
    title: 'Como usar a Stingy',
    intro: 'Toca num tema para veres o passo a passo. Não há uma forma certa: usa só o que te der jeito.',
    labels: { when: 'Para que serve', steps: 'Como se faz', example: 'Exemplo', notes: 'Bom saber' },
    tipsTitle: 'Dicas para um bom registo',
    tips: [
      'Regista logo que pagas. Mais tarde já não te lembras do valor certo.',
      'O valor de um registo é o que saiu (ou entrou) da conta. Assim o saldo da app bate com o do banco.',
      'Uma compra é um registo. Se tem coisas diferentes, usa "Dividir em partes" em vez de criar vários registos.',
      'Se pagaste algo que é de outra pessoa, marca essa parte como dela. Não conta como gasto teu e fica na ficha dela.',
      'Usa sempre a mesma nota para a mesma coisa (ex. "Café"). A app aprende e sugere a categoria e o valor.',
      'Põe a hora quando a ordem do dia importa. Sem hora, podes ordenar à mão.',
      'Uma vez por mês, acerta o saldo das contas com o valor real do banco.',
    ],
    sections: [
      {
        heading: 'Começar: contas e categorias',
        when: 'Preparar a app uma vez: onde está o teu dinheiro e como o queres arrumar.',
        steps: [
          'Abre Gestão (último ícone em baixo).',
          'Em Contas, cria as contas que usas: a conta à ordem, o dinheiro vivo ("Dinheiro"), a poupança, os investimentos.',
          'Em cada conta, carrega no botão de atualizar saldo e escreve quanto tens lá hoje. Confirma.',
          'Em Categorias, revê as de Gasto e de Ganho: podes criar, mudar o nome ou apagar.',
        ],
        notes: [
          'A partir do saldo que escreveste, a app soma e subtrai os registos sozinha.',
          'Uma categoria pode ser marcada como poupança/investimento ou como empréstimo/devolução. As de empréstimo não contam como gasto nem ganho do mês.',
        ],
      },
      {
        heading: 'Registar um gasto ou um ganho',
        when: 'O dia a dia: o café, o supermercado, a mesada, o salário.',
        steps: [
          'No Registo (primeiro ícone), escolhe Gasto ou Ganho no topo do cartão.',
          'Escreve o valor.',
          'Escolhe a categoria e a conta de onde saiu (ou para onde entrou) o dinheiro.',
          'A data já vem com hoje. Se quiseres, toca em "Agora (definir hora)".',
          'Escreve uma nota curta (ex. "Café") e carrega em Registar.',
        ],
        example: 'Café de 0,65 € pago com cartão: Gasto, 0,65, Alimentação, Conta à Ordem, nota "Café".',
        notes: [
          'Ao escreveres a nota, a app sugere a categoria e o valor com base no que já registaste.',
          'Para mudar ou apagar um registo, toca nele na lista. Depois de apagar ainda aparece "Desfazer".',
        ],
      },
      {
        heading: 'Dividir uma compra em partes',
        when: 'Uma só compra (um só pagamento) com coisas de categorias diferentes, ou em que parte é de outra pessoa.',
        steps: [
          'No Registo escreve o valor total que pagaste, a conta e a nota da compra.',
          'Carrega em "Dividir em partes". Aparece uma primeira parte com o valor todo.',
          'Baixa o valor dessa parte para o que é dela e escolhe a categoria.',
          'Carrega em "Adicionar parte": a nova já vem com o resto do valor.',
          'Em cada parte, escolhe uma categoria tua ou, em "Paguei por alguém", a pessoa.',
          'Quando aparecer "Bate certo com…", carrega em Registar.',
        ],
        example: 'Pagaste 15,20 €: capa do volante 9,00 € (Lazer) + pia do cão da avó 6,20 € (Avó). Só os 9,00 € contam como gasto teu; os 6,20 € ficam na ficha da avó como dinheiro que te deve.',
        notes: [
          'Num registo que já existe: toca nele na lista e carrega em "Dividir em partes". As partes têm de somar o total do registo.',
          'Na lista cada parte aparece como "Parte 1 de 2 · total…". Toca em "Ver partes" para mudar.',
          'A conta, a data e a hora são do registo todo. Para voltar a ter um só registo, tira partes até ficar uma.',
          'A parte de uma pessoa, depois de criada, muda-se na ficha dessa pessoa.',
        ],
      },
      {
        heading: 'Pagaste uma conta com amigos',
        when: 'Um jantar ou uma compra em que pagaste tudo e cada um te deve a sua parte.',
        steps: [
          'No Registo, Gasto, escreve o total e a nota.',
          'Carrega em "Dividir em partes". A primeira parte é a tua.',
          'Em cada parte seguinte escolhe a pessoa (ou "+ Novo amigo…") e escreve o que deve. Se for tudo igual, "Dividir por igual".',
          'Cada parte precisa de uma descrição. Carrega em Registar.',
        ],
        example: 'Jantar de 30 € a três: três partes, a tua e as dos dois amigos, com "Dividir por igual". Ficam 10 € para cada um e só os teus 10 € contam como gasto.',
        notes: [
          'Também dá para registar na ficha da pessoa: Amigos, abre a pessoa, "Nova dívida".',
          'Se essa pessoa usar a Stingy e tiverem ligação, recebe o pedido para confirmar.',
        ],
      },
      {
        heading: 'Quando te devolvem o dinheiro',
        when: 'Alguém te paga o que devia, às vezes mais ou menos do que devia.',
        steps: [
          'Abre Amigos e toca na pessoa.',
          'Carrega em "Devolveu-me". O valor em dívida já vem escrito: muda se te deu outro valor.',
          'Se há várias dívidas, em "Que dívida paga primeiro?" podes escolher uma (por exemplo a mais recente). Sem escolha, paga as mais antigas.',
          'Vês "Este dinheiro paga:" com as coisas que ficam pagas.',
          'Se deu a mais, escolhe "Fico com a diferença (foi uma oferta)" ou "Fico a dever-lhe…". Se escolheste uma dívida, o que sobra pode pagar as outras ou ficar como ganho.',
          'Se deu a menos, escolhe se o resto continua a faltar ou se ficam quites.',
          'Em "Como foi pago?" escolhe "Entrou numa conta tua" (e qual) ou "Descontado noutra coisa". Guarda.',
        ],
        example: 'A avó devia 6,90 € e deu-te 20 € em dinheiro: "Este dinheiro paga" mostra a pia (6,20 € + 0,70 €) e "Sobra 13,10 €". Escolhes "Fico com a diferença" e a conta Dinheiro: os 13,10 € contam como ganho.',
        notes: [
          'Se te devolveu numa transferência ou MB Way, escolhe a conta onde entrou.',
          'Também dá para registar daqui do Registo: em Ganho, "Um amigo pagou-te uma dívida?" (ou, em Gasto, "Pagaste a um amigo a quem devias?"). Escolhes a pessoa e aparece a mesma folha.',
          'Quando um amigo paga algo por ti ("Pagou por mim"), esse gasto conta nos teus Gastos só no dia em que lhe pagas, na categoria que escolheste. Se ele te perdoar a dívida, não conta.',
          'Se és tu a perdoar o que te devem ("Perdoar dívida" na ficha), conta como gasto teu, no dia em que a dívida foi registada.',
        ],
      },
      {
        heading: 'Emprestaste dinheiro a um amigo',
        when: 'Deste dinheiro a um amigo (por exemplo, para uma compra dele) e ele vai devolver-to.',
        steps: [
          'Abre Amigos e toca na pessoa.',
          'Carrega em "Nova dívida" e escolhe "Emprestei-lhe dinheiro".',
          'Escreve o valor, escolhe a conta de onde saiu o dinheiro e guarda.',
        ],
        example: 'Deste 10 € ao Tiago. A conta desce 10 €, mas não é gasto teu: o Tiago fica a dever-te 10 €. Quando ele te devolver, regista a devolução na ficha dele e o dinheiro volta à conta (também não é ganho).',
        notes: [
          'No Balanço aparece em "Emprestado" e, quando ele devolve, em "Recebido de volta".',
          'Se pagaste uma compra dele (um bilhete, um almoço), usa "Paguei uma compra dele": fica igual na tua conta.',
          'Se o amigo estiver ligado a uma conta Stingy, recebe o pedido para confirmar e, ao aceitar, escolhe a conta onde o dinheiro entrou. Para ele também não conta como ganho nem como gasto.',
        ],
      },
      {
        heading: 'Um amigo emprestou-te dinheiro',
        when: 'Um amigo transferiu-te dinheiro para ficares com ele (não pagou uma compra tua).',
        steps: [
          'Abre Amigos e toca na pessoa.',
          'Carrega em "Nova dívida" e escolhe "Emprestou-me dinheiro".',
          'Escreve o valor, escolhe a conta onde o dinheiro entrou e guarda.',
        ],
        example: 'O Rui transferiu-te 100 €. Ficas a dever-lhe 100 €. A conta sobe 100 €, mas não é ganho nem gasto. Quando lhe pagares, escolhes "Pagaste a um amigo a quem devias" no Registo: também não conta como gasto.',
        notes: [
          'No Balanço aparece em "Emprestaram-te" e, quando pagas, em "Pagaste a amigos".',
          'Se o amigo pagou uma compra tua (um jantar, um bilhete), usa antes "Pagou por mim", que conta como gasto teu quando lhe pagares.',
          'Se o amigo estiver ligado a uma conta Stingy, recebe o pedido para confirmar e, ao aceitar, escolhe a conta de onde saiu o dinheiro.',
        ],
      },
      {
        heading: 'Uma loja devolveu-te o dinheiro de uma compra',
        when: 'Compraste uma peça, devolveste-a e a loja reembolsou-te (o dinheiro voltou à conta).',
        steps: [
          'No Registo, escolhe Ganho e escreve o valor que te devolveram.',
          'Carrega em "É o reembolso de uma compra?".',
          'Em "Reembolso de que gasto?" escolhe a categoria da compra (por exemplo Vestuário). Carrega em Registar.',
        ],
        example: 'Compraste uma camisola de 40 € em janeiro e devolveram-te os 40 € em fevereiro. Em fevereiro o gasto de Vestuário desce 40 €. O saldo do mês sobe 40 € e os Ganhos não mudam.',
        notes: [
          'O reembolso não conta como ganho: só desce o gasto da categoria, no mês em que o dinheiro entra. Em janeiro o gasto da camisola continua lá.',
          'Não uses "Devoluções" para isto: essa categoria é só para o dinheiro que amigos te devolvem.',
          'Um reembolso que já registaste como ganho: abre-o na lista, escolhe a categoria em "Reembolso de que gasto?" e guarda.',
        ],
      },
      {
        heading: 'Mover dinheiro entre as tuas contas',
        when: 'Levantar dinheiro, pôr na poupança, investir.',
        steps: [
          'No Registo escolhe Transferência.',
          'Escreve o valor, a "Conta origem" e a "Conta destino".',
          'Se quiseres que conte como gasto do mês (ex. investir), marca "Conta como gasto do mês".',
          'Carrega em Transferir.',
        ],
        example: 'Levantar 20 € no multibanco: Transferência de Conta à Ordem para Dinheiro. Não é gasto, o dinheiro só mudou de sítio.',
      },
      {
        heading: 'Encontrar e ordenar registos',
        when: 'Procurar um registo antigo ou pôr os registos do dia pela ordem certa.',
        steps: [
          'No Registo, desce até à lista e escolhe o mês nas setas.',
          'Pesquisa por texto ("café"), por valor (">20") ou por mês ("maio 2025"), e carrega Enter.',
          'Usa os filtros de tipo, conta e categoria para afinar.',
          'Para ordenar, carrega em "Ordenar", arrasta pela pega dentro do mesmo dia e carrega em "Concluído".',
        ],
        notes: [
          'Os registos com hora ficam sempre pela ordem da hora; só os sem hora se arrastam.',
        ],
      },
      {
        heading: 'Balanço e empréstimos',
        when: 'Ver como correu o mês e o dinheiro emprestado.',
        steps: [
          'Abre Balanço (segundo ícone) e escolhe o mês.',
          'Vês os ganhos, os gastos e o que sobra, por categoria.',
          'Toca em "Emprestado", "Recebido de volta" (ou "Pagaste a amigos") para ver a quem, quando e quanto, e que dívida cada pagamento pagou.',
        ],
        notes: [
          'Em Definições, "Empréstimos a amigos" escolhe se esse dinheiro fica à parte (recomendado) ou entra nos ganhos e gastos.',
        ],
      },
      {
        heading: 'Gastos que se repetem todos os meses',
        when: 'Renda, mesada, ginásio, subscrições.',
        steps: [
          'Abre Gestão e vai a Recorrentes.',
          'Carrega em "Novo recorrente": tipo, valor, conta, categoria, nota e dia do mês (1 a 28). Guarda.',
          'Nesse dia aparece no Registo em "Por lançar este mês". Carrega em "Lançar", ou em "Já registei" se já o tinhas posto.',
        ],
        notes: ['Podes pausar um recorrente sem o apagar.'],
      },
      {
        heading: 'Orçamentos',
        when: 'Pôr um limite por mês numa categoria de gasto.',
        steps: [
          'Abre Gestão e vai a Orçamentos.',
          'Escreve o limite ao lado de cada categoria. Deixa vazio para não ter limite.',
        ],
        notes: ['As categorias de empréstimo não têm orçamento: não são consumo.'],
      },
      {
        heading: 'Importar o extrato do banco',
        when: 'Trazer de uma vez os movimentos do banco, em vez de os escrever.',
        steps: [
          'No site ou app do banco, exporta os movimentos em CSV.',
          'Abre Gestão, Ferramentas avançadas, "Importar extrato bancário (CSV)", e escolhe o ficheiro.',
          'Confirma quais são as colunas da data, do valor e da descrição.',
          'Revê cada movimento: categoria e conta. Os que já estão registados vêm desmarcados.',
          'Importa os que ficaram marcados.',
        ],
        notes: [
          'As "Regras de categorização" (ex. "gas" para Transporte) escolhem a categoria sozinhas ao importar.',
          '"Corrigir categorias em massa" muda de uma vez a categoria de vários registos com a mesma nota.',
        ],
      },
      {
        heading: 'Privacidade e segurança',
        when: 'Esconder os valores ou proteger a app.',
        steps: [
          'Toca no olho no topo do ecrã para esconder ou mostrar os valores.',
          'Em Definições, Segurança, liga "Bloquear com Face ID" para a app pedir Face ID, impressão digital ou código ao abrir.',
          'Em Definições, "Os teus dados", carrega em "Exportar todos os dados" para guardares uma cópia.',
        ],
      },
    ],
  },
  en: {
    title: 'How to use Stingy',
    intro: 'Tap a topic to see the steps. There is no single right way: use only what helps you.',
    labels: { when: 'What it is for', steps: 'How to do it', example: 'Example', notes: 'Good to know' },
    tipsTitle: 'Tips for good records',
    tips: [
      'Record right after you pay. Later you won’t remember the exact amount.',
      'An entry’s amount is what left (or came into) the account. That keeps the app balance equal to the bank’s.',
      'One purchase is one entry. If it has different things, use "Split into parts" instead of several entries.',
      'If you paid for something that is someone else’s, mark that part as theirs. It doesn’t count as your expense and goes on their page.',
      'Always use the same note for the same thing (e.g. "Coffee"). The app learns and suggests category and amount.',
      'Add the time when the order of the day matters. Without a time, you can reorder by hand.',
      'Once a month, match your account balances to the real bank balance.',
    ],
    sections: [
      {
        heading: 'Getting started: accounts and categories',
        when: 'Set up the app once: where your money is and how you want to sort it.',
        steps: [
          'Open Manage (last icon at the bottom).',
          'In Accounts, create the accounts you use: current account, cash, savings, investments.',
          'For each account, tap the update balance button and enter how much it has today. Confirm.',
          'In Categories, review the Expense and Income ones: you can create, rename or delete.',
        ],
        notes: [
          'From the balance you entered, the app adds and subtracts entries by itself.',
          'A category can be marked as savings/investment or as lending/repayment. Lending ones don’t count as monthly income or expense.',
        ],
      },
      {
        heading: 'Record an expense or income',
        when: 'Day to day: coffee, groceries, allowance, salary.',
        steps: [
          'On Record (first icon), pick Expense or Income at the top of the card.',
          'Enter the amount.',
          'Pick the category and the account the money left (or came into).',
          'The date defaults to today. Optionally tap to set the time.',
          'Write a short note (e.g. "Coffee") and tap Record.',
        ],
        example: '€0.65 coffee paid by card: Expense, 0.65, Food, current account, note "Coffee".',
        notes: [
          'As you type the note, the app suggests category and amount from what you recorded before.',
          'To change or delete an entry, tap it in the list. After deleting, "Undo" still shows up.',
        ],
      },
      {
        heading: 'Split a purchase into parts',
        when: 'One purchase (one payment) with things in different categories, or where part belongs to someone else.',
        steps: [
          'On Record enter the total you paid, the account and the note.',
          'Tap "Split into parts". A first part shows up with the whole amount.',
          'Lower that part to its own amount and pick the category.',
          'Tap "Add part": the new one comes with the rest.',
          'In each part pick one of your categories or, under "Paid for someone", the person.',
          'When "Matches…" shows up, tap Record.',
        ],
        example: 'You paid €15.20: steering wheel cover €9.00 (Leisure) + grandma’s dog bowl €6.20 (Grandma). Only €9.00 counts as your expense; €6.20 goes on grandma’s page as money she owes you.',
        notes: [
          'For an existing entry: tap it in the list and tap "Split into parts". The parts must add up to the entry total.',
          'In the list each part shows as "Part 1 of 2 · total…". Tap "See parts" to change them.',
          'Account, date and time belong to the whole entry. To have a single entry again, remove parts until one is left.',
          'A person’s part, once created, is changed on that person’s page.',
        ],
      },
      {
        heading: 'You paid a bill with friends',
        when: 'A dinner or purchase where you paid everything and each person owes you their share.',
        steps: [
          'On Record, Expense, enter the total and the note.',
          'Tap "Split into parts". The first part is yours.',
          'On each next part pick the person (or "+ New friend…") and enter what they owe. If it’s all equal, "Split equally".',
          'Each part needs a description. Tap Record.',
        ],
        example: '€30 dinner for three: three parts, yours and the two friends’, with "Split equally". €10 each, and only your €10 counts as expense.',
        notes: [
          'You can also record it on the person’s page: Friends, open the person, "New debt".',
          'If the friend uses Stingy and you are connected, they get a request to confirm.',
        ],
      },
      {
        heading: 'When you get paid back',
        when: 'Someone pays you what they owed, sometimes more or less.',
        steps: [
          'Open Friends and tap the person.',
          'Tap "Paid me back". The amount owed is filled in: change it if they gave a different amount.',
          'If there are several debts, "Which debt does it pay first?" lets you pick one (for example the newest). With no choice it pays the oldest.',
          'You see "This money pays for:" with what gets paid.',
          'If they gave more, choose to keep the difference (a gift) or that you owe it to them. If you picked a debt, what’s left can pay the other debts or stay as income.',
          'If they gave less, choose whether the rest is still owed or you call it even.',
          'Under how it was paid, choose the account it went into or "Deducted from something else". Save.',
        ],
        example: 'Grandma owed €6.90 and gave you €20 cash: "This money pays for" shows the bowl (€6.20 + €0.70) and €13.10 left over. Keep the difference, account Cash: the €13.10 counts as income.',
        notes: [
          'If they paid back by transfer, pick the account it went into.',
          'You can also record it from Record: on Income, "Did a friend pay you a debt?" (or, on Expense, "Did you pay a friend you owed?"). Pick the person and the same sheet opens.',
          'When a friend pays something for you ("Paid for me"), that spending counts in your Expenses only on the day you pay them back, in the category you chose. If they forgive the debt, it doesn’t count.',
          'If you forgive what you’re owed ("Forgive debt" on their page), it counts as your expense on the day the debt was recorded.',
        ],
      },
      {
        heading: 'You lent a friend money',
        when: 'You gave a friend money (for example for a purchase of theirs) and they will pay you back.',
        steps: [
          'Open Friends and tap the person.',
          'Tap "New debt" and choose "I lent them money".',
          'Enter the amount, pick the account it came from and save.',
        ],
        example: 'You gave Tiago €10. The account goes down €10, but it is not your spending: Tiago owes you €10. When he pays you back, record it on his page and the money returns to the account (not income either).',
        notes: [
          'On the Overview it shows as "Lent" and, when they pay back, as "Paid back".',
          'If you paid for something of theirs (a ticket, lunch), use "I paid for something of theirs": it is the same for your account.',
          'If the friend is linked to a Stingy account, they get a request to confirm and, when they accept, pick the account the money went into. For them it is not income or spending either.',
        ],
      },
      {
        heading: 'A friend lent you money',
        when: 'A friend sent you money for you to keep (they did not pay for something of yours).',
        steps: [
          'Open Friends and tap the person.',
          'Tap "New debt" and choose "Lent me money".',
          'Enter the amount, pick the account it went into and save.',
        ],
        example: 'Rui sent you €100. You owe him €100. The account goes up €100, but it is not income or spending. When you pay him back, choose "Did you pay a friend you owed?" on Record: that does not count as spending either.',
        notes: [
          'On the Overview it shows as "Borrowed from friends" and, when you pay, as "Paid to friends".',
          'If the friend paid for something of yours (a dinner, a ticket), use "Paid for me" instead: it counts as your spending when you pay them back.',
          'If the friend is linked to a Stingy account, they get a request to confirm and, when they accept, pick the account the money came from.',
        ],
      },
      {
        heading: 'A shop refunded you for a purchase',
        when: 'You bought something, returned it and the shop gave your money back.',
        steps: [
          'On Record, choose Income and enter the amount you got back.',
          'Tap "Is it a refund for a purchase?".',
          'Under "Refund of which spending?" pick the category of the purchase (for example Clothing). Tap Record.',
        ],
        example: 'You bought a €40 sweater in January and got €40 back in February. In February the Clothing spending drops by €40. The month balance goes up €40 and Income doesn’t change.',
        notes: [
          'A refund doesn’t count as income: it only lowers that category’s spending, in the month the money comes in. January still shows the sweater.',
          'Don’t use "Repayments" for this: that category is only for money friends pay back.',
          'A refund you already recorded as income: open it in the list, pick the category under "Refund of which spending?" and save.',
        ],
      },
      {
        heading: 'Move money between your accounts',
        when: 'Withdrawing cash, saving, investing.',
        steps: [
          'On Record pick Transfer.',
          'Enter the amount, the source account and the destination account.',
          'If it should count as this month’s expense (e.g. investing), tick "Counts as a monthly expense".',
          'Tap Transfer.',
        ],
        example: 'Withdrawing €20: Transfer from current account to Cash. Not an expense, the money just moved.',
      },
      {
        heading: 'Find and reorder entries',
        when: 'Find an old entry or put the day’s entries in the right order.',
        steps: [
          'On Record, scroll to the list and pick the month with the arrows.',
          'Search by text ("coffee"), amount (">20") or month ("may 2025"), and press Enter.',
          'Use the type, account and category filters to narrow it down.',
          'To reorder, tap "Reorder", drag by the handle within the same day and tap done.',
        ],
        notes: ['Entries with a time always follow the time; only those without a time can be dragged.'],
      },
      {
        heading: 'Overview and lending',
        when: 'See how the month went and the money you lent.',
        steps: [
          'Open Overview (second icon) and pick the month.',
          'You see income, expenses and what’s left, by category.',
          'Tap "Lent", "Paid back" (or "Paid to friends") to see to whom, when and how much, and which debt each payment paid.',
        ],
        notes: ['In Settings, "Loans to friends" sets whether that money stays apart (recommended) or counts in income and expenses.'],
      },
      {
        heading: 'Monthly recurring entries',
        when: 'Rent, allowance, gym, subscriptions.',
        steps: [
          'Open Manage and go to Recurring.',
          'Tap to add one: type, amount, account, category, note and day of the month (1 to 28). Save.',
          'On that day it shows on Record under the items to launch this month. Launch it, or mark it as already recorded.',
        ],
        notes: ['You can pause a recurring entry without deleting it.'],
      },
      {
        heading: 'Budgets',
        when: 'Set a monthly limit for an expense category.',
        steps: ['Open Manage and go to Budgets.', 'Enter the limit next to each category. Leave it empty for no limit.'],
        notes: ['Lending categories have no budget: they are not spending.'],
      },
      {
        heading: 'Import your bank statement',
        when: 'Bring in the bank’s movements at once instead of typing them.',
        steps: [
          'In your bank’s site or app, export the movements as CSV.',
          'Open Manage, advanced tools, "Import bank statement (CSV)", and pick the file.',
          'Confirm which columns are date, amount and description.',
          'Review each movement: category and account. Those already recorded come unticked.',
          'Import the ticked ones.',
        ],
        notes: [
          'Categorisation rules (e.g. "gas" to Transport) pick the category by themselves when importing.',
          '"Fix categories in bulk" changes the category of several entries with the same note at once.',
        ],
      },
      {
        heading: 'Privacy and security',
        when: 'Hide amounts or protect the app.',
        steps: [
          'Tap the eye at the top of the screen to hide or show amounts.',
          'In Settings, Security, turn on the lock so the app asks for Face ID, fingerprint or passcode when opened.',
          'In Settings, your data, tap export to keep a copy of everything.',
        ],
      },
    ],
  },
}
