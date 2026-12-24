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
      'A nota é o nome com que o movimento fica na lista. Escreve algo que reconheças daqui a um mês.',
      'Usa sempre a mesma nota para a mesma coisa (ex. "Café"). A app lembra-se da categoria e do valor da última vez.',
      'O valor de um registo é o que saiu (ou entrou) da conta. Assim o saldo da app bate com o do banco.',
      'Uma compra é um registo. Se tem coisas diferentes, usa "Dividir em partes" em vez de criar vários registos.',
      'Se pagaste algo que é de outra pessoa, marca essa parte como dela. Não conta como gasto teu e fica na ficha dela.',
      'Uma vez por mês, acerta o saldo das contas com o valor real do banco.',
    ],
    sections: [
      {
        heading: 'Começar: contas e categorias',
        when: 'Preparar a app uma vez: onde está o teu dinheiro e como o queres arrumar.',
        steps: [
          'Abre Gestão (último ícone em baixo) e toca em Contas.',
          'Em "Nova conta", cria as que usas: a conta à ordem, o dinheiro vivo, a poupança, os investimentos.',
          'Em "Quanto tem hoje" escreve o saldo de cada uma. Se a conta já existe, toca nela e usa "Acertar saldo".',
          'Volta atrás e abre Categorias: podes criar, mudar o nome ou apagar as de gastos e as de ganhos.',
        ],
        notes: [
          'A partir do saldo que escreveste, a app soma e subtrai os movimentos sozinha.',
          'Uma categoria pode ser marcada como "Poupança ou investimento" ou como "Empréstimos e devoluções". As de empréstimos não contam como gasto nem ganho do mês.',
          'Arrasta uma conta pela pega para mudares a ordem.',
        ],
      },
      {
        heading: 'Registar um gasto ou um ganho',
        when: 'O dia a dia: o café, o supermercado, a mesada, o salário.',
        steps: [
          'No Registo (primeiro ícone), escolhe Gasto ou Ganho no topo do cartão.',
          'Escreve o valor e a nota (ex. "Café"). A nota é obrigatória: é o nome do movimento.',
          'Escolhe a categoria e a conta de onde saiu (ou para onde entrou) o dinheiro.',
          'Escolhe o dia: "Hoje", "Ontem" ou "Outro dia". A hora é opcional: toca no relógio.',
          'Carrega em Registar.',
        ],
        example: 'Café de 0,65 € pago com cartão: Gasto, 0,65, nota "Café", Alimentação, Conta à Ordem.',
        notes: [
          'Nenhum campo vem preenchido, para não registares um valor errado sem dares por isso. Se faltar alguma coisa, a app diz o quê.',
          'Se já usaste essa nota, aparece por baixo "Igual à última vez" com o valor e a categoria: toca para os usares.',
          'Para mudar ou apagar um movimento, toca nele na lista. Depois de apagar ainda aparece "Desfazer".',
          'Para registar outra vez a mesma coisa, toca no movimento e carrega em "Repetir": o Registo vem preenchido igual e só escolhes o dia.',
          'Cada registo tem o seu talão: toca no movimento e em "Ver talão". O altifalante, em cima, liga o som da impressora.',
        ],
      },
      {
        heading: 'Dividir uma compra em partes',
        when: 'Uma só compra (um só pagamento) com coisas de categorias diferentes, ou em que parte é de outra pessoa.',
        steps: [
          'No Registo escreve o valor total que pagaste, a conta e a nota da compra.',
          'Carrega em "Dividir em partes". Aparecem duas partes por preencher.',
          'Em cada parte escreve o valor e o que foi.',
          'Escolhe uma categoria tua ou, em "Paguei por alguém", a pessoa.',
          'Se forem mais de duas, carrega em "Adicionar parte": a nova já vem com o que falta para o total.',
          'Quando aparecer "Bate certo com…", carrega em Registar.',
        ],
        example: 'Pagaste 15,20 €: capa do volante 9,00 € (Lazer) + pia do cão da avó 6,20 € (Avó). Só os 9,00 € contam como gasto teu; os 6,20 € ficam na ficha da avó como dinheiro que te deve.',
        notes: [
          'Num movimento que já existe: toca nele na lista e carrega em "Dividir". As partes têm de somar o total.',
          'Na lista fica uma linha com o total e o número de partes. Toca nela para veres cada parte, e em "Editar registo" para as mudares.',
          'A conta, a data e a hora são do registo todo. Para voltar a ter um só movimento, tira partes até ficar uma.',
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
          'Se há várias dívidas, em "Que dívida paga primeiro?" podes escolher uma. Sem escolha, paga as mais antigas.',
          'Vês "Este dinheiro paga:" com as coisas que ficam pagas.',
          'Se deu a mais, escolhe "Fico com a diferença (foi uma oferta)" ou "Fico a dever-lhe…". Se escolheste uma dívida, o que sobra também pode pagar as outras.',
          'Se deu a menos, escolhe se o resto continua a faltar ou se ficam quites.',
          'Em "Como foi pago?" escolhe "Entrou numa conta tua" (e qual) ou "Descontado noutra coisa". Guarda.',
        ],
        example: 'A avó devia 6,90 € e deu-te 20 € em dinheiro: "Este dinheiro paga" mostra a pia (6,20 € + 0,70 €) e sobram 13,10 €. Escolhes "Fico com a diferença" e a conta Dinheiro: os 13,10 € contam como ganho.',
        notes: [
          'Também dá para começar no Registo: em Ganho, "Um amigo pagou-me" (ou, em Gasto, "Paguei a um amigo"). Escolhes a pessoa e aparece a mesma folha.',
          'Quando um amigo paga algo por ti ("Pagou por mim"), esse gasto conta nos teus Gastos só no dia em que lhe pagas, na categoria que escolheste. Se ele te perdoar a dívida, não conta.',
          'Se és tu a perdoar ("Mais opções" na ficha, "Perdoar dívida"), conta como gasto teu, no dia em que a dívida foi registada.',
          'Em "Mais opções" também podes lembrar a dívida por WhatsApp ou SMS, ou enviar um resumo do que há entre os dois.',
          '"Ver talão", na ficha, imprime o que falta pagar (ou, já quites, o último acerto com o carimbo PAGO) numa imagem para partilhar. Tocar num movimento imprime só esse.',
        ],
      },
      {
        heading: 'Emprestaste dinheiro a um amigo',
        when: 'Deste dinheiro a um amigo (por exemplo, para uma compra dele) e ele vai devolver-to.',
        steps: [
          'Abre Amigos e toca na pessoa.',
          'Carrega em "Nova dívida" e escolhe "Emprestei-lhe dinheiro".',
          'Escreve o valor e a nota, escolhe a conta de onde saiu o dinheiro e guarda.',
        ],
        example: 'Deste 10 € ao Tiago. A conta desce 10 €, mas não é gasto teu: o Tiago fica a dever-te 10 €. Quando ele te devolver, regista a devolução na ficha dele e o dinheiro volta à conta (também não é ganho).',
        notes: [
          'No Balanço aparece em "Emprestado" e, quando ele devolve, em "Recebido de volta".',
          'Se pagaste uma compra dele (um bilhete, um almoço), usa "Paguei uma compra dele": fica igual na tua conta.',
        ],
      },
      {
        heading: 'Um amigo emprestou-te dinheiro',
        when: 'Um amigo transferiu-te dinheiro para ficares com ele (não pagou uma compra tua).',
        steps: [
          'Abre Amigos e toca na pessoa.',
          'Carrega em "Nova dívida" e escolhe "Emprestou-me dinheiro".',
          'Escreve o valor e a nota, escolhe a conta onde o dinheiro entrou e guarda.',
        ],
        example: 'O Rui transferiu-te 100 €. Ficas a dever-lhe 100 €. A conta sobe 100 €, mas não é ganho nem gasto. Quando lhe pagares, usa "Paguei a um amigo" no Registo: também não conta como gasto.',
        notes: [
          'No Balanço aparece em "Emprestaram-te" e, quando pagas, em "Pagaste a amigos".',
          'Se o amigo pagou uma compra tua (um jantar, um bilhete), usa antes "Pagou por mim", que conta como gasto teu quando lhe pagares.',
        ],
      },
      {
        heading: 'Amigos que também usam a Stingy',
        when: 'Os dois veem os mesmos movimentos, cada um do seu lado, e ninguém tem de escrever a dobrar.',
        steps: [
          'Na ficha do amigo, carrega em "Pedir amizade". Também dá para pedir pelo email com que ele criou a conta.',
          'Quando ele aceitar e tu confirmares que é a pessoa certa, ficam ligados.',
          'A partir daí, o que registares com ele chega-lhe como pedido. O que ele registar contigo chega-te a ti.',
          'Num pedido, vê se está certo e carrega em Aceitar. Se entrou ou saiu dinheiro de uma conta tua, escolhes qual.',
          'Se não estiver certo, carrega em Contestar e diz porquê. Do outro lado dá para corrigir e reenviar.',
        ],
        notes: [
          'Se os dois registarem a mesma devolução, a app pergunta se é a mesma e fica só uma.',
          'Para anular um movimento já confirmado, carrega no caixote ao lado dele. O amigo tem de aceitar a anulação para sair também do lado dele.',
          'Se pagaste mesmo a compra, ao cancelar o pedido podes escolher "Manter como gasto meu": sai só a dívida.',
          'Em "Mais opções", "Desligar deste amigo" acaba com a ligação. Cada um fica com os movimentos que já tem.',
        ],
      },
      {
        heading: 'Uma loja devolveu-te o dinheiro de uma compra',
        when: 'Compraste uma peça, devolveste-a e a loja reembolsou-te (o dinheiro voltou à conta).',
        steps: [
          'No Registo, escolhe Ganho, escreve o valor que te devolveram e a nota.',
          'Carrega em "É um reembolso".',
          'Em "Reembolso de quê?" escolhe a categoria da compra (por exemplo Vestuário). Se quiseres, indica também a compra.',
          'Carrega em Registar.',
        ],
        example: 'Compraste uma camisola de 40 € em janeiro e devolveram-te os 40 € em fevereiro. Em fevereiro o gasto de Vestuário desce 40 €. O saldo do mês sobe 40 € e os Ganhos não mudam.',
        notes: [
          'O reembolso não conta como ganho: só desce o gasto da categoria, no mês em que o dinheiro entra. Em janeiro o gasto da camisola continua lá.',
          'Isto é só para lojas. O que um amigo te devolve regista-se na ficha dele.',
          'Um reembolso que já registaste como ganho: abre-o na lista, escolhe a categoria em "Reembolso de quê?" e guarda.',
        ],
      },
      {
        heading: 'Mover dinheiro entre as tuas contas',
        when: 'Levantar dinheiro, pôr na poupança, investir.',
        steps: [
          'No Registo escolhe Transferência.',
          'Escreve o valor e a nota, e escolhe "Da conta" e "Para a conta".',
          'Escolhe "Só muda de conta" ou, para contar nos gastos do mês (ex. investir), "Conta como gasto".',
          'Carrega em Transferir.',
        ],
        example: 'Levantar 20 € no multibanco: Transferência, da Conta à Ordem para Dinheiro. Não é gasto, o dinheiro só mudou de sítio.',
      },
      {
        heading: 'Encontrar e ordenar movimentos',
        when: 'Procurar um movimento antigo ou pôr os do dia pela ordem certa.',
        steps: [
          'No Registo, desce até Movimentos e escolhe o mês nas setas.',
          'Para procurar em todos os meses, escreve em "Pesquisar em tudo": uma palavra ("café"), um valor (">20"), um dia ("25/12") ou um mês ("maio 2025").',
          'O botão ao lado da pesquisa filtra por tipo, conta e categoria.',
          'Para mudar a ordem, carrega em "Ordenar", arrasta pela pega dentro do mesmo dia e carrega em "Concluído".',
        ],
        notes: [
          'Podes juntar várias condições: "café >2 maio" encontra os cafés de mais de 2 € em maio.',
          'Os movimentos com hora ficam sempre pela ordem da hora; só os sem hora se arrastam.',
          '"Exportar CSV" guarda todos os teus movimentos num ficheiro que abre no Excel.',
        ],
      },
      {
        heading: 'Balanço do mês',
        when: 'Ver como correu o mês, em que gastaste e o dinheiro emprestado.',
        steps: [
          'Abre Balanço (segundo ícone) e escolhe o mês.',
          'Vês os ganhos, os gastos e o que sobra, por categoria. Toca numa categoria para veres os movimentos dela.',
          'No calendário, toca num dia para veres o que gastaste nesse dia. "Ver talão" imprime o dia todo.',
          'Toca em "Emprestado", "Recebido de volta" (ou "Pagaste a amigos") para veres a quem, quando e quanto, e que dívida cada pagamento pagou.',
        ],
        notes: [
          'Em Definições, "Empréstimos a amigos" escolhe se esse dinheiro fica à parte (recomendado) ou entra nos ganhos e gastos.',
          '"Ver talão do mês" imprime os gastos por categoria e o que sobrou, numa imagem para guardar ou partilhar. Leva os valores: com eles escondidos, saem tapados.',
          '"Descarregar PDF" guarda o relatório do mês.',
        ],
      },
      {
        heading: 'O teu ano em histórias',
        when: 'Rever o ano inteiro em dois minutos: quanto entrou e saiu, o que mais se repetiu, o mês mais caro, as contas com amigos. No fim sai uma nota (de banco) só tua, para guardar ou partilhar.',
        steps: [
          'Em dezembro e em janeiro, toca no cartão que aparece no topo do Registo.',
          'Em qualquer altura, abre o Balanço num mês do ano que queres ver e toca em "O teu ano em histórias", ao fundo.',
          'Toca do lado direito para avançar e do esquerdo para voltar atrás. Mantém o dedo no ecrã para parar.',
          'Na última história carrega em "Partilhar" para enviares ou guardares a imagem.',
        ],
        notes: [
          'O ano atual só abre em dezembro, com as contas até ao próprio dia. A versão final fica pronta a 1 de janeiro.',
          'A nota não leva valores. Nas histórias aparecem, mas o olho esconde-os, como no resto da app.',
          'Os ganhos e os gastos são os do Balanço. O que puseste de lado não conta como compra.',
          'Para sair a meio, arrasta para baixo.',
        ],
      },
      {
        heading: 'Património e acertar o saldo',
        when: 'Ver quanto tens ao todo e pôr as contas iguais ao banco.',
        steps: [
          'Abre Património (terceiro ícone): vês o total e cada conta.',
          'Toca numa conta para veres os movimentos dela, cada um com o saldo que ficou.',
          'Se o saldo não bate com o do banco, carrega em "Acertar saldo", escreve o valor certo e guarda.',
        ],
        notes: [
          'Acertar o saldo não cria um gasto nem um ganho: a app passa a contar a partir do valor que escreveste.',
          'Nas contas de investimento, acerta o saldo quando quiseres registar quanto valem agora.',
        ],
      },
      {
        heading: 'Gastos e ganhos que se repetem todos os meses',
        when: 'Renda, mesada, ginásio, subscrições.',
        steps: [
          'Abre Gestão e toca em Recorrentes.',
          'Carrega em "Novo recorrente": tipo, valor, conta, categoria, nota e dia do mês. Guarda.',
          'Nesse dia aparece no Registo, em "Recorrentes por lançar". Carrega em "Lançar", ou em "Já registei" se já o tinhas posto.',
        ],
        notes: [
          'Se este mês o valor foi outro, toca no valor e muda-o antes de lançar.',
          'Com o dia 29, 30 ou 31, nos meses mais curtos aparece no último dia do mês.',
          'Podes pausar um recorrente sem o apagar.',
        ],
      },
      {
        heading: 'Orçamentos',
        when: 'Pôr um limite por mês numa categoria de gasto.',
        steps: [
          'Abre Gestão e toca em Orçamentos.',
          'Escreve o limite ao lado de cada categoria. Deixa vazio para não ter limite.',
        ],
        notes: ['As categorias de empréstimos não têm orçamento: não são consumo.'],
      },
      {
        heading: 'Importar o extrato do banco',
        when: 'Trazer de uma vez os movimentos do banco, em vez de os escrever.',
        steps: [
          'No site ou app do banco, exporta os movimentos em CSV.',
          'Abre Gestão, "Importar extrato", e escolhe o ficheiro.',
          'Confirma quais são as colunas da data, do valor e da descrição.',
          'Revê cada movimento: categoria e conta. Os que já estão registados vêm desmarcados.',
          'Importa os que ficaram marcados.',
        ],
        notes: [
          'Em Gestão, "Regras" escolhe a categoria sozinha ao importar (ex. "gas" para Transporte).',
          '"Corrigir categorias" muda de uma vez a categoria de vários movimentos com a mesma nota.',
        ],
      },
      {
        heading: 'Privacidade e segurança',
        when: 'Esconder os valores, proteger a app e mandar nos teus dados.',
        steps: [
          'Toca no olho no topo do ecrã para esconder ou mostrar os valores.',
          'Em Definições, Segurança, liga "Bloquear com Face ID" para a app pedir Face ID, impressão digital ou código.',
          'Em Definições, "Exportar todos os dados" guarda uma cópia de tudo num ficheiro.',
        ],
        notes: [
          'Com o bloqueio ligado, a app volta a pedir se estiveres mais de 5 minutos fora dela.',
          '"Terminar sessão", no Perfil, sai só neste aparelho e apaga o que ficou guardado nele.',
          '"Apagar a minha conta", no fim das Definições, apaga tudo para sempre. Exporta antes se quiseres uma cópia.',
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
      'Log it right after you pay. Later you won’t remember the exact amount.',
      'The note is the name the entry gets in the list. Write something you’ll recognise a month from now.',
      'Always use the same note for the same thing (e.g. "Coffee"). The app remembers the category and amount from last time.',
      'An entry’s amount is what left (or came into) the account. That keeps the app balance equal to the bank’s.',
      'One purchase is one entry. If it has different things, use "Split into parts" instead of several entries.',
      'If you paid for something that is someone else’s, mark that part as theirs. It doesn’t count as your expense and goes on their page.',
      'Once a month, match your account balances to the real bank balance.',
    ],
    sections: [
      {
        heading: 'Getting started: accounts and categories',
        when: 'Set up the app once: where your money is and how you want to sort it.',
        steps: [
          'Open Manage (last icon at the bottom) and tap Accounts.',
          'Under "New account", create the ones you use: current account, cash, savings, investments.',
          'Enter each one’s "Balance today". If the account already exists, tap it and use "Adjust balance".',
          'Go back and open Categories: you can create, rename or delete the ones for expenses and for income.',
        ],
        notes: [
          'From the balance you entered, the app adds and subtracts entries by itself.',
          'A category can be marked as "Savings or investment" or as "Loans and repayments". Loan ones don’t count as monthly income or expense.',
          'Drag an account by its handle to change the order.',
        ],
      },
      {
        heading: 'Log an expense or income',
        when: 'Day to day: coffee, groceries, allowance, salary.',
        steps: [
          'On Log (first icon), pick Expense or Income at the top of the card.',
          'Enter the amount and the note (e.g. "Coffee"). The note is required: it is the entry’s name.',
          'Pick the category and the account the money left (or came into).',
          'Pick the day: "Today", "Yesterday" or "Another day". The time is optional: tap the clock.',
          'Tap Save.',
        ],
        example: '€0.65 coffee paid by card: Expense, 0.65, note "Coffee", Food, current account.',
        notes: [
          'No field comes filled in, so you never log a wrong value without noticing. If something is missing, the app says what.',
          'If you used that note before, "Same as last time" shows up below it with the amount and the category: tap to use them.',
          'To change or delete an entry, tap it in the list. After deleting, "Undo" still shows up.',
          'To log the same thing again, tap the entry and then "Repeat": the form comes filled in the same and you only pick the day.',
          'Every entry has its own receipt: tap the entry and then "See receipt". The speaker at the top turns on the printer sound.',
        ],
      },
      {
        heading: 'Split a purchase into parts',
        when: 'One purchase (one payment) with things in different categories, or where part belongs to someone else.',
        steps: [
          'On Log enter the total you paid, the account and the note.',
          'Tap "Split into parts". Two empty parts show up.',
          'In each part enter the amount and what it was.',
          'Pick one of your categories or, under "Paid for someone", the person.',
          'If there are more than two, tap "Add part": the new one comes with what is left of the total.',
          'When "Matches…" shows up, tap Save.',
        ],
        example: 'You paid €15.20: steering wheel cover €9.00 (Leisure) + grandma’s dog bowl €6.20 (Grandma). Only €9.00 counts as your expense; €6.20 goes on grandma’s page as money she owes you.',
        notes: [
          'For an existing entry: tap it in the list and then "Split". The parts must add up to the total.',
          'The list shows one row with the total and the number of parts. Tap it to see each part, and "Edit entry" to change them.',
          'Account, date and time belong to the whole entry. To have a single entry again, remove parts until one is left.',
          'A person’s part, once created, is changed on that person’s page.',
        ],
      },
      {
        heading: 'You paid a bill with friends',
        when: 'A dinner or purchase where you paid everything and each person owes you their share.',
        steps: [
          'On Log, Expense, enter the total and the note.',
          'Tap "Split into parts". The first part is yours.',
          'On each next part pick the person (or "+ New friend…") and enter what they owe. If it’s all equal, "Split equally".',
          'Each part needs a description. Tap Save.',
        ],
        example: '€30 dinner for three: three parts, yours and the two friends’, with "Split equally". €10 each, and only your €10 counts as expense.',
        notes: [
          'You can also log it on the person’s page: Friends, open the person, "New debt".',
          'If the friend uses Stingy and you are linked, they get a request to confirm.',
        ],
      },
      {
        heading: 'When you get paid back',
        when: 'Someone pays you what they owed, sometimes more or less.',
        steps: [
          'Open Friends and tap the person.',
          'Tap "Paid me back". The amount owed is filled in: change it if they gave a different amount.',
          'If there are several debts, "Which debt does it pay first?" lets you pick one. With no choice it pays the oldest.',
          'You see "This money pays for:" with what gets paid.',
          'If they gave more, choose "I keep the difference (it was a gift)" or "I owe them…". If you picked a debt, what’s left can also pay the others.',
          'If they gave less, choose whether the rest is still owed or you call it settled.',
          'Under "How was it paid?" choose "It went into one of your accounts" (and which) or "Deducted from something else". Save.',
        ],
        example: 'Grandma owed €6.90 and gave you €20 cash: "This money pays for" shows the bowl (€6.20 + €0.70) and €13.10 is left over. Keep the difference, account Cash: the €13.10 counts as income.',
        notes: [
          'You can also start from Log: on Income, "A friend paid me" (or, on Expense, "I paid a friend"). Pick the person and the same sheet opens.',
          'When a friend pays something for you ("They paid for me"), that spending counts in your Expenses only on the day you pay them back, in the category you chose. If they forgive the debt, it doesn’t count.',
          'If you are the one forgiving ("More options" on their page, "Forgive debt"), it counts as your expense on the day the debt was recorded.',
          '"More options" also lets you send a reminder by WhatsApp or text message, or a summary of what is between you.',
          '"See receipt", on their page, prints what is left to pay (or, once you are even, the last payment with a PAID stamp) as an image to share. Tap an entry to print just that one.',
        ],
      },
      {
        heading: 'You lent a friend money',
        when: 'You gave a friend money (for example for a purchase of theirs) and they will pay you back.',
        steps: [
          'Open Friends and tap the person.',
          'Tap "New debt" and choose "I lent them money".',
          'Enter the amount and the note, pick the account it came from and save.',
        ],
        example: 'You gave Tiago €10. The account goes down €10, but it is not your spending: Tiago owes you €10. When he pays you back, record it on his page and the money returns to the account (not income either).',
        notes: [
          'On the Overview it shows as "Lent" and, when they pay back, as "Paid back".',
          'If you paid for something of theirs (a ticket, lunch), use "I paid for something of theirs": it is the same for your account.',
        ],
      },
      {
        heading: 'A friend lent you money',
        when: 'A friend sent you money for you to keep (they did not pay for something of yours).',
        steps: [
          'Open Friends and tap the person.',
          'Tap "New debt" and choose "Lent me money".',
          'Enter the amount and the note, pick the account it went into and save.',
        ],
        example: 'Rui sent you €100. You owe him €100. The account goes up €100, but it is not income or spending. When you pay him back, use "I paid a friend" on Log: that does not count as spending either.',
        notes: [
          'On the Overview it shows as "Borrowed from friends" and, when you pay, as "Paid to friends".',
          'If the friend paid for something of yours (a dinner, a ticket), use "They paid for me" instead: it counts as your spending when you pay them back.',
        ],
      },
      {
        heading: 'Friends who also use Stingy',
        when: 'You both see the same entries, each from your own side, and nobody has to type them twice.',
        steps: [
          'On the friend’s page, tap "Send friend request". You can also ask by the email they signed up with.',
          'Once they accept and you confirm it is the right person, you are linked.',
          'From then on, what you log with them reaches them as a request. What they log with you reaches you.',
          'On a request, check that it is right and tap Accept. If money went into or out of one of your accounts, you pick which.',
          'If it isn’t right, tap Dispute and say why. The other side can fix it and send it again.',
        ],
        notes: [
          'If you both record the same repayment, the app asks if it is the same one and keeps only one.',
          'To cancel an entry that was already confirmed, tap the bin next to it. Your friend has to accept for it to leave their side too.',
          'If you did pay for the purchase, when cancelling the request you can choose "Keep as my own spending": only the debt goes away.',
          'Under "More options", "Unlink this friend" ends the link. Each of you keeps the entries you already have.',
        ],
      },
      {
        heading: 'A shop refunded you for a purchase',
        when: 'You bought something, returned it and the shop gave your money back.',
        steps: [
          'On Log, choose Income, enter the amount you got back and the note.',
          'Tap "It’s a refund".',
          'Under "Refund of what?" pick the category of the purchase (for example Clothing). You can also point to the purchase.',
          'Tap Save.',
        ],
        example: 'You bought a €40 sweater in January and got €40 back in February. In February the Clothing spending drops by €40. The month balance goes up €40 and Income doesn’t change.',
        notes: [
          'A refund doesn’t count as income: it only lowers that category’s spending, in the month the money comes in. January still shows the sweater.',
          'This is only for shops. What a friend pays back is recorded on their page.',
          'A refund you already logged as income: open it in the list, pick the category under "Refund of what?" and save.',
        ],
      },
      {
        heading: 'Move money between your accounts',
        when: 'Withdrawing cash, saving, investing.',
        steps: [
          'On Log pick Transfer.',
          'Enter the amount and the note, and choose "From account" and "To account".',
          'Choose "Only changes account" or, to count it in this month’s expenses (e.g. investing), "Counts as expense".',
          'Tap Transfer.',
        ],
        example: 'Withdrawing €20: Transfer, from the current account to Cash. Not an expense, the money just moved.',
      },
      {
        heading: 'Find and reorder entries',
        when: 'Find an old entry or put the day’s entries in the right order.',
        steps: [
          'On Log, scroll to Entries and pick the month with the arrows.',
          'To look through every month, type in "Search everything": a word ("coffee"), an amount (">20"), a day ("25/12") or a month ("may 2025").',
          'The button next to the search filters by type, account and category.',
          'To change the order, tap "Reorder", drag by the handle within the same day and tap "Done".',
        ],
        notes: [
          'You can combine conditions: "coffee >2 may" finds the coffees over €2 in May.',
          'Entries with a time always follow the time; only those without a time can be dragged.',
          '"Export CSV" saves all your entries to a file that opens in Excel.',
        ],
      },
      {
        heading: 'Overview of the month',
        when: 'See how the month went, what you spent on and the money you lent.',
        steps: [
          'Open Overview (second icon) and pick the month.',
          'You see income, expenses and what’s left, by category. Tap a category to see its entries.',
          'On the calendar, tap a day to see what you spent that day. "See receipt" prints the whole day.',
          'Tap "Lent", "Paid back" (or "Paid to friends") to see to whom, when and how much, and which debt each payment paid.',
        ],
        notes: [
          'In Settings, "Loans to friends" sets whether that money stays apart (recommended) or counts in income and expenses.',
          '"See the month’s receipt" prints your spending by category and what was left, as an image to save or share. It shows the amounts: if you have them hidden, they come out covered.',
          '"Download PDF" saves the month’s report.',
        ],
      },
      {
        heading: 'Your year in stories',
        when: 'Look back at the whole year in two minutes: what came in and went out, what came up most, the most expensive month, the tabs with friends. It ends with a banknote of your own, to save or share.',
        steps: [
          'In December and January, tap the card at the top of Log.',
          'At any time, open the Overview on a month of the year you want and tap "Your year in stories", near the bottom.',
          'Tap the right side to move on and the left side to go back. Keep your finger on the screen to pause.',
          'On the last story, tap "Share" to send or save the image.',
        ],
        notes: [
          'The current year only opens in December, counted up to that day. The final version is ready on 1 January.',
          'The note shows no amounts. The stories do, but the eye hides them, as in the rest of the app.',
          'Income and expenses are the ones in the Overview. What you put aside does not count as a purchase.',
          'To leave halfway, swipe down.',
        ],
      },
      {
        heading: 'Net worth and adjusting a balance',
        when: 'See how much you have in total and make the accounts match the bank.',
        steps: [
          'Open Net worth (third icon): you see the total and each account.',
          'Tap an account to see its entries, each with the balance after it.',
          'If the balance doesn’t match the bank’s, tap "Adjust balance", enter the right amount and save.',
        ],
        notes: [
          'Adjusting a balance doesn’t create an expense or income: the app starts counting from the amount you entered.',
          'For investment accounts, adjust the balance whenever you want to record what they are worth now.',
        ],
      },
      {
        heading: 'Expenses and income that repeat every month',
        when: 'Rent, allowance, gym, subscriptions.',
        steps: [
          'Open Manage and tap Recurring.',
          'Tap "New recurring entry": type, amount, account, category, note and day of the month. Save.',
          'On that day it shows on Log, under "Recurring entries to log". Tap "Add", or "Already logged" if you had entered it before.',
        ],
        notes: [
          'If the amount was different this month, tap it and change it before adding.',
          'With day 29, 30 or 31, in shorter months it shows up on the last day.',
          'You can pause a recurring entry without deleting it.',
        ],
      },
      {
        heading: 'Budgets',
        when: 'Set a monthly limit for an expense category.',
        steps: ['Open Manage and tap Budgets.', 'Enter the limit next to each category. Leave it empty for no limit.'],
        notes: ['Loan categories have no budget: they are not spending.'],
      },
      {
        heading: 'Import your bank statement',
        when: 'Bring in the bank’s movements at once instead of typing them.',
        steps: [
          'In your bank’s site or app, export the movements as CSV.',
          'Open Manage, "Import statement", and pick the file.',
          'Confirm which columns are date, amount and description.',
          'Review each movement: category and account. Those already logged come unticked.',
          'Import the ticked ones.',
        ],
        notes: [
          'In Manage, "Rules" pick the category by themselves when importing (e.g. "gas" to Transport).',
          '"Fix categories" changes the category of several entries with the same note at once.',
        ],
      },
      {
        heading: 'Privacy and security',
        when: 'Hide amounts, protect the app and control your data.',
        steps: [
          'Tap the eye at the top of the screen to hide or show amounts.',
          'In Settings, Security, turn on "Lock with Face ID" so the app asks for Face ID, fingerprint or passcode.',
          'In Settings, "Export all data" saves a copy of everything to a file.',
        ],
        notes: [
          'With the lock on, the app asks again if you are away for more than 5 minutes.',
          '"Sign out", in Profile, signs out only on this device and clears what was stored on it.',
          '"Delete my account", at the end of Settings, deletes everything for good. Export first if you want a copy.',
        ],
      },
    ],
  },
}
