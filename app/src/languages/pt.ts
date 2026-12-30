import type { Texts } from "../strings";
import { ago, region } from "./region";

const locale = region("pt");
const commits = (count: number) =>
  count === 1 ? "1 commit" : `${count.toLocaleString(locale)} commits`;
/** The day only when it is not today or tonight. */
const at = (date: Date) => {
  const near = date.getTime() - Date.now() < 20 * 60 * 60 * 1000;
  const time = date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const day = date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  return `${near ? "" : `${day}, `}${date.getHours() === 1 ? "à" : "às"} ${time}`;
};
const files = (count: number) => `${count.toLocaleString(locale)} ${count === 1 ? "arquivo" : "arquivos"}`;

export const pt: Texts = {
  newConversation: "Nova conversa",
  newInFolder: (folder) => `Nova conversa em ${folder}`,
  newLoose: "Nova conversa sem projeto",
  noProject: "Sem projeto",
  noProjectNote: "Para conversar. Depois, você pode transformar em projeto.",
  makeProject: "Transformar em projeto",
  makeProjectNote: "A pasta e a conversa ficam como estão.",
  projects: "Projetos",
  showMore: (count) => `Mostrar mais ${count}`,
  showLess: "Mostrar menos",
  asksQuestion: "O agente tem uma pergunta",
  seeChanges: "Ver as alterações",
  withValue: (name, value) => `${name}: ${value}`,
  archives: "Arquivadas",
  archivesNote: "As conversas que você arquivou. Abra, devolva à lista ou exclua.",
  archivesEmpty: "Nada aqui. Para arquivar uma conversa, escolha “Arquivar” no menu dela.",
  usage: "Uso",
  usageTitle: "Uso dos agentes",
  spentToday: "Hoje",
  usageNone: "Nenhum número ainda. Ele aparece quando o agente trabalha, se for informado.",
  usageAgain: "Um novo período começou. O número vai aparecer quando o agente trabalhar.",
  usageTold: (name, ago) => `Segundo ${name}, ${ago}`,
  usageCost: (name) => `Segundo o agente ${name}, pelo que você faz aqui. O que vale é a fatura da sua conta.`,
  usageCosts: "Segundo os seus agentes, pelo que você faz aqui. O que vale é a fatura da sua conta.",
  usageOthers: (count) => (count === 1 ? "+ 1 outro" : `+ ${count} outros`),
  usageAccount: "Ver minha conta",
  usageShow: "Mostrar",
  usageShown: { today: "Se foi usado hoje", always: "Sempre", never: "Nunca" },
  library: "Biblioteca",
  libraryNote: "As páginas, os documentos e as imagens que seus agentes criaram, em todos os seus projetos.",
  libraryEmpty: "Nada por enquanto. Peça a um agente uma página, um documento ou uma imagem: tudo aparece aqui.",
  everyKind: "Tudo",
  panelButtons: "Painéis",
  /** In a narrow list: the unit is enough. */
  short: (time) => {
    const minutes = Math.floor(time / 60_000);
    if (minutes < 1) return "agora";
    if (minutes < 60) return `${minutes} min`;
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h`;
    return `${Math.floor(minutes / 60 / 24)} d`;
  },
  conversations: "Conversas",
  chooseFolder: "Escolher uma pasta",
  home: "Início",
  homeTitle: "O que você quer fazer?",
  welcomeTitle: "Boas-vindas ao Semper",
  welcomeNote: "Seus agentes de código, em um só lugar. Cada um é o programa do seu próprio fabricante, com a sua própria conta.",
  welcomeStart: "Por onde começamos?",
  welcomeAgent: "Qual agente você quer conectar?",
  welcomeInstall: "Agora, instale-o.",
  connectAgent: "Conectar",
  everyAgent: "Ver todos os agentes",
  welcomeNode: "Primeiro, o Node.js. Os agentes precisam dele.",
  install: "Instalar",
  installNote: "“Instalar” executa este comando aqui, em um terminal. Se ele perguntar algo, responda ali. O Semper percebe sozinho quando termina.",
  signInOnce: "Instalado. Entre uma vez, no terminal.",
  installedElsewhere: "Já está instalado em outro lugar?",
  homeAsking: "Aguardando você",
  homeNow: "Agora",
  homeCalm: "Tudo lido. Nada espera por você.",
  homeWaits: (n) => (n === 1 ? "1 agente espera por você" : `${n} agentes esperam por você`),
  homeWorks: (n) => (n === 1 ? "1 agente está trabalhando" : `${n} agentes estão trabalhando`),
  homeToRead: (n) => (n === 1 ? "1 resposta para ler" : `${n} respostas para ler`),
  markAllRead: "Marcar tudo como lido",
  draftOf: (words) => `Rascunho: ${words}`,
  homeProjects: "Retomar",
  compareWith: (name) => `Comparar com ${name}`,
  compareSee: "Ver a comparação",
  compareNote: "Um agente lê os dois projetos sem mudar nada. Conta no seu uso.",
  compareNamed: (mine, theirs) => `${mine} e ${theirs}`,
  compareRequest: (mine, theirs) =>
    `Compare “${mine}”, o projeto desta conversa, com “${theirs}”. Leia os dois sem executar nem mudar nada. Diga o que eles têm em comum, o que realmente os diferencia e, acima de tudo, o que vale a pena trazer de “${theirs}” para “${mine}”, e onde. Cite os arquivos e as linhas, com o nome do projeto no início de cada caminho. Se nada valer a pena, diga.`,
  projectHere: "O projeto desta conversa",
  filesOfOther: (name) => `Arquivos de ${name}, não desta conversa.`,
  filesBack: (name) => `Voltar para ${name}`,
  projectChoice: "Projeto",
  starting: "Preparando…",
  ago: (at) => (Date.now() - at < 60_000 ? "agora mesmo" : ago(locale, at)),
  lasting: (minutes) =>
    minutes < 1 ? "agora mesmo" : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`,
  stepsDone: (done, all) => `${done} de ${all}`,
  fileCount: files,
  addProject: "Adicionar um projeto",
  fromFolder: "Abrir um projeto",
  fromFolderNote: "Uma pasta que você já tem no PC.",
  fromAddress: "Baixar um projeto",
  fromAddressNote: "Do GitHub ou de outro endereço.",
  newProject: "Criar um projeto",
  newProjectNote: "Uma pasta nova, que o agente preenche com você.",
  justTalk: "Só conversar",
  justTalkNote: "Sem projeto. Você pode criar um depois.",
  projectAddress: "Endereço do projeto",
  projectName: "Nome do projeto",
  createProject: "Criar o projeto",
  putIn: "Colocar em",
  change: "Alterar",
  stepBack: "Voltar",
  download: "Baixar",
  downloading: "Baixando…",
  stopDownload: "Parar",
  whereToWork: "Onde trabalhar",
  inFolder: "Na pasta",
  inFolderNote: "As alterações vão direto para o seu projeto.",
  inCopy: "Em uma cópia separada",
  noGitNote: "Esta pasta ainda não tem histórico do Git: sem branch e sem cópia separada.",
  branch: "Branch do projeto",
  findBranch: "Buscar ou criar uma branch",
  copyBranch: "Copiar o nome da branch",
  newBranch: (name) => `Criar a branch ${name}`,
  branchElsewhere: "Esta branch já está aberta em outra pasta, por exemplo em uma cópia separada.",
  newBranchFrom: (from) => `A partir de ${from}, com suas alterações pendentes`,
  copyFrom: "A cópia parte de",
  folderWhere: (branch, folder) => `Pasta do projeto, na branch ${branch}\n${folder}`,
  branchMoved: (was, now) => `Esta conversa trabalhava na branch ${was}. O projeto agora está em ${now}.`,
  backToBranch: (was) => `Voltar para ${was}`,
  switchProblem: (name, reason) => {
    if (reason === "busy") return "Um agente está trabalhando neste projeto. Você pode trocar de branch quando ele terminar.";
    if (reason === "changes")
      return `Há alterações pendentes que impedem ir para ${name}. Nada mudou. Faça um commit delas e tente de novo.`;
    if (reason === "exists") return `Já existe uma branch ${name}, aqui ou online.`;
    if (reason === "bad_name")
      return `O Git não aceita ${name} como nome de branch. Tente com letras, números e hifens.`;
    if (reason === "untrusted") return "Você ainda não confia nesta pasta.";
    return `Não foi possível ir para ${name}: ${reason}`;
  },
  projectProblem: (reason) => {
    if (reason === "bad_address")
      return "Este não é o endereço de um repositório. Exemplo: https://github.com/autor/projeto";
    if (reason === "in_use") return "Um programa ainda está usando este repositório. Feche-o e tente de novo.";
    if (reason === "exists") return "Já existe uma pasta com esse nome nesse local.";
    if (reason === "bad_name") return "O Windows não aceita esse nome de pasta.";
    if (reason === "too_long") return "O download demorou demais e foi interrompido.";
    if (/not found|could not read Username|terminal prompts disabled|Authentication|Could not read from remote/i.test(reason))
      return "Este repositório não existe, ou você não tem acesso a ele.";
    if (/Could not resolve host|Failed to connect|timed out/i.test(reason))
      return "O site não responde. Verifique sua conexão.";
    return `Não foi possível adicionar o projeto: ${reason}`;
  },
  noAgent: "Primeiro, conecte um agente.",

  search: "Buscar",
  find: "Buscar",
  findHint: "Conversa, arquivo, comando…",
  findGroups: {
    conversations: "Conversas",
    files: "Arquivos",
    commands: "Comandos",
    projects: "Nova conversa em",
    said: "Nas mensagens",
  },
  showPanel: (panel: string) => `Mostrar: ${panel}`,
  hidePanel: (panel: string) => `Ocultar: ${panel}`,
  settingsPage: (page: string) => `Configurações: ${page}`,
  shrinkWindow: "Minimizar",
  enlargeWindow: "Maximizar",
  restoreWindow: "Restaurar",
  closeWindow: "Fechar a janela",
  nothingFound: "Nada encontrado.",
  actions: "Ações",
  rename: "Renomear",
  pin: "Fixar",
  unpin: "Desafixar",
  pinned: "Fixadas",
  dropToPin: "Solte aqui para fixar",
  arrangeList: "Organizar a lista",
  listBy: "Agrupar",
  listGroupings: { project: "Por projeto", date: "Por data", none: "Sem grupos" },
  listSort: "Ordenar",
  projectOptions: "Opções do projeto",
  elsewhere: "Retomar uma conversa de um agente…",
  elsewhereIn: (project: string) => `Conversas fora do Semper, ${project}`,
  elsewhereNote: "As que você teve neste projeto com seus agentes, fora do Semper. Clique em uma para continuar aqui.",
  elsewhereTaking: "Trazendo a conversa…",
  elsewhereLooking: "Seus agentes estão procurando…",
  /** Agents that do not tell. */
  elsewhereSilent: (names: string[]) =>
    names.length === 1 ? `${new Intl.ListFormat(locale).format(names)} não informa a lista das suas conversas.` : `${new Intl.ListFormat(locale).format(names)} não informam a lista das suas conversas.`,
  projectColour: "Cor do projeto",
  projectColours: ["Azul", "Laranja", "Verde", "Rosa", "Amarelo", "Turquesa", "Vermelho", "Lima", "Índigo", "Azul-celeste"],
  listSorts: { recent: "Mais recentes primeiro", name: "Por nome" },
  ages: {
    today: "Hoje",
    yesterday: "Ontem",
    week: "Últimos 7 dias",
    month: "Últimos 30 dias",
    older: "Mais antigas",
  },
  group: "Agrupar…",
  groupTitle: "Colocar em um grupo",
  newGroup: "Nome do novo grupo",
  createGroup: "Criar o grupo",
  ungroup: "Remover do grupo",
  archive: "Arquivar",
  unarchive: "Desarquivar",
  archiveChildren: "Arquivar as conversas abertas daqui…",
  archiveTitle: "Arquivar estas conversas?",
  archiveText: "Você as encontrará em “Arquivadas”.",
  archiveWorking: "Ainda está trabalhando: arquivar a interrompe.",
  archiveFate: {
    none: "Sem cópia separada: os arquivos não mudam.",
    over: "Tudo já está no projeto: a cópia separada é removida.",
    branch: "Há commits que não estão no projeto: a cópia dela é removida, a branch fica.",
    kept: "Há trabalho que não está salvo no Git: a cópia dela fica no disco.",
    unknown: "Não foi possível verificar o estado da cópia dela: ela fica se houver trabalho não salvo no Git.",
  },
  delete: "Excluir",
  apartMaking: "Copiando…",
  apartNote: (starts) => {
    const copied = starts.filter(({ branch }) => branch);
    const real = starts.filter(({ branch }) => !branch).map(({ name }) => name);
    const from =
      starts.length === 1
        ? `Ela parte do último commit de ${copied[0]?.branch}:`
        : `Cada pasta parte do seu último commit, ${copied.map(({ name, branch }) => `${name} (${branch})`).join(", ")}:`;
    return [
      `Trabalhar em uma cópia do projeto, em uma branch própria do Git, sem mexer ${starts.length === 1 ? "na pasta" : "nas pastas"}.`,
      from,
      "as alterações sem commit ficam de fora.",
      real.length > 0 && `Sem commit do Git, não há cópia: o agente trabalha diretamente em ${real.join(", ")}.`,
    ]
      .filter(Boolean)
      .join(" ");
  },
  notCopied: (folder) => `Não é uma cópia: o agente trabalha diretamente nesta pasta\n${folder}`,
  apartWhere: (branch, folder) => `Cópia separada, branch ${branch}\n${folder}`,
  unsavedWork: ({ files, commits }) =>
    [
      files === 1 && "1 arquivo alterado está sem commit no Git.",
      files > 1 && `${files} arquivos alterados estão sem commit no Git.`,
      commits && "Alguns commits talvez não estejam em nenhuma branch.",
    ]
      .filter(Boolean)
      .join(" ") + " Esse trabalho será perdido com a cópia separada.",
  copyUnknown: "Não foi possível verificar o estado da cópia separada. O trabalho dela pode ser perdido.",
  merge: "Trazer para o projeto",
  merging: "Em andamento…",
  mergeReading: "Comparando com o projeto…",
  mergeText: (commits, count, into) =>
    `${commits} ${commits === 1 ? "commit" : "commits"} para adicionar à branch ${into} do projeto. ${
      count === 0 ? "Nenhum arquivo" : files(count)
    } ${count > 1 ? "vão" : "vai"} mudar.`,
  mergeStarted: (from, into) =>
    `A cópia partiu de ${from}, e o projeto está em ${into}: os commits de ${from} também virão.`,
  mergeNothing: (into) => `Nenhum commit novo para adicionar à branch ${into} do projeto.`,
  mergeNothingAnywhere: "Nenhum commit novo para adicionar ao projeto.",
  mergeTogether: "Tudo é trazido junto: se uma pasta falhar, as outras voltam a ser como antes.",
  mergeStuck: "Tudo é trazido junto: primeiro, resolva o que está impedindo.",
  mergeUncommitted: (files) =>
    files > 1
      ? `${files} arquivos alterados não estão em um commit: eles não serão trazidos.`
      : "1 arquivo alterado não está em um commit: ele não será trazido.",
  mergeConflicts: (into) =>
    `Estes arquivos mudaram dos dois lados, na cópia e em ${into}. Nada foi alterado. O agente pode resolver esse conflito na cópia dele.`,
  mergeBlocked:
    "No seu projeto, estes arquivos têm alterações que não estão em um commit. Faça um commit ou desfaça antes, para não perdê-las.",
  mergeMoved: "O projeto ou a cópia acabou de mudar. Veja a nova comparação.",
  merged: (into) => `Pronto: o trabalho está na branch ${into} do projeto.`,
  mergeOver: "Tudo está no projeto. Arquivar guarda esta conversa e remove a cópia dela. Você a encontrará em “Arquivadas”.",
  askAgent: "Preparar o pedido ao agente",
  askCommit: "Salve seu trabalho em um commit.",
  askCommits: "Salve seu trabalho em um commit, em cada pasta que você alterou.",
  askConflicts: (into, folder) =>
    `${folder ? `Em ${folder}, faça o merge da` : "Faça o merge da"} branch ${into} na sua, aqui na sua cópia, e resolva os conflitos mantendo o trabalho dos dois lados. Depois, faça o commit.`,
  deleteAll: "Excluir com esse trabalho",
  deleteTitle: "Excluir esta conversa?",
  deleteText: (title, both) =>
    both
      ? `“${title}” será apagada para sempre, do Semper e do agente. Seus arquivos não mudam.`
      : `“${title}” será apagada do Semper para sempre. Seus arquivos não mudam. Este agente não sabe apagar: ele mantém a própria cópia da conversa.`,
  deleteLoose: (folder) => `Se o agente criou arquivos, eles continuam em ${folder}.`,
  deleteAsides: (count) =>
    count > 1 ? `As ${count} perguntas à parte também serão apagadas.` : "A pergunta à parte também será apagada.",
  askApart: "Pergunta à parte",
  quoteWords: "Citar",
  newAside: "Nova pergunta",
  asideNote:
    "Faça uma pergunta sem atrapalhar a conversa. O agente sabe o que foi dito nela.",
  asideHint: "Faça sua pergunta",
  takeAside: "Adicionar à conversa",
  fromAside: (question, answer) =>
    `Veja o que descobri em uma pergunta à parte.\n\nPergunta: ${question}\n\nResposta: ${answer}`,
  family: (asides, copies) =>
    [
      asides > 0 && (asides > 1 ? `${asides} perguntas` : "1 pergunta"),
      copies > 0 && (copies > 1 ? `${copies} cópias` : "1 cópia"),
    ]
      .filter(Boolean)
      .join(", "),
  signal: {
    asking: "O agente aguarda sua decisão",
    running: "O agente está trabalhando",
    unread: "Concluída, ainda não lida",
  },
  news: {
    asking: "O agente aguarda sua decisão.",
    finished: "O agente terminou.",
    failed: "O agente parou.",
  },

  panels: {
    conversations: "Conversas",
    project: "Entender",
    files: "Arquivos",
    changes: "Alterações",
    preview: "Prévia",
    artifacts: "Artefatos",
    diagram: "Diagrama",
    aside: "Pergunta à parte",
    terminal: "Terminal",
    beside: "Conversa ao lado",
  },
  conversation: "Conversa",
  moveTo: {
    left: "À esquerda",
    right: "À direita",
    bottom: "Abaixo da conversa",
    float: "Por cima",
    window: "Em uma janela separada",
  },
  panelHint: "clique com o botão direito para escolher o lugar",
  /** Read aloud by screen readers. */
  said: {
    open: (panel: string) => `${panel}: painel aberto`,
    close: (panel: string) => `${panel}: painel fechado`,
    maximize: (panel: string) => `${panel}: painel ampliado`,
    restore: (panel: string) => `${panel}: painel de volta ao tamanho normal`,
    float: (panel: string) => `${panel}: painel por cima`,
    dock: (panel: string) => `${panel}: painel de volta ao lugar`,
    popout: (panel: string) => `${panel}: painel em uma janela separada`,
  },
  nothingHere: "Nada para mostrar por enquanto.",
  zoom: "Tamanho da interface",
  zoomLabel: "Toda a interface",
  zoomNote: "Amplia ou reduz todo o Semper, não só os textos. Também com Ctrl e a roda do mouse.",
  widthLabel: "Largura da conversa",
  widthNote: "A largura máxima do texto. Numa janela pequena, as três são iguais.",
  widths: { narrow: "Estreita", medium: "Média", wide: "Larga" },
  zoomIn: "Ampliar a interface",
  zoomOut: "Reduzir a interface",
  zoomUsual: "Tamanho normal da interface",
  zoomReset: "Redefinir",
  panelPlaces: "Painéis",
  panelPlacesLabel: "Lugar dos painéis",
  panelPlacesNote: "Arraste um painel pelo nome para colocá-lo onde quiser. Ele fica lá.",
  resetLayout: "Restaurar a disposição original",
  waiting: (count) => (count > 1 ? `${count} agentes aguardam você` : "Um agente aguarda você"),
  shortcuts: "Atalhos de teclado",
  escape: "Esc",
  backquote: "'",
  control: "Ctrl",
  shift: "Shift",
  keyGroups: { talks: "Conversas", agent: "Agente", panels: "Painéis", display: "Exibição e configurações" },
  keysNote: "Clique em um atalho e pressione as teclas que quiser. Backspace remove, Esc cancela.",
  keysPress: "Pressione as teclas…",
  keysNone: "Nenhum",
  keysUsual: "Restaurar o original",
  keysReset: "Restaurar todos os originais",
  keysTaken: (label) => `“${label}” usava essas teclas: agora está sem atalho.`,
  keysKept: (keys) => `${keys} já serve ao Windows ou para escrever. Escolha outras teclas.`,
  findHere: "Buscar na conversa",
  foundAt: (at, all) => (all === 0 ? "Nenhum resultado" : `${at} de ${all}`),
  foundBefore: "Resultado anterior",
  foundAfter: "Próximo resultado",
  nextWaiting: "Próxima conversa que aguarda você",
  nextConversation: "Próxima conversa",
  previousConversation: "Conversa anterior",
  chooseMode: "Escolher o modo",
  chooseModel: "Escolher o modelo",
  chooseEffort: "Escolher o esforço",

  plan: "Plano",
  planDone: "Concluído",
  context: (used, size) => `${used.toLocaleString(locale)} de ${size.toLocaleString(locale)} tokens`,
  contextTitle: "Espaço na conversa e limites",
  memory: "Espaço na conversa",
  cost: "Custo da conversa",
  price: ({ amount, currency }) =>
    amount < 0.01
      ? `< ${(0.01).toLocaleString(locale, { style: "currency", currency })}`
      : amount.toLocaleString(locale, { style: "currency", currency }),
  limits: "Limites da assinatura",
  tight: (percent) =>
    percent === null || percent >= 100 ? "Limite atingido" : `${Math.round(percent)}% do limite`,
  period: { PT5H: "Em 5 horas", P7D: "Em 7 dias" },
  resets: (date) => `Renova ${at(date)}`,

  settings: "Configurações",
  settingsPages: {
    general: "Geral",
    appearance: "Aparência",
    keys: "Atalhos",
    memory: "Memória",
    skills: "Skills",
    tools: "Ferramentas",
    agents: "Agentes",
    security: "Permissões",
  },
  forAgents: "Seus agentes",
  interfaceLanguage: "Idioma da interface",
  interfaceLanguageNote: "Só para o Semper. Os agentes mantêm o deles.",
  talks: "Conversas",
  viewShown: "Exibição do trabalho do agente",
  sendWith: "Enviar mensagem com",
  sendKeys: { enter: "Enter", ctrl: "Ctrl+Enter" },
  sendNotes: { enter: "Shift+Enter quebra a linha.", ctrl: "Enter quebra a linha." },
  computer: "Computador",
  shell: "Programa dos terminais",
  shellNote: "Para os terminais que você abre. Os agentes têm os deles.",
  shellAuto: (name) => (name ? `Automático (${name})` : "Automático"),
  commandPrompt: "Prompt de Comando",
  systemLanguage: "O mesmo do Windows",
  memoryNote:
    "O que seus agentes lembram de uma conversa para outra: eles sugerem, você decide. As notas úteis vão para o provedor do modelo: não escreva senhas nem chaves nelas.",
  searchNotes: "Buscar na memória",
  newNote: "Nova nota",
  noNotes: "Nada ainda. Escreva uma nota ou diga “lembre que…” a um agente.",
  noNoteFound: "Nenhuma nota contém essas palavras.",
  noteTitle: "O essencial em uma linha",
  noteText: "Os detalhes, e por quê",
  noteScope: "Para",
  everyProject: "Todos os projetos",
  deleteNote: "Excluir",
  deleteNoteConfirm: "Excluir de vez",
  whoRemembers: "Agentes que usam a memória",
  childTitle: "O agente quer abrir outra conversa",
  childName: "Título",
  childBrief: "A tarefa dela",
  childNote: (apart) =>
    `Ela avança por conta própria, e o resultado volta para cá. ${apart ? "A cópia parte do último commit: o que ainda não está nele vai faltar." : "Os dois agentes vão trabalhar nos mesmos arquivos."}`,
  byAgent: "Escrito pelo agente de outra conversa",
  byAgentOf: (title) => `Escrito pelo agente de “${title}”`,
  childOpen: "Abrir",
  childHere: "Fazer aqui",
  childOpened: "Conversa aberta daqui",
  childReport: "A resposta",
  childCut: "Interrompida antes do fim",
  childSilent: "O agente não disse nada.",
  childGone: "Conversa excluída",
  childFrom: (title) => `Aberta a partir de “${title}”`,
  childrenOf: (title) => `Abertas a partir de “${title}”`,
  letterTitle: "O agente quer escrever para outra conversa",
  letterTo: "Para",
  letterChoose: "Escolha uma conversa",
  letterText: "Mensagem",
  letterNamed: (name) => `O agente pediu “${name}”.`,
  letterNote: (agent) =>
    `${agent} receberá esta mensagem, e a resposta voltará para cá. Depois eles podem trocar mensagens sem perguntar de novo, no máximo 3 até você escrever aqui.`,
  letterSent: "Mensagem enviada",
  keepTitle: "O agente quer lembrar disto",
  keepNote: "Você pode corrigir antes de guardar. Depois, todos os seus agentes poderão usar.",
  keep: "Guardar",
  replaces: "Substitui:",
  noteProblem: (reason) => {
    switch (reason) {
      case "note_exists":
        return "Outra nota já tem esse título. Mude o título ou edite a outra nota.";
      case "note_empty":
        return "É preciso ter um título e um texto.";
      case "note_long":
        return "É longo demais para uma nota. Deixe um único fato ou crie várias notas.";
      default:
        return reason;
    }
  },
  skillsNote:
    "Uma skill é um conjunto de instruções para um tipo de tarefa. Adicionada aqui, serve a todos os seus agentes na próxima vez que abrirem.",
  addSkill: "Adicionar de uma pasta",
  noSkills:
    "Nada ainda. Encontre uma skill na internet ou escolha uma pasta que contenha um arquivo SKILL.md.",
  skillsFound: "Encontradas",
  rowsOn: "Em uso",
  rowsOff: "Fora de uso",
  searchSkill: "Buscar uma skill",
  readSkill: "Ler",
  readAgain: "Já adicionada, ler de novo",
  acceptSkill: "Adicionar",
  replaceSkill: "Substituir a minha",
  deleteSkill: "Excluir",
  deleteSkillConfirm: "Excluir de vez",
  backToList: "Voltar",
  skillFiles: (count) =>
    count === 1 ? "1 outro arquivo" : `${count.toLocaleString(locale)} outros arquivos`,
  skillAsks: "Além do texto, esta skill define o seguinte. O agente pode obedecer sem perguntar:",
  findSkill: "Encontrar uma skill",
  findSkillNote: "Escolha uma skill no skills.sh e cole o link aqui. Links do GitHub também funcionam. Leia antes de adicionar: qualquer pessoa pode publicar lá.",
  openSkillSite: "Abrir o skills.sh",
  skillLink: "Link da skill",
  skillProblem: (reason) => {
    if (reason.startsWith("no_skill"))
      return "Nenhuma skill aqui. É preciso um arquivo SKILL.md que comece com o nome e a descrição dela.";
    if (reason.startsWith("skill_big"))
      return "Esta skill é grande demais: no máximo 2.000 arquivos e 100 MB.";
    if (reason.startsWith("skill_busy"))
      return "Um programa está usando esta skill. Feche o agente que a usa e tente de novo.";
    return reason;
  },
  inAgents: "Já nos seus agentes",
  inAgentsNote:
    "Você os instalou em um só agente. Adicione-os aqui para dá-los a todos: o agente mantém os dele.",
  addAll: "Adicionar tudo",
  connectorsNote:
    "Um servidor MCP dá ferramentas aos seus agentes: buscar nas suas notas, ler um banco de dados… Adicionado aqui, serve a todos na próxima vez que abrirem. Um servidor local roda com as suas permissões: só adicione os que você conhece.",
  addConnector: "Adicionar um servidor",
  offersTitle: "Catálogo",
  offersNote:
    "Vêm do catálogo público do GitHub, primeiro os que têm mais estrelas. O Semper não os verificou: veja quem o fez antes de adicionar.",
  offersSearch: "Nome de um serviço ou uma palavra em inglês: calendar, database…",
  offersNone:
    "Nada corresponde. O catálogo está em inglês: tente uma palavra como “calendar” ou o nome do serviço.",
  offersPlace: "Onde funciona",
  offersPlaces: { all: "Todos", online: "Online", local: "Neste PC" },
  offersOwn: "Do próprio serviço",
  offersOwnHint: "Quem o publica tem o mesmo nome do serviço. É um indício, não uma garantia.",
  offerPage: "Ver a página no GitHub",
  offerAdded: "Já adicionado",
  offersMore: "Ver mais",
  stars: (count: number) => `${count.toLocaleString(locale)} ${count === 1 ? "estrela" : "estrelas"}`,
  noConnectors: "Nenhum servidor ainda.",
  connectorReach: "Comando ou endereço",
  connectorReachExample: "npx -y nome-do-servidor",
  connectorReachNote:
    "Você também pode colar a configuração JSON que está na página do servidor: o resto se preenche sozinho.",
  connectorName: "Nome",
  account: "Conta",
  signIn: "Entrar",
  signOut: "Sair",
  agentLogin: {
    looking: "Verificando a conta…",
    signed_in: "Conta conectada",
    signed_out: "Conta não conectada",
    not_needed: "Nenhuma conta necessária",
    unknown: "O agente não diz se sua conta está conectada",
  },
  signOutEverywhere: "Sair em todos os lugares",
  signOutNote: "O agente esquece esta conta, também fora do Semper.",
  signedIn: "conta conectada",
  signInNote: "Se o serviço tiver contas, entre pelo navegador: nenhuma chave para copiar.",
  stopSignIn: "Desistir",
  signingIn: "Termine no navegador e volte aqui.",
  signedInNote: "Sua conta está conectada. O acesso fica no cofre do Windows: os agentes passam pelo Semper e nunca o veem.",
  signInDone: "Pronto. Você pode fechar esta página e voltar ao Semper.",
  signInFailed: "Não foi possível entrar. Volte ao Semper para saber por quê.",
  connectorVariables: "Variáveis",
  connectorHeaders: "Cabeçalhos",
  secretName: "Nome",
  secretValue: "Valor",
  secretKept: "Guardado, sem alteração",
  addSecret: "Adicionar uma chave",
  secretsNote:
    "Os valores ficam no cofre do Windows e só vão para o servidor, por meio do agente. Não coloque chaves no comando.",
  tryConnector: "Testar",
  trying: "Conectando… Na primeira vez, um programa pode ser baixado.",
  savedOff: (problem) => `Guardado, mas desativado, porque o teste falhou. ${problem}`,
  toolsFound: (count) =>
    count === 0
      ? "O servidor responde, mas não oferece nenhuma ferramenta."
      : count === 1
        ? "O servidor responde: 1 ferramenta"
        : `O servidor responde: ${count} ferramentas`,
  oneAtATime: (names) =>
    `Esta configuração contém ${names.length} servidores (${names.join(", ")}). Este é o primeiro: adicione os outros um a um.`,
  connectorProblem: (reason) => {
    const [code = "", ...rest] = reason.split("\n");
    const more = rest.join("\n").trim();
    const known: Record<string, string> = {
      bad_name: "É preciso um nome curto, com letras minúsculas, números e hifens.",
      name_taken: "Esse nome já está em uso. Escolha outro.",
      program_missing: "Programa não encontrado. Informe o nome de um programa instalado ou o caminho completo.",
      bad_command: "Não é possível executar este comando.",
      bad_address: "É preciso um endereço em https://, ou em http:// se estiver neste PC.",
      bad_secret: "Uma chave está com o nome vazio, ou com um caractere proibido no nome ou no valor.",
      secret_missing: "Uma chave não está mais no cofre do Windows. Digite-a de novo.",
      secret_long: "Um valor é longo demais para o cofre do Windows.",
      server_ended: "O programa parou sem responder.",
      server_unreachable: "Não foi possível acessar este endereço.",
      catalog_away: "O catálogo do GitHub não responde. Você ainda pode adicionar um servidor à mão.",
      server_silent: "O servidor não responde como um servidor MCP.",
      server_refuses: "O servidor recusa o acesso. Entre na sua conta ou informe uma chave.",
      account_missing: "A conexão com este serviço não vale mais. Entre de novo.",
      sign_in_none: "Este serviço não oferece login com conta. Talvez precise de uma chave.",
      sign_in_closed: "Este serviço só aceita os apps que já conhece. Crie uma chave no site dele e adicione-a aqui.",
      sign_in_refused: "Você recusou o acesso no navegador.",
      sign_in_late: "O login demorou demais. Tente de novo.",
      sign_in_failed: "Não foi possível entrar.",
    };
    const found = Object.keys(known).find((key) => code.startsWith(key));
    const text = found ? known[found]! : code.replace(/^server_status /, "Resposta do servidor: ");
    return more ? `${text}\n${more}` : text;
  },
  agentsNote:
    "Um agente é um programa do seu PC, com a própria conta. O Semper o inicia e mostra o que ele faz. Clique em um agente para configurá-lo.",
  commonFile: "Comum a todos os agentes",
  commonFileNote:
    "Suas regras para todos os projetos. No início, está vazio. As regras de cada projeto prevalecem.",
  addAgent: "Adicionar um agente",
  addAgentNote:
    "Escolha um agente da lista oficial. Se ele ainda não estiver neste PC, o Semper ajuda você a instalá-lo. Depois, você entra uma vez.",
  searchAgent: "Buscar um agente",
  otherAgent: "Outro agente",
  agentFound: "Instalado",
  agentHalf: "Instalado, exceto o que o liga ao Semper",
  agentReady: "Pronto",
  withVersion: (name: string, version: string) => `${name} ${version}`,
  update: "Atualizar",
  updateReady: "Nova versão",
  updateWaits: "Esperando o agente terminar…",
  updating: "Atualizando…",
  updateSkip: "Não esta versão",
  agentOff: "Desativado",
  agentMissing: "Programa não encontrado",
  agentToInstall: "Para instalar pelo site dele. O Semper o vê assim que o Windows conhece o comando.",
  tryAgain: "Tentar de novo",
  agentName: "Nome",
  agentProgram: "Programa",
  agentProgramNote: "Vazio para o programa padrão. Caso contrário, o nome de um programa instalado ou o caminho completo.",
  agentCommand: "Comando",
  agentCommandNote: "O programa e suas opções. Ele precisa falar ACP, a linguagem comum dos agentes.",
  myAccount: "Minha conta",
  myProviders: "Meus provedores",
  provider: "Provedor",
  sellerOf: (name: string) => `via ${name}`,
  otherMakers: "Outros",
  providers: "Provedores",
  recentModels: "Recentes",
  searchModel: "Buscar um modelo",
  noProvider: "Nenhum por enquanto. Adicione um para ter modelos.",
  addProvider: "Adicionar um provedor",
  addProviderThere: (agent: string) => `${agent} pede isso na própria janela.`,
  searchProvider: "Buscar um provedor",
  otherProvider: "Outro serviço",
  otherProviderNote: "Qualquer serviço que fale como a OpenAI, na Internet ou neste PC.",
  modelsCount: (count: number) => (count === 1 ? "1 modelo" : `${count} modelos`),
  keyInVariable: (name: string) => `chave da variável ${name}`,
  onThisComputer: "neste PC",
  providerFields: { key: "Chave", address: "Endereço", name: "Nome", models: "Modelos" } as Record<string, string>,
  optional: "(opcional)",
  providerModelsNote: "Separados por vírgulas. Só se o serviço não der a lista.",
  providerKeyNote: (agent: string) => `O Semper entrega a chave a ${agent}, que a testa e a guarda. O Semper não a guarda.`,
  keyTried: "Testando…",
  keyNotChecked: (reason: string) => `A chave está guardada, mas não foi possível testá-la. ${reason}`,
  providerSaid: {
    refused: "A chave foi recusada.",
    needs_key: "Este serviço pede uma chave.",
    no_models: "Este serviço não dá a lista dos seus modelos. Escreva os nomes deles.",
    unprotected: "Este endereço não é criptografado: a chave poderia ser lida no caminho.",
  } as Record<string, string>,
  keepAnyway: "Continuar mesmo assim",
  removeProvider: "Esquecer este provedor",
  moreSettings: "Mais configurações",
  modeNote: "O que o agente faz sem perguntar a você",
  ownSettingsNote:
    "O que você configura neste agente fora do Semper também vale aqui, inclusive as permissões, e vice-versa. Vale para as novas conversas.",
  ownFiles: { settings: "Configurações", rules: "Instruções pessoais" },
  notJson: (reason: string) => `Este arquivo não foi salvo: não é um JSON válido, e o agente não conseguiria lê-lo. (${reason})`,
  agentStart: "Ao começar uma conversa",
  agentStartUnknown: "As opções aparecem aqui depois de uma primeira conversa com este agente.",
  startSame: "Como da última vez",
  startUsual: "O do agente",
  settingName: { mode: "Modo", model: "Modelo", thought_level: "Esforço" },
  agentLaunch: "Inicialização",
  addVariable: "Adicionar uma variável",
  agentVariablesNote:
    "Dadas a este agente a cada início, se o criador dele pedir: uma chave, outra conta. O Windows guarda os valores.",
  otherAccount: "Adicionar outra conta",
  otherAccountNote: "O mesmo agente uma segunda vez, com as próprias configurações",
  agentInstall: "Este programa não está instalado neste PC, ou o Semper não o encontra.",
  agentSite: "Abrir o site",
  agentProblem: (reason) => {
    const known: Record<string, string> = {
      sign_in_none: "O agente não oferece mais esta forma de entrar.",
      sign_in_late: "O login demorou demais. Tente de novo.",
      elsewhere_empty: "O agente não forneceu nada desta conversa.",
      elsewhere_known: "Esta conversa já está no Semper.",
      untrusted: "Você ainda não confia nesta pasta.",
      agent_off: "Este agente está desativado. Você pode reativá-lo em Configurações → Agentes ou passar a conversa para outro.",
      agent_absent: "programa não encontrado. Configurações → Agentes mostra como instalá-lo.",
      update_failed: "a atualização não deu certo. Feche as outras janelas em que este agente está aberto e tente de novo.",
      link_failed: "não foi possível baixar o que liga o Semper a este agente. É preciso ter Node.js e internet, uma única vez. Depois, tente de novo.",
      no_agent: "Este agente não está mais aqui. Passe a conversa para outro ou adicione-o de novo em Configurações → Agentes.",
      bad_name: "É preciso um nome de até 40 caracteres, com pelo menos uma letra sem acento ou um número.",
      program_missing: "Programa não encontrado. Informe o nome de um programa instalado ou o caminho completo.",
      bad_command: "Não é possível executar este comando.",
      bad_variable: "Uma variável tem um caractere proibido no nome ou no valor.",
      variable_taken: "O Semper já define esta variável.",
      secret_missing: "Um valor não está mais no cofre do Windows. Digite-o de novo.",
      secret_long: "Um valor é longo demais para o cofre do Windows.",
    };
    const code = Object.keys(known).find((key) => reason === key || reason.endsWith(`: ${key}`));
    return code ? reason.slice(0, -code.length) + known[code] : reason;
  },
  openFolder: "Abrir a pasta",
  theme: "Tema",
  themeMode: "Claro ou escuro",
  themes: { system: "Como o Windows", light: "Claro", dark: "Escuro" },
  themeNotes: {
    system: "O Semper muda junto com o Windows: escolha um tema para cada caso.",
    light: "Sempre claro.",
    dark: "Sempre escuro.",
  },
  whenWindows: { light: "Quando o Windows está claro", dark: "Quando o Windows está escuro" },
  fonts: "Fontes",
  font: "fonte",
  fontSize: "tamanho",
  zones: {
    interface: "Interface",
    mine: "Suas mensagens",
    replies: "Respostas dos agentes",
    code: "Código",
    terminal: "Terminal",
  },
  zoneNotes: {
    interface: "Menus, listas e botões",
    mine: "O que você escreve",
    replies: "O que os agentes respondem",
    code: "Arquivos, alterações, comandos",
    terminal: "Os terminais que você abre",
  },
  usualFont: "A original",
  asZone: (zone) => `Como “${zone}”`,
  sameSize: (size) => `Igual (${size} px)`,
  monoFonts: "Largura fixa",
  otherFonts: "As outras",
  sample: {
    title: "Exemplo: uma conversa com estas fontes",
    mine: "Adicione o total do carrinho.",
    replies: "Pronto: o total acompanha cada mudança de quantidade.",
  },
  motion: "Movimento",
  still: "Reduzir animações",
  stillNote: "Nada desliza nem gira. Sem isso, o Semper segue a configuração do Windows.",
  resetLook: "Restaurar a aparência original",
  notifications: "Notificações",
  notifyDone: "Avisar quando um agente terminar",
  notifyAsking: "Avisar quando um agente aguardar minha decisão",
  notifySound: "Com som",
  awake: "Impedir a suspensão durante o trabalho",
  awakeNote: "Enquanto um agente trabalha, o computador continua ligado. A tela ainda pode desligar.",
  trustedFolders: "Pastas confiáveis",
  searchAllowed: "Buscar uma pasta ou um site",
  trustedFoldersNote:
    "Se você remover uma, o Semper vai pedir sua aprovação de novo antes que um agente trabalhe nela.",
  readableSites: "Sites que o agente sempre pode ler",
  readableSitesNote: "Se você remover um, o agente terá que pedir de novo.",
  none: "Nenhum item.",
  remove: "Remover",

  trustTitle: "Você confia nesta pasta?",
  trustText:
    "O agente vai ler o conteúdo dela e aplicar as configurações que ela contém, inclusive comandos automáticos. Se você não sabe de onde ela vem, não continue.",
  trust: "Confiar nesta pasta",
  cancel: "Cancelar",

  placeholder: "Descreva o que você quer fazer",
  takeNext: "Usar esta sugestão (→)",
  placeholderRunning: "Escreva para detalhar seu pedido enquanto ele trabalha",
  send: "Enviar",
  dictate: "Ditar",
  dictateNow: "Ouvindo…",
  dictateEnd: "Escrever o que eu disse (Esc para desistir)",
  dictateWriting: "Escrevendo o que você disse…",
  dictation: "Ditado",
  dictationNote: (bytes) =>
    `O reconhecimento de voz ocupa ${Math.round(bytes / 1e6)} MB neste PC. Se for removido, será oferecido de novo na próxima vez.`,
  dictationFirst: (bytes) =>
    `Para ditar, o Semper precisa primeiro baixar o reconhecimento de voz: ${Math.round(bytes / 1e6)} MB, uma única vez. Depois, tudo acontece neste PC: sua voz não é enviada nem guardada.`,
  dictationGet: "Baixar",
  dictationFailed: (why) => `O download não funcionou: ${why}`,
  nothingHeard: "Não ouvi nada. Verifique se o microfone certo está escolhido no Windows.",
  noMicrophone: "Nenhum microfone neste PC.",
  microphoneRefused:
    "O Windows não deixa o Semper ouvir. Nas Configurações do Windows: Privacidade e segurança, depois Microfone.",
  sendLater: "Enviar quando ele terminar",
  later: "Mensagens para enviar depois",
  laterAt: (date) => `Retoma automaticamente ${at(date)}`,
  laterNow: "Enviar agora",
  laterChange: "Pegar esta mensagem de volta para editar",
  laterRemove: "Não enviar mais",
  laterFiles: "Arquivos anexados",
  resumeOffer: (date) => `Retomar automaticamente ${at(date)}`,
  resumeText: "O limite da minha conta foi liberado. Continue de onde você parou.",
  add: "Adicionar",
  foldersWith: (name: string) => `Outras pastas de “${name}”`,
  folderCount: (count) => `${count} pastas neste projeto`,
  addFolder: "Adicionar uma pasta",
  addFolderTo: (name: string) => `Adicionar uma pasta a ${name}`,
  removeFolder: (name) =>
    `Remover “${name}” do projeto. Os arquivos dela ficam onde estão.`,
  folderOverlap: "Esta pasta já contém uma pasta do projeto, ou está dentro de uma.",
  addImage: "Adicionar um arquivo",
  removeImage: "Remover este arquivo",
  badImage: "Não foi possível ler este arquivo.",
  pastedText: (lines) => `Texto colado, ${lines} ${lines === 1 ? "linha" : "linhas"}`,
  removePasted: "Remover da mensagem",
  insertPasted: "Colocar no texto",
  toEnd: "Ir para o fim",
  newBelow: "Tem mais abaixo",
  background: "Em segundo plano",
  backgroundDone: "Concluído",
  backgroundMore: (count) => `e mais ${count}`,
  model: "Modelo",
  usualModel: "O modelo padrão dele",
  workKind: { agent: "Subagente", command: "Comando" },
  workState: { ended: "concluído", failed: "falhou", stopped: "parado" },
  look: "Ver",
  noOutput: "Nada por enquanto.",
  duration: (time) => {
    const seconds = Math.max(0, Math.round(time / 1000));
    if (seconds < 60) return `${seconds} s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min ${seconds % 60} s`;
    return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  },
  agent: "Agente",
  stop: "Parar",
  stopping: "Parando…",
  working: "O agente está trabalhando",
  seeWork: "Ver o que ele faz",
  /** Said by the agent, when it does not say it itself. */
  doing: {
    think: "Estou pensando",
    sums: "Estou resumindo a conversa para liberar espaço",
    answer: "Escrevo minha resposta",
    wait: "Preciso de você",
    read: (file?: string) => (file ? `Leio ${file}` : "Estou lendo"),
    write: (file?: string) => (file ? `Escrevo em ${file}` : "Estou escrevendo"),
    remove: (file?: string) => (file ? `Excluo ${file}` : "Excluo um arquivo"),
    move: (file?: string) => (file ? `Movo ${file}` : "Movo um arquivo"),
    search: (words?: string) => (words ? `Procuro “${words}”` : "Procuro nos arquivos"),
    fetch: (words?: string) => (words ? `Consulto ${words}` : "Consulto a web"),
    run: "Executo um comando",
    use: (name: string) => `Uso ${name}`,
  },
  closeAgent: "Fechar o agente",
  emptyConversation: "Escreva sua primeira mensagem para iniciar o agente nesta pasta.",

  thought: "Raciocínio",
  nextView: "Mudar a exibição",
  views: { normal: "Resumida", thinking: "Raciocínio", detailed: "Detalhada" },
  viewNotes: {
    normal: "O trabalho do agente ocupa uma linha entre duas mensagens.",
    thinking: "Como a resumida, com o raciocínio do agente.",
    detailed: "Cada ação com o resultado, e o raciocínio.",
  },
  beside: "Abrir ao lado",
  besideHint: "Alt + clique na lista, ou arraste para o lado",
  leave: "Fechar este lado",
  duplicate: "Duplicar",
  duplicating: "Duplicando…",
  copyOf: (title) => `${title} (cópia)`,
  goBack: "Voltar aqui",
  goBackTitle: "Voltar para antes desta mensagem?",
  goBackText:
    "Esta mensagem e tudo o que vem depois sairão da conversa, e o agente vai esquecê-los. A mensagem volta para o campo de texto.",
  goBackNoFiles: "O estado dos arquivos naquele momento não é conhecido: eles não vão mudar.",
  goBackFiles: (count) => `Também restaurar ${files(count)} como antes`,
  goBackFilesNote:
    "Inclui tudo o que mudou no projeto desde esta mensagem, mesmo que não tenha sido o agente.",
  goBackConfirm: "Voltar",
  duplicateHere: "Manter e duplicar",
  duplicateHereNote:
    "“Manter e duplicar” deixa esta conversa como está e abre outra que termina antes desta mensagem.",
  oneMoment: "Um momento…",
  branchProblem: (reason) => {
    switch (reason) {
      case "busy":
        return "Possível quando o agente terminar.";
      case "no_point":
        return "O agente não encontra esta mensagem com certeza na memória dele. Nada mudou. Tente com outra mensagem.";
      case "untrusted":
        return "Você não confia mais nesta pasta. Envie uma mensagem para voltar a confiar.";
      case "no_rewind":
        return "Este agente ainda não consegue voltar a uma mensagem específica. Você pode duplicar a conversa inteira pelo menu dela, na lista.";
      case "no_branch":
        return "Este agente não consegue voltar atrás nem duplicar.";
      case "apart":
        return "Ainda não é possível duplicar uma conversa que trabalha na própria cópia do projeto.";
      case "changed":
        return "Um arquivo mudou nesse meio-tempo. Nada foi alterado. Tente de novo.";
      default:
        return reason;
    }
  },
  activity: ([first = "", ...rest]) =>
    rest.length === 0
      ? first
      : `${first}, e mais ${rest.length} ${rest.length === 1 ? "ação" : "ações"}`,
  missed: (count) => `${count} ${count === 1 ? "não concluída" : "não concluídas"}`,
  toolStatus: {
    pending: "aguardando",
    in_progress: "em andamento",
    completed: "concluído",
    failed: "não concluído",
    interrupted: "interrompido",
  },

  permissionFrom: (agent) => `O subagente “${agent}” aguarda sua decisão`,
  permissionMore: (count) =>
    count === 1 ? "Mais 1 pedido em seguida" : `Mais ${count} pedidos em seguida`,
  asks: {
    run: "Executar este comando?",
    change: (file: string) => `Alterar ${file}?`,
    changeMany: (count: number) => `Alterar ${files(count)}?`,
    create: (file: string) => `Criar ${file}?`,
    remove: (file?: string) => (file ? `Excluir ${file}?` : "Excluir um arquivo?"),
    move: (file?: string) => (file ? `Mover ${file}?` : "Mover um arquivo?"),
    read: (file?: string) => (file ? `Ler ${file}?` : "Ler estes arquivos?"),
    web: "Consultar a web?",
    use: (name: string) => `Usar ${name}?`,
    other: "Permitir esta ação?",
  },
  showAll: (lines: number) => `Mostrar tudo (${lines} linhas)`,
  approvePlan: "Aprovar este plano?",
  siteTitle: (site, access) =>
    access === "read" ? `Deixar o agente ver ${site}?` : `Deixar o agente agir em ${site}?`,
  siteNote: {
    read: "Ele verá as páginas deste site como você, inclusive suas contas, se estiverem conectadas na prévia.",
    act: "Ele poderá clicar e digitar por você neste site. Senhas e cartões continuam só com você.",
  },
  siteOnce: "Nesta conversa, 24 h",
  siteAlways: "Sempre deixar ver este site",
  allow: "Permitir",
  reject: "Recusar",

  replies: "Respostas sugeridas",
  advised: "Recomendada",
  repliesKeys: "Escolher a primeira, quando nada está escrito",
  questionStep: (step, all) => `${step} de ${all}`,
  questionNext: "Próxima",
  questionBack: "Pergunta anterior",
  questionTitle: "O agente tem uma pergunta para você",
  openPage: "Abrir a página",
  on: "Ativado",
  off: "Desativado",
  /** How many choices the agent wants. */
  howMany: (least: number, most: number | null) =>
    most === null ? `Pelo menos ${least}` : least === 0 ? `No máximo ${most}` : `De ${least} a ${most}`,
  compacted: "A conversa foi resumida para liberar espaço.",
  reply: "Responder",
  skip: "Pular",

  project: "Projeto",
  projectReading: "Lendo o projeto…",
  understand: "Entender este projeto",
  understandNamed: (name) => `Entender ${name}`,
  understandAgain: "Refazer esta página",
  projectWhy: "Aqui você tem, em uma página:",
  projectGets: [
    "para que ele serve, em poucas frases",
    "um diagrama das partes e das ligações entre elas, para explorar até o código",
    "um exemplo, passo a passo, do que acontece quando ele é usado",
    "os comandos para instalar, iniciar e testar",
  ],
  projectEmpty: "Este projeto ainda está vazio. Haverá o que entender a partir dos primeiros arquivos.",
  projectExplaining: "Esta página vai se preencher sozinha.",
  projectStopped: "A análise parou antes do fim.",
  runIt: "Abrir no terminal",
  runNote: "Escreve este comando no terminal do Semper. Enter o executa.",
  projectOutdated: "As pastas do projeto mudaram desde esta análise.",
  projectFollow: "Ver a conversa",
  projectNoStart: "O projeto não indica nenhum comando.",
  projectExplainNote: (agent) => `Com ${agent}. Conta no seu uso.`,
  projectRequest:
    "Analise este projeto para preencher a página “Entender”: para que ele serve, um diagrama da arquitetura, um exemplo passo a passo do que acontece quando ele é usado, um diagrama dos dados, se ele os guarda em tabelas, e os comandos. Comece com project_parts, leia o código sem executar nem alterar nada e depois use project_explain. Se você não tiver essas ferramentas, me diga para abrir uma nova conversa.",
  enterBlock: "Entrar neste bloco",
  enterBlockNote: "Ou clique duas vezes nele. Esc para sair.",
  explainBlock: "Mostrar o que há dentro",
  explainBlockAgain: "Refazer este diagrama",
  blockExplaining: "O diagrama vai aparecer sozinho.",
  blockRequest: (title: string, block: string) =>
    `Mostre o interior do bloco “${title}” da página “Entender”. Comece com project_parts com block: "${block}", leia os arquivos dele sem executar nem alterar nada e depois use project_detail com o mesmo block. Se você não tiver essas ferramentas, me diga para abrir uma nova conversa.`,
  projectBy: (agent, at) =>
    `Analisado por ${agent} em ${new Date(at).toLocaleDateString(locale, { day: "numeric", month: "long" })}`,
  stale: "para rever",
  staleNote: "Estas linhas mudaram desde a explicação",
  projectFiles: (count, more) => `${more ? "Mais de " : ""}${files(count)}`,
  languagesOther: "Outros",
  pulse: (count, last) => (count === 0 ? `Último commit: ${last}` : `${commits(count)} em 30 dias, último: ${last}`),
  languageShare: (name, share) => `${name} ${share < 1 ? "< 1" : Math.round(share)}%`,
  licence: "Licença",
  licenceNone: "Sem licença",
  licenceNoneNote: "Nenhuma licença encontrada. Se este código não é seu, pergunte antes de reutilizá-lo.",
  licenceRead: "Leia a licença antes de reutilizar este código.",
  licenceWhat: {
    MIT: "Em resumo: reutilizável, mesmo modificado ou vendido, mantendo o aviso original.",
    ISC: "Em resumo: reutilizável, mesmo modificado ou vendido, mantendo o aviso original.",
    BSD: "Em resumo: reutilizável, mesmo modificado ou vendido, mantendo o aviso original.",
    Apache:
      "Em resumo: reutilizável, mesmo modificado ou vendido, mantendo os avisos e indicando suas alterações.",
    MPL: "Em resumo: reutilizável, mas os arquivos originais que você modificar continuam abertos se você distribuir.",
    AGPL: "Em resumo: se você distribuir sua versão ou oferecê-la online, o código deve ser aberto sob a mesma licença.",
    LGPL: "Em resumo: utilizável como biblioteca; se você a modificar e distribuir, suas alterações continuam abertas.",
    GPL: "Em resumo: se você distribuir sua versão, o código deve ser aberto sob a mesma licença.",
    Unlicense: "Em resumo: sem condições.",
  },
  projectMade: "Como é feito",
  projectExport: "Salvar esta página em um arquivo, para quem não tem o Semper",
  projectWorks: "Como funciona",
  projectKeeps: "O que ele guarda",
  projectStart: "Comandos do projeto",
  startIn: (folder) => `Em ${folder}:`,
  widen: "Ampliar",
  narrow: "Reduzir",
  filesChanged: (count) => `${files(count)} ${count === 1 ? "alterado" : "alterados"}`,
  blockUses: "Usa:",
  blockUsedBy: "Usado por:",
  blockFiles: "Arquivos:",
  linkTold: "segundo o agente",
  artifacts: "Artefatos",
  allArtifacts: "Todos os artefatos do projeto",
  noArtifacts: "Nada ainda. Peça ao agente uma página, um documento ou uma imagem.",
  artifactKinds: { page: "Página", text: "Documento", image: "Imagem" },
  versions: "Versões",
  version: (number) => `Versão ${number}`,
  backToVersion: "Voltar para esta versão",
  exportAs: "Exportar",
  exportPdf: "PDF",
  exportPicture: "Imagem (PNG)",
  exportFile: (format: string) => `Arquivo ${format}`,
  exporting: "Exportando…",
  exported: (name: string) => `Salvo: ${name}`,
  pointAt: "Mostrar um elemento ao agente",
  pointing: "Clique no que você quer mudar. Esc para cancelar.",
  pointedAt: (where: string) => `o elemento \`${where}\`:`,
  pageFailed: "A página tem um erro:",
  fixWithAgent: "Corrigir com o agente",
  fixPage: "a página tem um erro, corrija-o.",
  draftKept: "Você tem mudanças feitas à mão.",
  fullScreen: "Tela cheia",
  openElsewhere: "Abrir fora do Semper",
  copyContent: "Copiar o conteúdo",
  olderVersion: "Versão anterior",
  newerVersion: "Próxima versão",
  whatChanged: "O que mudou",
  pageWidth: "Largura da página",
  pageWidths: { fit: "Ajustada", phone: "Celular", tablet: "Tablet", computer: "Computador" },
  keepVisual: "Guardar",
  keepVisualHint: "Colocar nos artefatos do projeto e abrir ao lado da conversa",
  noVisual: "Não é possível mostrar este visual.",
  artifactTalkAbout: (title, id) => `Sobre o artefato “${title}” (${id}): `,
  when: (at) =>
    new Date(at).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
  diagram: "Diagrama",
  diagramOpen: "Abrir",
  diagramLarger: "Aproximar (Ctrl + roda do mouse)",
  diagramSmaller: "Afastar (Ctrl + roda do mouse)",
  diagramWhole: "Ver tudo",
  diagramWholeNote: "Ver o diagrama inteiro. Arraste para se mover.",
  diagramHint: "Clique em um bloco para ver o que ele faz e o código dele.",
  diagramDeepHint:
    "Clique em um bloco para ver o que ele faz e o código dele. Clique duas vezes em um bloco empilhado para entrar nele.",
  diagramLost: "Estas linhas mudaram desde o diagrama. Abra o arquivo ou peça um novo diagrama.",
  diagramNoCode: "Este bloco está fora do código deste projeto.",
  diagramPlanned: "Ainda não programado",
  diagramNoneYet: "Esta parte ainda não foi programada, ou está fora do código deste projeto.",
  diagramLinks: { main: "Caminho principal", side: "Outras ligações", wait: "Aguardando alguém" },
  diagramTalk: "Falar sobre isso",
  diagramChanged: (count) => (count === 1 ? "1 bloco alterado" : `${count} blocos alterados`),
  diagramStale: (count, steps) =>
    count === 1
      ? `1 ${steps ? "etapa" : "bloco"} para rever: o código mudou`
      : `${count} ${steps ? "etapas" : "blocos"} para rever: o código mudou`,
  tablesHint: "Clique em uma tabela para ver para que ela serve e o código dela. Uma ligação vai de ∞ a 1: várias linhas de um lado, uma só do outro.",
  statesHint: "Clique em um estado para ver o que ele significa e o código dele. Ponto cheio: o início. Ponto em um círculo: o fim.",
  tableMore: (count) => (count === 1 ? "mais 1 coluna" : `mais ${count} colunas`),
  exchangeStep: (number, title, from, to) =>
    from === to ? `${number}. ${title}, ${from}` : `${number}. ${title}, de ${from} para ${to}`,
  exchangeHint: "Clique em uma etapa para ver o que acontece nela e o código dela.",
  exchangeNoCode: "Esta etapa está fora do código deste projeto.",
  exchangeAnswer: "Resposta",
  exchangeAlways: "Em todos os casos",
  diagramTalkAbout: (block, diagram, source, steps) =>
    `Sobre ${steps ? "a etapa" : "o bloco"} “${block}” do diagrama “${diagram}”${source ? ` (${source.path}:${source.line})` : ""}: `,
  andMore: (count) => `e mais ${count}`,

  changes: "Alterações",
  changesNote:
    "Tudo o que mudou no projeto, pelo agente, pelos comandos dele ou por você. Os arquivos ignorados pelo Git e os de mais de 10 MB não entram.",
  changedBlocks: (count) => `${count} ${count > 1 ? "blocos afetados" : "bloco afetado"} no diagrama`,
  reviewed: "Revisado",
  reviewNote: "Marca este arquivo como revisado e abre o próximo. Se ele mudar, será preciso revisá-lo de novo.",
  reviewedOf: (read, all) => `${read} de ${all} ${all === 1 ? "revisado" : "revisados"}`,
  unchanged: (count) => `${count} ${count > 1 ? "linhas não modificadas" : "linha não modificada"}`,
  showLines: "Mostrar",
  undoPart: "Desfazer este trecho",
  undoneLines: "1 trecho restaurado.",
  folderGone: "A pasta desta conversa não existe mais.",
  noChanges: "Nenhum arquivo mudou.",
  changesUnknown: "O estado da pasta ainda não é conhecido: ele é registrado a cada mensagem.",
  since: "Desde",
  sinceWhat: { start: "Desde o início", message: "Última mensagem" },
  changeKind: { added: "novo", deleted: "excluído" },
  undo: { added: "Excluir este arquivo", modified: "Desfazer", deleted: "Restaurar este arquivo" },
  undoAll: "Desfazer tudo",
  undoAllConfirm: (files) => `Desfazer ${files > 1 ? `os ${files} arquivos` : "este arquivo"}`,
  undoLocked: "Possível quando o agente terminar",
  undone: (count) => `${files(count)} ${count === 1 ? "restaurado" : "restaurados"}.`,
  redo: "Refazer as alterações",
  restoreProblem: (reason) =>
    ({
      busy: "Um agente está trabalhando nesta pasta. Espere ele terminar.",
      changed: "Um destes arquivos acabou de mudar. A lista está atualizada: confira e tente de novo.",
    })[reason] ?? reason,
  binary: "Este arquivo não é texto.",
  tooLong: "Linhas demais mudaram para mostrar aqui.",
  onlyLineEnds: "Só as quebras de linha mudaram.",
  otherEdits: "Outras edições do agente",
  otherEditsNote:
    "Fora do projeto ou ignoradas pelo Git: o Semper não pode desfazê-las. As que já voltaram ao ponto de partida também aparecem aqui.",

  terminal: "Terminal",
  newTerminal: "Novo terminal",
  endTerminal: "Encerrar este terminal",
  findInTerminal: "Buscar no terminal",
  hide: "Ocultar",
  noTerminal: "Nenhum terminal aberto nesta conversa.",
  quote: "Citar na mensagem",

  preview: "Prévia",
  address: "Endereço",
  back: "Página anterior",
  reload: "Recarregar",
  openOutside: "Abrir no navegador",
  startServer: "Iniciar",
  startingServer: "Iniciando…",
  stopServer: "Parar",
  serverRuns: "Servidor local em execução",
  logs: "Log",
  loading: "Carregando…",
  previewHint: "Inicie um servidor ou digite o endereço de um site.",
  previewEmpty: "Digite o endereço de um site ou peça ao agente para iniciar o projeto na prévia.",
  blockedPage: (url) => `Não aberto aqui: ${url}`,
  newTab: "Nova aba",
  closeTab: "Fechar a aba",
  agentTab: "O agente está trabalhando nesta aba",
  siteAccess: {
    none: "O agente não vê este site",
    read: "O agente pode ver este site",
    act: "O agente pode ver este site e agir nele",
  },
  takeBack: "Remover",
  clearCookies: "Sair de todos os sites",
  clearCookiesNote: "Apaga os cookies e os dados de todos os sites abertos na prévia",
  previewProblem: (reason) =>
    reason === "changed"
      ? "O comando deste servidor acabou de mudar. Leia de novo antes de iniciá-lo."
      : reason.includes("only opens web pages") || reason.includes("invalid")
        ? "Este não é o endereço de um site."
        : reason.includes("too many tabs")
          ? "Há abas demais abertas. Feche uma."
          : reason,

  files: "Arquivos",
  openFile: "Abrir",
  showTree: "Mostrar as pastas",
  treeRight: "Pastas à direita",
  showIgnored: "Arquivos ignorados pelo Git",
  wrapLines: "Quebrar linhas longas",
  foldAll: "Fechar todas as pastas",
  copyPath: "Copiar o caminho",
  seeLook: "Pré-visualização",
  searchFile: "Buscar um arquivo",
  reveal: "Mostrar no Explorador de Arquivos",
  openWith: (editor) => `Abrir no ${editor}`,
  edit: "Editar",
  save: "Salvar",
  discardEdit: "Descartar",
  discardTitle: "Descartar suas alterações?",
  discardText: (file) => `O que você escreveu em ${file} será perdido.`,
  unsavedEdits: "Ainda não salvos",
  locked: {
    outside: "Este arquivo não está na pasta da conversa.",
    format: "Este arquivo não está em UTF-8, ou mistura vários finais de linha. Salvá-lo aqui o danificaria.",
  },
  fileChanged:
    "Este arquivo mudou enquanto você o editava. Veja o que sua versão mudaria na que está no disco.",
  fileGone: "Este arquivo não está mais no disco. Sua versão continua aqui.",
  keepMine: "Manter minha versão",
  takeTheirs: "Usar a do disco",
  notSaved: (reason) => `O arquivo não foi salvo: ${reason}`,
  editorPhrases: {
    Find: "Buscar",
    Replace: "Substituir",
    next: "próximo",
    previous: "anterior",
    all: "tudo",
    "match case": "maiúsculas/minúsculas",
    regexp: "regex",
    "by word": "palavra inteira",
    replace: "substituir",
    "replace all": "substituir tudo",
    close: "fechar",
  },
  comment: "Seu comentário para o agente",
  commentLine: (line) => `Comentar a linha ${line}`,
  addComment: "Adicionar à mensagem",
  commented: (path, line, removed, code, comment) =>
    `Em \`${path}\`, linha ${line}${removed ? " (excluída)" : ""}:\n${code}\n${comment}`,
  notText: "Este arquivo é grande demais, ou não é texto.",
  notPlayed: "O Semper não consegue reproduzir este arquivo, ou não por inteiro.",
  openPlayer: "Abrir no seu player",
  unreadable: (path) => `Não foi possível ler ${path}.`,
  newFile: "novo",
  close: "Fechar",
  copy: "Copiar",
  copied: "Copiado",
  fullDate: (at) => new Date(at).toLocaleString(locale, { dateStyle: "full", timeStyle: "short" }),
  seeCode: "Ver o código",
  seeDrawing: "Ver o desenho",
  footnotes: "Notas",
  footnoteBack: "Voltar ao texto",
  framed: {
    note: "Nota",
    tip: "Dica",
    important: "Importante",
    warning: "Atenção",
    caution: "Perigo",
  },

  handoverTitle: "Continuar com outro agente",
  handoverText:
    "Ele recebe o texto desta conversa e a lista das ações feitas, e continua na mesma pasta. Tudo isso é enviado ao provedor do modelo dele. Ele começa no próprio modo, mostrado abaixo do campo de mensagem.",
  handoverGo: "Continuar",
  handoverOffer: "Continuar com outro agente…",
  handoverProblem: (reason) =>
    reason === "busy" ? "Um agente ou um comando ainda está trabalhando. Espere terminar ou pare-o." : reason,
  goOn: "Retome de onde parou.",

  endedWhy: {
    max_tokens: "A resposta atingiu o tamanho máximo. Escreva “continue” para receber o restante.",
    max_turn_requests: "O agente atingiu o número máximo de etapas. Escreva “continue” para que ele prossiga.",
    refusal: "O modelo se recusou a responder a esta mensagem.",
    cancelled: "O agente parou antes do fim.",
  },
  tooManyFiles: "ela contém arquivos demais.",
  /** The same. */
  noGit: "é preciso o Git, grátis em git-scm.com. Depois, abra o Semper de novo.",
  notice: (code, text) => {
    switch (code) {
      case "stopped":
        return "Parado. O agente e todos os comandos dele foram fechados; sua próxima mensagem vai retomar a conversa.";
      case "context_lost":
        return "O agente não encontrou esta conversa na memória dele: ele recomeça com o texto das mensagens.";
      case "copy_again":
        return `A cópia desta conversa e a branch dela não existiam mais. O Semper as recriou a partir de ${text}. O que não estava em nenhum commit não pôde ser recuperado.`;
      case "one_folder":
        return "Este agente só consegue trabalhar em uma pasta: ele não recebe as outras pastas do projeto.";
      case "servers_missing":
        return `Servidores não passados ao agente, porque não funcionam: ${text}. Teste-os em Configurações, página Ferramentas.`;
      case "mode":
        return `O agente passou para o modo “${text}”.`;
      case "work":
        return `Não foi possível parar este comando: ${text}`;
      case "setting":
        return `Esta configuração não foi aplicada: ${text}`;
      case "untracked":
        return `Não é possível acompanhar nem desfazer as alterações desta pasta: ${text}`;
      case "restored_lines":
        return `Um trecho restaurado: ${text}.`;
      case "restored":
      case "redone": {
        const names = text.split("\n");
        const what = names.length <= 3 ? names.join(", ") : `${names.length} arquivos`;
        return code === "redone" ? `Alterações refeitas: ${what}.` : `Restaurado: ${what}.`;
      }
      case "ended":
        return `O agente foi interrompido (${text}).`;
      case "quota":
        return `Limite da conta atingido: ${text}`;
      case "handover":
        return `${text} assume a partir daqui e recebe o texto da conversa com sua próxima mensagem.`;
      case "signed_out":
        return `Entre na conta do agente e envie sua mensagem de novo.${text && `\n${text}`}`;
      case "compacted":
        return "A conversa foi resumida para liberar espaço.";
      case "not_compacted":
        return `O agente não conseguiu resumir a conversa.${text && `\n${text}`}`;
      case "failed":
        return `O agente não conseguiu continuar: ${text}`;
      default:
        return text;
    }
  },
};
