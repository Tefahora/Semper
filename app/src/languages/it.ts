import type { Texts } from "../strings";
import { ago, region } from "./region";

const locale = region("it");
const commits = (count: number) =>
  count === 1 ? "1 commit" : `${count.toLocaleString(locale)} commit`;
/** The day only when it is not today or tonight. */
const at = (date: Date) => {
  const near = date.getTime() - Date.now() < 20 * 60 * 60 * 1000;
  const time = date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const day = date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  return `${near ? "" : `${day} `}alle ${time}`;
};
/** The word "file" does not change in the plural. */
const files = (count: number) => `${count.toLocaleString(locale)} file`;
/** "il 5 marzo", but "l’8 marzo" and "l’11 marzo". */
const onDay = (date: Date) =>
  `${[8, 11].includes(date.getDate()) ? "l’" : "il "}${date.toLocaleDateString(locale, { day: "numeric", month: "long" })}`;

export const it: Texts = {
  newConversation: "Nuova conversazione",
  newInFolder: (folder) => `Nuova conversazione in ${folder}`,
  newLoose: "Nuova conversazione senza progetto",
  noProject: "Senza progetto",
  noProjectNote: "Per parlare. Potrai farne un progetto in seguito.",
  makeProject: "Trasforma in progetto",
  makeProjectNote: "La cartella e la conversazione restano come sono.",
  projects: "Progetti",
  showMore: (count) => `Mostra ${count} in più`,
  showLess: "Mostra meno",
  asksQuestion: "Ti fa una domanda",
  seeChanges: "Vedi le modifiche",
  withValue: (name, value) => `${name}: ${value}`,
  archives: "Archivio",
  archivesNote: "Le conversazioni che hai messo da parte. Aprile, rimettile nell’elenco o eliminale.",
  archivesEmpty: "Qui non c’è nulla. Per mettere da parte una conversazione, scegli “Archivia” nel suo menu.",
  usage: "Utilizzo",
  usageTitle: "Utilizzo degli agenti",
  spentToday: "Oggi",
  usageNone: "Ancora nessun dato. Arriva quando l’agente lavora, se lo comunica.",
  usageAgain: "È iniziato un nuovo periodo. Il dato arriverà quando l’agente lavorerà.",
  usageTold: (name, ago) => `Secondo ${name}, ${ago}`,
  usageCost: (name) => `Secondo l’agente ${name}, per ciò che fai qui. Fa fede la fattura del tuo account.`,
  usageCosts: "Secondo i tuoi agenti, per ciò che fai qui. Fa fede la fattura del tuo account.",
  usageOthers: (count) => (count === 1 ? "+ 1 altro" : `+ altri ${count}`),
  usageAccount: "Vedi il mio account",
  usageShow: "Mostra",
  usageShown: { today: "Se usato oggi", always: "Sempre", never: "Mai" },
  library: "Raccolta",
  libraryNote: "Le pagine, i documenti e le immagini creati dai tuoi agenti, in tutti i tuoi progetti.",
  libraryEmpty: "Ancora nulla. Chiedi a un agente una pagina, un documento o un’immagine: li ritroverai qui.",
  everyKind: "Tutto",
  panelButtons: "Pannelli",
  /** In a narrow list: the unit is enough. */
  short: (time) => {
    const minutes = Math.floor(time / 60_000);
    if (minutes < 1) return "ora";
    if (minutes < 60) return `${minutes} min`;
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h`;
    return `${Math.floor(minutes / 60 / 24)} g`;
  },
  conversations: "Conversazioni",
  chooseFolder: "Scegli una cartella",
  home: "Home",
  homeTitle: "Che cosa vuoi fare?",
  welcomeTitle: "Ti diamo il benvenuto in Semper",
  welcomeNote: "I tuoi agenti di codice, in un unico posto. Ognuno è il programma del suo produttore, con il proprio account.",
  welcomeStart: "Da dove cominciamo?",
  welcomeAgent: "Quale agente vuoi collegare?",
  welcomeInstall: "Ora installalo.",
  connectAgent: "Collega",
  everyAgent: "Vedi tutti gli agenti",
  welcomeNode: "Prima, Node.js. Gli agenti ne hanno bisogno.",
  install: "Installa",
  installNote: "«Installa» esegue questo comando qui, in un terminale. Se chiede qualcosa, rispondi lì. Semper vede da solo quando ha finito.",
  signInOnce: "Installato. Accedi una volta, nel terminale.",
  installedElsewhere: "Già installato altrove?",
  homeAsking: "In attesa di te",
  homeNow: "In questo momento",
  homeCalm: "Tutto letto. Niente ti aspetta.",
  homeWaits: (n) => (n === 1 ? "1 agente ti aspetta" : `${n} agenti ti aspettano`),
  homeWorks: (n) => (n === 1 ? "1 agente lavora" : `${n} agenti lavorano`),
  homeToRead: (n) => (n === 1 ? "1 risposta da leggere" : `${n} risposte da leggere`),
  markAllRead: "Segna tutto come letto",
  draftOf: (words) => `Bozza: ${words}`,
  homeProjects: "Riprendi",
  compareWith: (name) => `Confronta con ${name}`,
  compareSee: "Vedi il confronto",
  compareNote: "Un agente legge i due progetti senza cambiare nulla. Conta nel tuo utilizzo.",
  compareNamed: (mine, theirs) => `${mine} e ${theirs}`,
  compareRequest: (mine, theirs) =>
    `Confronta «${mine}», il progetto di questa conversazione, con «${theirs}». Leggi entrambi senza eseguire né cambiare nulla. Dimmi che cosa hanno in comune, che cosa li distingue davvero e soprattutto che cosa vale la pena riprendere da «${theirs}» in «${mine}», e dove. Cita i file e le righe, con il nome del progetto all’inizio di ogni percorso. Se nulla vale la pena, dillo.`,
  projectHere: "Il progetto di questa conversazione",
  filesOfOther: (name) => `File di ${name}, non di questa conversazione.`,
  filesBack: (name) => `Torna a ${name}`,
  projectChoice: "Progetto",
  starting: "Preparazione…",
  ago: (at) => (Date.now() - at < 60_000 ? "poco fa" : ago(locale, at)),
  lasting: (minutes) =>
    minutes < 1 ? "poco fa" : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`,
  stepsDone: (done, all) => `${done} di ${all}`,
  fileCount: files,
  addProject: "Aggiungi un progetto",
  fromFolder: "Apri un progetto",
  fromFolderNote: "Una cartella che hai già sul PC.",
  fromAddress: "Scarica un progetto",
  fromAddressNote: "Da GitHub o da un altro indirizzo.",
  newProject: "Crea un progetto",
  newProjectNote: "Una nuova cartella, che l’agente riempie con te.",
  justTalk: "Solo parlare",
  justTalkNote: "Senza progetto. Potrai crearne uno dopo.",
  projectAddress: "Indirizzo del progetto",
  projectName: "Nome del progetto",
  createProject: "Crea il progetto",
  putIn: "Metti in",
  change: "Cambia",
  stepBack: "Indietro",
  download: "Scarica",
  downloading: "Download in corso…",
  stopDownload: "Interrompi",
  whereToWork: "Dove lavorare",
  inFolder: "Nella cartella",
  inFolderNote: "Le modifiche arrivano direttamente nel tuo progetto.",
  inCopy: "In una copia separata",
  noGitNote: "Questa cartella non ha ancora una cronologia Git: niente branch né copia separata.",
  branch: "Branch del progetto",
  findBranch: "Cerca o crea un branch",
  copyBranch: "Copia il nome del branch",
  newBranch: (name) => `Crea il branch ${name}`,
  branchElsewhere: "Questo branch è già aperto in un’altra cartella, per esempio in una copia separata.",
  newBranchFrom: (from) => `A partire da ${from}, con le tue modifiche in corso`,
  copyFrom: "La copia parte da",
  folderWhere: (branch, folder) => `Cartella del progetto, sul branch ${branch}\n${folder}`,
  branchMoved: (was, now) => `Questa conversazione lavorava sul branch ${was}. Ora il progetto è su ${now}.`,
  backToBranch: (was) => `Torna su ${was}`,
  switchProblem: (name, reason) => {
    if (reason === "busy") return "Un agente sta lavorando in questo progetto. Potrai cambiare branch quando avrà finito.";
    if (reason === "changes")
      return `Alcune modifiche in corso impediscono di passare a ${name}. Non è cambiato nulla. Fanne un commit, poi riprova.`;
    if (reason === "exists") return `Esiste già un branch ${name}, qui oppure online.`;
    if (reason === "bad_name")
      return `Git non accetta ${name} come nome di un branch. Prova con lettere, numeri e trattini.`;
    if (reason === "untrusted") return "Non hai ancora indicato questa cartella come attendibile.";
    return `Impossibile passare a ${name}: ${reason}`;
  },
  projectProblem: (reason) => {
    if (reason === "bad_address")
      return "Questo non è l’indirizzo di un repository. Esempio: https://github.com/autore/progetto";
    if (reason === "in_use") return "Un programma sta ancora usando questo repository. Chiudilo, poi riprova.";
    if (reason === "exists") return "In quella posizione c’è già una cartella con questo nome.";
    if (reason === "bad_name") return "Windows non accetta questo nome di cartella.";
    if (reason === "too_long") return "Il download richiedeva troppo tempo ed è stato interrotto.";
    if (/not found|could not read Username|terminal prompts disabled|Authentication|Could not read from remote/i.test(reason))
      return "Questo repository non esiste, oppure non hai accesso.";
    if (/Could not resolve host|Failed to connect|timed out/i.test(reason))
      return "Il sito non risponde. Controlla la connessione.";
    return `Impossibile aggiungere il progetto: ${reason}`;
  },
  noAgent: "Prima collega un agente.",

  search: "Cerca",
  find: "Cerca",
  findHint: "Conversazione, file, comando…",
  findGroups: {
    conversations: "Conversazioni",
    files: "File",
    commands: "Comandi",
    projects: "Nuova conversazione in",
    said: "Nei messaggi",
  },
  showPanel: (panel: string) => `Mostra: ${panel}`,
  hidePanel: (panel: string) => `Nascondi: ${panel}`,
  settingsPage: (page: string) => `Impostazioni: ${page}`,
  shrinkWindow: "Riduci a icona",
  enlargeWindow: "Ingrandisci",
  restoreWindow: "Ripristina",
  closeWindow: "Chiudi la finestra",
  nothingFound: "Nessuna corrispondenza.",
  actions: "Azioni",
  rename: "Rinomina",
  pin: "Fissa",
  unpin: "Non fissare più",
  pinned: "Fissate",
  dropToPin: "Rilascia qui per fissare",
  arrangeList: "Organizza l’elenco",
  listBy: "Raggruppa",
  listGroupings: { project: "Per progetto", date: "Per data", none: "Senza gruppi" },
  listSort: "Ordina",
  projectOptions: "Opzioni del progetto",
  elsewhere: "Riprendi una conversazione di un agente…",
  elsewhereIn: (project: string) => `Conversazioni fuori da Semper, ${project}`,
  elsewhereNote: "Quelle che hai avuto in questo progetto con i tuoi agenti, fuori da Semper. Fai clic su una per continuare qui.",
  elsewhereTaking: "Recupero della conversazione…",
  elsewhereLooking: "I tuoi agenti stanno cercando…",
  /** Agents that do not tell. */
  elsewhereSilent: (names: string[]) =>
    names.length === 1 ? `${new Intl.ListFormat(locale).format(names)} non elenca le sue conversazioni.` : `${new Intl.ListFormat(locale).format(names)} non elencano le loro conversazioni.`,
  projectColour: "Colore del progetto",
  projectColours: ["Blu", "Arancione", "Verde", "Rosa", "Giallo", "Turchese", "Rosso", "Lime", "Indaco", "Celeste"],
  listSorts: { recent: "Prima le più recenti", name: "Per nome" },
  ages: {
    today: "Oggi",
    yesterday: "Ieri",
    week: "Ultimi 7 giorni",
    month: "Ultimi 30 giorni",
    older: "Meno recenti",
  },
  group: "Raggruppa…",
  groupTitle: "Metti in un gruppo",
  newGroup: "Nome del nuovo gruppo",
  createGroup: "Crea il gruppo",
  ungroup: "Rimuovi dal gruppo",
  archive: "Archivia",
  unarchive: "Togli dall’archivio",
  archiveChildren: "Archivia le conversazioni aperte da qui…",
  archiveTitle: "Archiviare queste conversazioni?",
  archiveText: "Le ritroverai nell’archivio.",
  archiveWorking: "Sta ancora lavorando: archiviarla la ferma.",
  archiveFate: {
    none: "Nessuna copia separata: i file non cambiano.",
    over: "Tutto è già nel progetto: la copia separata viene eliminata.",
    branch: "Alcuni commit non sono nel progetto: la sua copia viene eliminata, il suo branch resta.",
    kept: "Del lavoro non è salvato in Git: la sua copia resta sul disco.",
    unknown: "Impossibile verificare lo stato della sua copia: resta se del lavoro non è salvato in Git.",
  },
  delete: "Elimina",
  apartMaking: "Copia in corso…",
  apartNote: (starts) => {
    const copied = starts.filter(({ branch }) => branch);
    const real = starts.filter(({ branch }) => !branch).map(({ name }) => name);
    const from =
      starts.length === 1
        ? `Parte dall’ultimo commit di ${copied[0]?.branch}:`
        : `Ogni cartella parte dal suo ultimo commit, ${copied.map(({ name, branch }) => `${name} (${branch})`).join(", ")}:`;
    return [
      `Lavora in una copia del progetto, su un branch Git dedicato, senza toccare ${starts.length === 1 ? "la cartella" : "le cartelle"}.`,
      from,
      "le modifiche di cui non hai fatto il commit non ci sono.",
      real.length > 0 && `Senza un commit Git non c’è copia: l’agente lavora direttamente in ${real.join(", ")}.`,
    ]
      .filter(Boolean)
      .join(" ");
  },
  notCopied: (folder) => `Non è una copia: l’agente lavora direttamente in questa cartella\n${folder}`,
  apartWhere: (branch, folder) => `Copia separata, branch ${branch}\n${folder}`,
  unsavedWork: ({ files, commits }) =>
    [
      files === 1 && "1 file modificato non è in un commit Git.",
      files > 1 && `${files} file modificati non sono in un commit Git.`,
      commits && "Alcuni commit potrebbero non essere su nessun branch.",
    ]
      .filter(Boolean)
      .join(" ") + " Questo lavoro andrà perso con la copia separata.",
  copyUnknown: "Impossibile verificare lo stato della copia separata. Il suo lavoro potrebbe andare perso.",
  merge: "Riporta nel progetto",
  merging: "In corso…",
  mergeReading: "Confronto con il progetto…",
  mergeText: (commits, count, into) =>
    `${commits} commit da aggiungere al branch ${into} del progetto. ${
      count === 0 ? "Nessun file cambierà" : count === 1 ? "1 file cambierà" : `${files(count)} cambieranno`
    }.`,
  mergeStarted: (from, into) =>
    `La copia è partita da ${from} e il progetto è su ${into}: arriveranno anche i commit di ${from}.`,
  mergeNothing: (into) => `Nessun nuovo commit da aggiungere al branch ${into} del progetto.`,
  mergeNothingAnywhere: "Nessun nuovo commit da aggiungere al progetto.",
  mergeTogether: "Viene riportato tutto insieme: se una cartella non riesce, le altre tornano come prima.",
  mergeStuck: "Viene riportato tutto insieme: prima risolvi ciò che blocca.",
  mergeUncommitted: (files) =>
    files > 1
      ? `${files} file modificati non sono in un commit: non verranno riportati.`
      : "1 file modificato non è in un commit: non verrà riportato.",
  mergeConflicts: (into) =>
    `Questi file sono cambiati da entrambe le parti, nella copia e in ${into}. Non è stato modificato nulla. L’agente può risolvere il conflitto nella sua copia.`,
  mergeBlocked:
    "Nel tuo progetto, questi file hanno modifiche che non sono in un commit. Prima fanne un commit o annullale, per non perderle.",
  mergeMoved: "Il progetto o la copia è appena cambiato. Ecco il nuovo confronto.",
  merged: (into) => `Fatto: il lavoro è nel branch ${into} del progetto.`,
  mergeOver: "Tutto è nel progetto. Archiviando, questa conversazione viene messa da parte e la sua copia eliminata. La ritroverai nell’archivio.",
  askAgent: "Prepara la richiesta all’agente",
  askCommit: "Salva il tuo lavoro in un commit.",
  askCommits: "Salva il tuo lavoro in un commit, in ogni cartella che hai modificato.",
  askConflicts: (into, folder) =>
    `${folder ? `In ${folder}, unisci` : "Unisci"} il branch ${into} al tuo, qui nella tua copia, e risolvi i conflitti mantenendo il lavoro di entrambe le parti. Poi fai il commit.`,
  deleteAll: "Elimina con questo lavoro",
  deleteTitle: "Eliminare questa conversazione?",
  deleteText: (title, both) =>
    both
      ? `“${title}” verrà cancellata per sempre, da Semper e dall’agente. I tuoi file non cambiano.`
      : `“${title}” verrà cancellata da Semper per sempre. I tuoi file non cambiano. Questo agente non sa cancellare: conserva la sua copia dello scambio.`,
  deleteLoose: (folder) => `Se l’agente ha creato dei file, restano in ${folder}.`,
  deleteAsides: (count) =>
    count > 1 ? `Verranno cancellate anche le sue ${count} domande a parte.` : "Verrà cancellata anche la sua domanda a parte.",
  askApart: "Domanda a parte",
  quoteWords: "Cita",
  newAside: "Nuova domanda",
  asideNote:
    "Fai una domanda senza disturbare la conversazione. L’agente sa che cosa vi è stato detto.",
  asideHint: "Fai la tua domanda",
  takeAside: "Aggiungi alla conversazione",
  fromAside: (question, answer) =>
    `Ecco che cosa ho saputo in una domanda a parte.\n\nDomanda: ${question}\n\nRisposta: ${answer}`,
  family: (asides, copies) =>
    [
      asides > 0 && (asides > 1 ? `${asides} domande` : "1 domanda"),
      copies > 0 && (copies > 1 ? `${copies} copie` : "1 copia"),
    ]
      .filter(Boolean)
      .join(", "),
  signal: {
    asking: "L’agente attende una tua decisione",
    running: "L’agente sta lavorando",
    unread: "Finito, non ancora letto",
  },
  news: {
    asking: "L’agente attende una tua decisione.",
    finished: "L’agente ha finito.",
    failed: "L’agente si è fermato.",
  },

  panels: {
    conversations: "Conversazioni",
    project: "Capire",
    files: "File",
    changes: "Modifiche",
    preview: "Anteprima",
    artifacts: "Artifact",
    diagram: "Diagramma",
    aside: "Domanda a parte",
    terminal: "Terminale",
    beside: "Conversazione a fianco",
  },
  conversation: "Conversazione",
  moveTo: {
    left: "A sinistra",
    right: "A destra",
    bottom: "Sotto la conversazione",
    float: "In primo piano",
    window: "In una finestra separata",
  },
  panelHint: "clic destro per scegliere la posizione",
  /** Read aloud by screen readers. */
  said: {
    open: (panel: string) => `${panel}: pannello aperto`,
    close: (panel: string) => `${panel}: pannello chiuso`,
    maximize: (panel: string) => `${panel}: pannello ingrandito`,
    restore: (panel: string) => `${panel}: dimensioni ripristinate`,
    float: (panel: string) => `${panel}: in primo piano`,
    dock: (panel: string) => `${panel}: di nuovo al suo posto`,
    popout: (panel: string) => `${panel}: in una finestra separata`,
  },
  nothingHere: "Per ora non c’è nulla da mostrare.",
  zoom: "Dimensioni dell’interfaccia",
  zoomLabel: "Tutta l’interfaccia",
  zoomNote: "Ingrandisce o riduce tutto Semper, non solo i testi. Anche con Ctrl e la rotellina del mouse.",
  widthLabel: "Larghezza della conversazione",
  widthNote: "La larghezza massima del suo testo. In una finestra piccola, le tre sono uguali.",
  widths: { narrow: "Stretta", medium: "Media", wide: "Larga" },
  zoomIn: "Ingrandisci l’interfaccia",
  zoomOut: "Riduci l’interfaccia",
  zoomUsual: "Dimensioni normali dell’interfaccia",
  zoomReset: "Reimposta",
  panelPlaces: "Pannelli",
  panelPlacesLabel: "Posizione",
  panelPlacesNote: "Trascina un pannello dal nome per metterlo dove vuoi. Resterà lì.",
  resetLayout: "Ripristina la disposizione iniziale",
  waiting: (count) => (count > 1 ? `${count} agenti ti aspettano` : "Un agente ti aspetta"),
  shortcuts: "Scorciatoie da tastiera",
  escape: "Esc",
  /** The key left of "1". */
  backquote: "\\",
  control: "Ctrl",
  shift: "Maiusc",
  keyGroups: { talks: "Conversazioni", agent: "Agente", panels: "Pannelli", display: "Schermo e impostazioni" },
  keysNote: "Fai clic su una scorciatoia, poi premi i tasti che vuoi. Backspace la rimuove, Esc annulla.",
  keysPress: "Premi i tasti…",
  keysNone: "Nessuna",
  keysUsual: "Ripristina quella originale",
  keysReset: "Ripristina tutte quelle originali",
  keysTaken: (label) => `“${label}” usava già questi tasti: ora non ha più una scorciatoia.`,
  keysKept: (keys) => `${keys} serve già a Windows o per scrivere. Scegli altri tasti.`,
  findHere: "Cerca nella conversazione",
  foundAt: (at, all) => (all === 0 ? "Nessun risultato" : `${at} di ${all}`),
  foundBefore: "Risultato precedente",
  foundAfter: "Risultato successivo",
  nextWaiting: "Prossima conversazione che ti aspetta",
  nextConversation: "Conversazione successiva",
  previousConversation: "Conversazione precedente",
  chooseMode: "Scegli la modalità",
  chooseModel: "Scegli il modello",
  chooseEffort: "Scegli l’impegno",

  plan: "Piano",
  planDone: "Completato",
  context: (used, size) => `${used.toLocaleString(locale)} di ${size.toLocaleString(locale)} token`,
  contextTitle: "Spazio nella conversazione e limiti",
  memory: "Spazio nella conversazione",
  cost: "Costo della conversazione",
  price: ({ amount, currency }) =>
    amount < 0.01
      ? `< ${(0.01).toLocaleString(locale, { style: "currency", currency })}`
      : amount.toLocaleString(locale, { style: "currency", currency }),
  limits: "Limiti dell’abbonamento",
  tight: (percent) =>
    percent === null || percent >= 100 ? "Limite raggiunto" : `${Math.round(percent)}% del limite`,
  period: { PT5H: "Su 5 ore", P7D: "Su 7 giorni" },
  resets: (date) => `Si azzera ${at(date)}`,

  settings: "Impostazioni",
  settingsPages: {
    general: "Generali",
    appearance: "Aspetto",
    keys: "Scorciatoie",
    memory: "Memoria",
    skills: "Skill",
    tools: "Strumenti",
    agents: "Agenti",
    security: "Autorizzazioni",
  },
  forAgents: "I tuoi agenti",
  interfaceLanguage: "Lingua dell’interfaccia",
  interfaceLanguageNote: "Solo per Semper. Gli agenti mantengono la loro.",
  talks: "Conversazioni",
  viewShown: "Vista del lavoro dell’agente",
  sendWith: "Invia un messaggio con",
  sendKeys: { enter: "Invio", ctrl: "Ctrl+Invio" },
  sendNotes: { enter: "Maiusc+Invio va a capo.", ctrl: "Invio va a capo." },
  computer: "Computer",
  shell: "Programma dei terminali",
  shellNote: "Per i terminali che apri tu. Gli agenti hanno i loro.",
  shellAuto: (name) => (name ? `Automatico (${name})` : "Automatico"),
  commandPrompt: "Prompt dei comandi",
  systemLanguage: "Quella di Windows",
  memoryNote:
    "Ciò che i tuoi agenti ricordano da una conversazione all’altra: loro propongono, tu decidi. Le note utili vengono inviate al fornitore del modello: non scriverci password né chiavi.",
  searchNotes: "Cerca nella memoria",
  newNote: "Nuova nota",
  noNotes: "Ancora nulla. Scrivi una nota, oppure di’ “ricorda che…” a un agente.",
  noNoteFound: "Nessuna nota contiene queste parole.",
  noteTitle: "L’essenziale in una riga",
  noteText: "I dettagli e il perché",
  noteScope: "Per",
  everyProject: "Tutti i progetti",
  deleteNote: "Elimina",
  deleteNoteConfirm: "Elimina definitivamente",
  whoRemembers: "Agenti che usano la memoria",
  childTitle: "L’agente vuole aprire un’altra conversazione",
  childName: "Titolo",
  childBrief: "Il suo compito",
  childNote: (apart) =>
    `Va avanti per conto suo e il risultato torna qui. ${apart ? "La copia parte dall’ultimo commit: ciò che non c’è ancora mancherà." : "I due agenti lavoreranno negli stessi file."}`,
  byAgent: "Scritto dall’agente di un’altra conversazione",
  byAgentOf: (title) => `Scritto dall’agente di «${title}»`,
  childOpen: "Apri",
  childHere: "Fallo qui",
  childOpened: "Conversazione aperta da qui",
  childReport: "La sua risposta",
  childCut: "Interrotta prima della fine",
  childSilent: "L’agente non ha detto nulla.",
  childGone: "Conversazione eliminata",
  childFrom: (title) => `Aperta da «${title}»`,
  childrenOf: (title) => `Aperte da «${title}»`,
  letterTitle: "L’agente vuole scrivere a un’altra conversazione",
  letterTo: "A",
  letterChoose: "Scegli una conversazione",
  letterText: "Messaggio",
  letterNamed: (name) => `L’agente ha chiesto «${name}».`,
  letterNote: (agent) =>
    `${agent} riceverà questo messaggio e la sua risposta tornerà qui. Poi potranno scriversi senza chiedertelo di nuovo, al massimo 3 messaggi prima che tu scriva qui.`,
  letterSent: "Messaggio inviato",
  keepTitle: "L’agente vuole ricordare questo",
  keepNote: "Puoi correggere prima di conservare. Poi tutti i tuoi agenti potranno usarlo.",
  keep: "Conserva",
  replaces: "Sostituisce:",
  noteProblem: (reason) => {
    switch (reason) {
      case "note_exists":
        return "Un’altra nota ha già questo titolo. Cambia il titolo o modifica l’altra nota.";
      case "note_empty":
        return "Servono un titolo e un testo.";
      case "note_long":
        return "È troppo lungo per una nota. Tieni un solo fatto, oppure crea più note.";
      default:
        return reason;
    }
  },
  skillsNote:
    "Una skill è un insieme di istruzioni per un tipo di attività. Aggiunta qui, serve a tutti i tuoi agenti dal prossimo avvio.",
  addSkill: "Aggiungi da una cartella",
  noSkills:
    "Ancora nulla. Trova una skill su Internet, o scegli una cartella che contiene un file SKILL.md.",
  skillsFound: "Trovate",
  rowsOn: "In uso",
  rowsOff: "Non in uso",
  searchSkill: "Cerca una skill",
  readSkill: "Leggi",
  readAgain: "Già aggiunta, rileggi",
  acceptSkill: "Aggiungi",
  replaceSkill: "Sostituisci la mia",
  deleteSkill: "Elimina",
  deleteSkillConfirm: "Elimina definitivamente",
  backToList: "Indietro",
  skillFiles: (count) =>
    count === 1 ? "1 altro file" : `Altri ${files(count)}`,
  skillAsks: "Oltre al suo testo, questa skill imposta quanto segue. L’agente può obbedire senza chiedere:",
  findSkill: "Trova una skill",
  findSkillNote: "Scegli una skill su skills.sh, poi incolla qui il suo link. Vanno bene anche i link di GitHub. Leggila prima di aggiungerla: lì chiunque può pubblicare.",
  openSkillSite: "Apri skills.sh",
  skillLink: "Link della skill",
  skillProblem: (reason) => {
    if (reason.startsWith("no_skill"))
      return "Qui non ci sono skill. Serve un file SKILL.md che inizi con nome e descrizione.";
    if (reason.startsWith("skill_big"))
      return "Questa skill è troppo grande: al massimo 2.000 file e 100 MB.";
    if (reason.startsWith("skill_busy"))
      return "Un programma sta usando questa skill. Chiudi l’agente che la usa, poi riprova.";
    return reason;
  },
  inAgents: "Già nei tuoi agenti",
  inAgentsNote:
    "Li hai installati in un solo agente. Aggiungili qui per darli a tutti: l’agente conserva i suoi.",
  addAll: "Aggiungi tutto",
  connectorsNote:
    "Un server MCP dà strumenti ai tuoi agenti: cercare nelle tue note, leggere un database… Aggiunto qui, serve a tutti dal prossimo avvio. Un server locale ha i tuoi stessi diritti: aggiungi solo quelli che conosci.",
  addConnector: "Aggiungi un server",
  offersTitle: "Catalogo",
  offersNote:
    "Vengono dal catalogo pubblico di GitHub, prima quelli con più stelle. Semper non li ha verificati: guarda chi l’ha fatto prima di aggiungerlo.",
  offersSearch: "Nome di un servizio o una parola in inglese: calendar, database…",
  offersNone:
    "Nessun risultato. Il catalogo è in inglese: prova una parola come «calendar» o il nome del servizio.",
  offersPlace: "Dove funziona",
  offersPlaces: { all: "Tutti", online: "Online", local: "Su questo PC" },
  offersOwn: "Del servizio stesso",
  offersOwnHint: "Chi lo pubblica ha lo stesso nome del servizio. È un indizio, non una garanzia.",
  offerPage: "Vedi la sua pagina su GitHub",
  offerAdded: "Già aggiunto",
  offersMore: "Mostra altri",
  stars: (count: number) => `${count.toLocaleString(locale)} ${count === 1 ? "stella" : "stelle"}`,
  noConnectors: "Ancora nessun server.",
  connectorReach: "Comando o indirizzo",
  connectorReachExample: "npx -y nome-del-server",
  connectorReachNote:
    "Puoi anche incollare la configurazione JSON indicata nella pagina del server: il resto si compila da solo.",
  connectorName: "Nome",
  account: "Account",
  signIn: "Accedi",
  signOut: "Esci",
  agentLogin: {
    looking: "Controllo dell’account…",
    signed_in: "Accesso eseguito",
    signed_out: "Accesso non eseguito",
    not_needed: "Nessun account necessario",
    unknown: "L’agente non dice se hai eseguito l’accesso",
  },
  signOutEverywhere: "Esci ovunque",
  signOutNote: "L’agente dimentica questo account, anche fuori da Semper.",
  signedIn: "accesso eseguito",
  signInNote: "Se il servizio prevede un account, accedi dal browser: nessuna chiave da copiare.",
  stopSignIn: "Rinuncia",
  signingIn: "Completa nel browser, poi torna qui.",
  signedInNote:
    "Accesso eseguito. Le credenziali restano in Gestione credenziali di Windows: gli agenti passano da Semper e non le vedono mai.",
  signInDone: "Fatto. Puoi chiudere questa pagina e tornare a Semper.",
  signInFailed: "Accesso non riuscito. Torna a Semper per sapere perché.",
  connectorVariables: "Variabili",
  connectorHeaders: "Intestazioni",
  secretName: "Nome",
  secretValue: "Valore",
  secretKept: "Conservato, invariato",
  addSecret: "Aggiungi una chiave",
  secretsNote:
    "I valori restano in Gestione credenziali di Windows e vanno solo al server, tramite l’agente. Non mettere chiavi nel comando.",
  tryConnector: "Prova",
  trying: "Connessione… La prima volta può essere scaricato un programma.",
  savedOff: (problem) => `Conservato, ma disattivato, perché la prova non è riuscita. ${problem}`,
  toolsFound: (count) =>
    count === 0
      ? "Il server risponde, ma non offre strumenti."
      : count === 1
        ? "Il server risponde: 1 strumento"
        : `Il server risponde: ${count} strumenti`,
  oneAtATime: (names) =>
    `Questa configurazione contiene ${names.length} server (${names.join(", ")}). Ecco il primo: aggiungi gli altri uno alla volta.`,
  connectorProblem: (reason) => {
    const [code = "", ...rest] = reason.split("\n");
    const more = rest.join("\n").trim();
    const known: Record<string, string> = {
      bad_name: "Serve un nome breve, con lettere minuscole, cifre e trattini.",
      name_taken: "Questo nome è già in uso. Scegline un altro.",
      program_missing: "Programma non trovato. Indica il nome di un programma installato o il suo percorso completo.",
      bad_command: "Impossibile eseguire questo comando.",
      bad_address: "Serve un indirizzo https://, oppure http:// se è su questo PC.",
      bad_secret: "Una chiave ha il nome vuoto, oppure un nome o un valore con un carattere non consentito.",
      secret_missing: "Una chiave non è più in Gestione credenziali di Windows. Scrivila di nuovo.",
      secret_long: "Un valore è troppo lungo per Gestione credenziali di Windows.",
      server_ended: "Il programma si è chiuso senza rispondere.",
      server_unreachable: "Impossibile raggiungere questo indirizzo.",
      catalog_away: "Il catalogo di GitHub non risponde. Puoi sempre aggiungere un server a mano.",
      server_silent: "Il server non risponde come un server MCP.",
      server_refuses: "Il server nega l’accesso. Accedi al tuo account o indica una chiave.",
      account_missing: "L’accesso a questo servizio non è più valido. Accedi di nuovo.",
      sign_in_none: "Questo servizio non prevede l’accesso con un account. Forse serve una chiave.",
      sign_in_closed: "Questo servizio accetta solo le app che già conosce. Crea una chiave sul suo sito e aggiungila qui.",
      sign_in_refused: "Hai negato l’accesso nel browser.",
      sign_in_late: "L’accesso ha richiesto troppo tempo. Riprova.",
      sign_in_failed: "Accesso non riuscito.",
    };
    const found = Object.keys(known).find((key) => code.startsWith(key));
    const text = found ? known[found]! : code.replace(/^server_status /, "Risposta del server: ");
    return more ? `${text}\n${more}` : text;
  },
  agentsNote:
    "Un agente è un programma del tuo PC, con un proprio account. Semper lo avvia e ti mostra che cosa fa. Fai clic su un agente per configurarlo.",
  commonFile: "Comune a tutti gli agenti",
  commonFileNote:
    "Le tue regole per tutti i progetti. All’inizio è vuoto. Quelle di un progetto hanno la precedenza.",
  addAgent: "Aggiungi un agente",
  addAgentNote:
    "Scegli un agente dell’elenco ufficiale. Se non è ancora su questo PC, Semper ti aiuta a installarlo. Poi accedi una volta.",
  searchAgent: "Cerca un agente",
  otherAgent: "Altro agente",
  agentFound: "Installato",
  agentHalf: "Installato, tranne ciò che lo collega a Semper",
  agentReady: "Pronto",
  withVersion: (name: string, version: string) => `${name} ${version}`,
  update: "Aggiorna",
  updateReady: "Nuova versione",
  updateWaits: "Aspetta che l’agente finisca…",
  updating: "Aggiornamento…",
  updateSkip: "Non questa versione",
  agentOff: "Disattivato",
  agentMissing: "Programma non trovato",
  agentToInstall: "Da installare dal suo sito. Semper lo vede appena Windows conosce il suo comando.",
  tryAgain: "Riprova",
  agentName: "Nome",
  agentProgram: "Programma",
  agentProgramNote: "Vuoto per quello abituale. Altrimenti il nome di un programma installato o il suo percorso completo.",
  agentCommand: "Comando",
  agentCommandNote: "Il programma e le sue opzioni. Deve parlare ACP, il linguaggio comune degli agenti.",
  myAccount: "Il mio account",
  myProviders: "I miei fornitori",
  provider: "Fornitore",
  sellerOf: (name: string) => `tramite ${name}`,
  otherMakers: "Altri",
  providers: "Fornitori",
  recentModels: "Recenti",
  searchModel: "Cerca un modello",
  noProvider: "Nessuno per ora. Aggiungine uno per avere dei modelli.",
  addProvider: "Aggiungi un fornitore",
  addProviderThere: (agent: string) => `${agent} lo chiede nella propria finestra.`,
  searchProvider: "Cerca un fornitore",
  otherProvider: "Altro servizio",
  otherProviderNote: "Qualsiasi servizio che parli come OpenAI, su Internet o su questo PC.",
  modelsCount: (count: number) => (count === 1 ? "1 modello" : `${count} modelli`),
  keyInVariable: (name: string) => `chiave della variabile ${name}`,
  onThisComputer: "su questo PC",
  providerFields: { key: "Chiave", address: "Indirizzo", name: "Nome", models: "Modelli" } as Record<string, string>,
  optional: "(facoltativo)",
  providerModelsNote: "Separati da virgole. Solo se il servizio non ne dà l’elenco.",
  providerKeyNote: (agent: string) => `Semper consegna la chiave a ${agent}, che la prova e la conserva. Semper non la conserva.`,
  keyTried: "Prova in corso…",
  keyNotChecked: (reason: string) => `La chiave è conservata, ma non è stato possibile provarla. ${reason}`,
  providerSaid: {
    refused: "La chiave è rifiutata.",
    needs_key: "Questo servizio chiede una chiave.",
    no_models: "Questo servizio non dà l’elenco dei suoi modelli. Scrivi i loro nomi.",
    unprotected: "Questo indirizzo non è cifrato: la chiave potrebbe essere letta lungo il percorso.",
  } as Record<string, string>,
  keepAnyway: "Continua comunque",
  removeProvider: "Dimentica questo fornitore",
  moreSettings: "Altre impostazioni",
  modeNote: "Che cosa fa l’agente senza chiedertelo",
  ownSettingsNote:
    "Ciò che imposti in questo agente fuori da Semper vale anche qui, autorizzazioni comprese, e viceversa. Vale per le nuove conversazioni.",
  ownFiles: { settings: "Impostazioni", rules: "Istruzioni personali" },
  notJson: (reason: string) => `Questo file non è stato salvato: non è un JSON valido e l’agente non potrebbe leggerlo. (${reason})`,
  agentStart: "All’inizio di una conversazione",
  agentStartUnknown: "Le scelte compaiono qui dopo una prima conversazione con questo agente.",
  startSame: "Come l’ultima volta",
  startUsual: "Quella dell’agente",
  settingName: { mode: "Modalità", model: "Modello", thought_level: "Impegno" },
  agentLaunch: "Avvio",
  addVariable: "Aggiungi una variabile",
  agentVariablesNote:
    "Date a questo agente a ogni avvio, se il suo produttore lo chiede: una chiave, un altro account. Windows conserva i valori.",
  otherAccount: "Aggiungi un altro account",
  otherAccountNote: "Lo stesso agente una seconda volta, con impostazioni proprie",
  agentInstall: "Questo programma non è installato su questo PC, oppure Semper non lo trova.",
  agentSite: "Apri il suo sito",
  agentProblem: (reason) => {
    const known: Record<string, string> = {
      sign_in_none: "L’agente non offre più questo modo di accedere.",
      sign_in_late: "L’accesso ha richiesto troppo tempo. Riprova.",
      elsewhere_empty: "L’agente non ha fornito nulla di questa conversazione.",
      elsewhere_known: "Questa conversazione è già in Semper.",
      untrusted: "Non hai ancora indicato questa cartella come attendibile.",
      agent_off: "Questo agente è disattivato. Puoi riattivarlo in Impostazioni → Agenti, o affidare la conversazione a un altro.",
      agent_absent: "programma non trovato. Impostazioni → Agenti mostra come installarlo.",
      update_failed: "l’aggiornamento non è riuscito. Chiudi le altre finestre in cui questo agente è aperto, poi riprova.",
      link_failed: "impossibile scaricare ciò che collega Semper a questo agente. Servono Node.js e Internet, una volta sola. Poi riprova.",
      no_agent: "Questo agente non c’è più. Affida la conversazione a un altro, o aggiungilo di nuovo in Impostazioni → Agenti.",
      bad_name: "Serve un nome di 40 caratteri al massimo, con almeno una lettera non accentata o una cifra.",
      program_missing: "Programma non trovato. Indica il nome di un programma installato o il suo percorso completo.",
      bad_command: "Impossibile avviare questo comando.",
      bad_variable: "Una variabile ha un nome o un valore con un carattere non consentito.",
      variable_taken: "Semper imposta già questa variabile.",
      secret_missing: "Un valore non è più in Gestione credenziali di Windows. Scrivilo di nuovo.",
      secret_long: "Un valore è troppo lungo per Gestione credenziali di Windows.",
    };
    const code = Object.keys(known).find((key) => reason === key || reason.endsWith(`: ${key}`));
    return code ? reason.slice(0, -code.length) + known[code] : reason;
  },
  openFolder: "Apri la cartella",
  theme: "Tema",
  themeMode: "Chiaro o scuro",
  themes: { system: "Come Windows", light: "Chiaro", dark: "Scuro" },
  themeNotes: {
    system: "Semper cambia con Windows: scegli un tema per ogni caso.",
    light: "Sempre chiaro.",
    dark: "Sempre scuro.",
  },
  whenWindows: { light: "Quando Windows è chiaro", dark: "Quando Windows è scuro" },
  fonts: "Tipi di carattere",
  font: "tipo di carattere",
  fontSize: "dimensione",
  zones: {
    interface: "Interfaccia",
    mine: "I tuoi messaggi",
    replies: "Risposte degli agenti",
    code: "Codice",
    terminal: "Terminale",
  },
  zoneNotes: {
    interface: "Menu, elenchi e pulsanti",
    mine: "Ciò che scrivi",
    replies: "Ciò che gli agenti ti rispondono",
    code: "File, modifiche, comandi",
    terminal: "I terminali che apri tu",
  },
  usualFont: "Quello originale",
  asZone: (zone) => `Come “${zone}”`,
  sameSize: (size) => `Uguale (${size} px)`,
  monoFonts: "A larghezza fissa",
  otherFonts: "Gli altri",
  sample: {
    title: "Esempio: una conversazione con questi caratteri",
    mine: "Aggiungi il totale del carrello.",
    replies: "Fatto: il totale segue ogni cambio di quantità.",
  },
  motion: "Movimento",
  still: "Riduci le animazioni",
  stillNote: "Nulla scorre né ruota. Se disattivato, Semper segue l’impostazione di Windows.",
  resetLook: "Ripristina l’aspetto originale",
  notifications: "Notifiche",
  notifyDone: "Avvisami quando un agente ha finito",
  notifyAsking: "Avvisami quando un agente attende una mia decisione",
  notifySound: "Con un suono",
  awake: "Impedisci la sospensione durante il lavoro",
  awakeNote: "Finché un agente lavora, il computer resta acceso. Lo schermo può comunque spegnersi.",
  trustedFolders: "Cartelle attendibili",
  searchAllowed: "Cerca una cartella o un sito",
  trustedFoldersNote:
    "Se ne rimuovi una, Semper chiederà di nuovo il tuo consenso prima che un agente ci lavori.",
  readableSites: "Siti che l’agente può sempre leggere",
  readableSitesNote: "Se ne rimuovi uno, l’agente dovrà chiedertelo di nuovo.",
  none: "Nessun elemento.",
  remove: "Rimuovi",

  trustTitle: "Consideri attendibile questa cartella?",
  trustText:
    "L’agente ne leggerà il contenuto e applicherà le impostazioni che contiene, compresi eventuali comandi automatici. Se non sai da dove viene, non continuare.",
  trust: "Considera attendibile",
  cancel: "Annulla",

  placeholder: "Descrivi che cosa vuoi fare",
  takeNext: "Usa questo suggerimento (→)",
  placeholderRunning: "Scrivi per precisare la richiesta mentre lavora",
  send: "Invia",
  dictate: "Detta",
  dictateNow: "Ti ascolto…",
  dictateEnd: "Scrivi ciò che ho detto (Esc per rinunciare)",
  dictateWriting: "Scrivo ciò che hai detto…",
  dictation: "Dettatura",
  dictationNote: (bytes) =>
    `Il modello che capisce la tua voce occupa ${Math.round(bytes / 1e6)} MB su questo PC. Se lo rimuovi, ti verrà riproposto la prossima volta.`,
  dictationFirst: (bytes) =>
    `Per dettare, Semper deve prima scaricare il modello che capisce la tua voce: ${Math.round(bytes / 1e6)} MB, una volta sola. Poi tutto avviene su questo PC: la tua voce non viene né inviata né conservata.`,
  dictationGet: "Scarica",
  dictationFailed: (why) => `Download non riuscito: ${why}`,
  nothingHeard: "Non ho sentito nulla. Controlla che in Windows sia selezionato il microfono giusto.",
  noMicrophone: "Nessun microfono su questo PC.",
  microphoneRefused:
    "Windows non permette a Semper di ascoltare. Nelle impostazioni di Windows: Privacy e sicurezza, poi Microfono.",
  sendLater: "Invia quando avrà finito",
  later: "Messaggi da inviare più tardi",
  laterAt: (date) => `Riprende automaticamente ${at(date)}`,
  laterNow: "Invia ora",
  laterChange: "Riprendi questo messaggio per modificarlo",
  laterRemove: "Non inviarlo più",
  laterFiles: "File allegati",
  resumeOffer: (date) => `Riprendi automaticamente ${at(date)}`,
  resumeText: "Il limite del mio account non è più attivo. Riprendi da dove ti eri interrotto.",
  add: "Aggiungi",
  foldersWith: (name: string) => `Altre cartelle di “${name}”`,
  folderCount: (count) => `${count} cartelle in questo progetto`,
  addFolder: "Aggiungi una cartella",
  addFolderTo: (name: string) => `Aggiungi una cartella a ${name}`,
  removeFolder: (name) =>
    `Rimuovi “${name}” dal progetto. I suoi file restano dove sono.`,
  folderOverlap: "Questa cartella contiene già una cartella del progetto, o si trova dentro una di esse.",
  addImage: "Aggiungi un file",
  removeImage: "Rimuovi questo file",
  badImage: "Impossibile leggere questo file.",
  pastedText: (lines) => `Testo incollato, ${lines} ${lines === 1 ? "riga" : "righe"}`,
  removePasted: "Rimuovi dal messaggio",
  insertPasted: "Inserisci nel testo",
  toEnd: "Vai alla fine",
  newBelow: "Continua più in basso",
  background: "In background",
  backgroundDone: "Finito",
  backgroundMore: (count) => (count === 1 ? "e un altro" : `e altri ${count}`),
  model: "Modello",
  usualModel: "Il suo modello abituale",
  workKind: { agent: "Sottoagente", command: "Comando" },
  workState: { ended: "finito", failed: "non riuscito", stopped: "interrotto" },
  look: "Vedi",
  noOutput: "Per ora nulla.",
  duration: (time) => {
    const seconds = Math.max(0, Math.round(time / 1000));
    if (seconds < 60) return `${seconds} s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min ${seconds % 60} s`;
    return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  },
  agent: "Agente",
  stop: "Interrompi",
  stopping: "Interruzione…",
  working: "L’agente sta lavorando",
  seeWork: "Vedi cosa fa",
  /** Said by the agent, when it does not say it itself. */
  doing: {
    think: "Sto pensando",
    sums: "Riassumo la conversazione per fare spazio",
    answer: "Scrivo la mia risposta",
    wait: "Ho bisogno di te",
    read: (file?: string) => (file ? `Leggo ${file}` : "Sto leggendo"),
    write: (file?: string) => (file ? `Scrivo in ${file}` : "Sto scrivendo"),
    remove: (file?: string) => (file ? `Elimino ${file}` : "Elimino un file"),
    move: (file?: string) => (file ? `Sposto ${file}` : "Sposto un file"),
    search: (words?: string) => (words ? `Cerco «${words}»` : "Cerco nei file"),
    fetch: (words?: string) => (words ? `Consulto ${words}` : "Consulto il web"),
    run: "Eseguo un comando",
    use: (name: string) => `Uso ${name}`,
  },
  closeAgent: "Chiudi l’agente",
  emptyConversation: "Scrivi il primo messaggio per avviare l’agente in questa cartella.",

  thought: "Ragionamento",
  nextView: "Cambia vista",
  views: { normal: "Riassunto", thinking: "Ragionamento", detailed: "Dettagli" },
  viewNotes: {
    normal: "Il lavoro dell’agente sta in una riga tra due messaggi.",
    thinking: "Come il riassunto, con il ragionamento dell’agente.",
    detailed: "Ogni azione con il suo risultato, e il ragionamento.",
  },
  beside: "Apri a fianco",
  besideHint: "Alt + clic nell’elenco, o trascinala a fianco",
  leave: "Chiudi questo lato",
  duplicate: "Duplica",
  duplicating: "Duplicazione in corso…",
  copyOf: (title) => `${title} (copia)`,
  goBack: "Torna qui",
  goBackTitle: "Tornare a prima di questo messaggio?",
  goBackText:
    "Questo messaggio e tutto ciò che segue usciranno dalla conversazione, e l’agente li dimenticherà. Il messaggio torna nel campo di testo.",
  goBackNoFiles: "Lo stato dei file in quel momento non è noto: non cambieranno.",
  goBackFiles: (count) => `Riporta anche ${files(count)} come prima`,
  goBackFilesNote:
    "Comprende tutto ciò che è cambiato nel progetto dopo questo messaggio, anche se non è stato l’agente.",
  goBackConfirm: "Torna indietro",
  duplicateHere: "Conserva e duplica",
  duplicateHereNote:
    "“Conserva e duplica” lascia questa conversazione com’è e ne apre un’altra che si ferma prima di questo messaggio.",
  oneMoment: "Un momento…",
  branchProblem: (reason) => {
    switch (reason) {
      case "busy":
        return "Possibile quando l’agente avrà finito.";
      case "no_point":
        return "L’agente non ritrova con certezza questo messaggio nella sua memoria. Non è cambiato nulla. Prova con un altro messaggio.";
      case "untrusted":
        return "Hai tolto questa cartella da quelle attendibili. Invia un messaggio per confermarla di nuovo.";
      case "no_rewind":
        return "Questo agente non sa ancora tornare a un messaggio preciso. Puoi duplicare tutta la conversazione dal suo menu, nell’elenco.";
      case "no_branch":
        return "Questo agente non sa tornare indietro né duplicare.";
      case "apart":
        return "Una conversazione che lavora in una propria copia del progetto non si può ancora duplicare.";
      case "changed":
        return "Nel frattempo un file è cambiato. Non è stato modificato nulla. Riprova.";
      default:
        return reason;
    }
  },
  activity: ([first = "", ...rest]) =>
    rest.length === 0
      ? first
      : `${first} e ${rest.length === 1 ? "un’altra azione" : `altre ${rest.length} azioni`}`,
  missed: (count) => `${count} non ${count === 1 ? "completata" : "completate"}`,
  toolStatus: {
    pending: "in attesa",
    in_progress: "in corso",
    completed: "fatto",
    failed: "non completato",
    interrupted: "interrotto",
  },

  permissionFrom: (agent) => `Il sottoagente “${agent}” attende una tua decisione`,
  permissionMore: (count) =>
    count === 1 ? "Segue un’altra richiesta" : `Seguono altre ${count} richieste`,
  asks: {
    run: "Eseguire questo comando?",
    change: (file: string) => `Modificare ${file}?`,
    changeMany: (count: number) => `Modificare ${files(count)}?`,
    create: (file: string) => `Creare ${file}?`,
    remove: (file?: string) => (file ? `Eliminare ${file}?` : "Eliminare un file?"),
    move: (file?: string) => (file ? `Spostare ${file}?` : "Spostare un file?"),
    read: (file?: string) => (file ? `Leggere ${file}?` : "Leggere questi file?"),
    web: "Consultare il web?",
    use: (name: string) => `Usare ${name}?`,
    other: "Consentire questa azione?",
  },
  showAll: (lines: number) => `Mostra tutto (${lines} righe)`,
  approvePlan: "Approvare questo piano?",
  siteTitle: (site, access) =>
    access === "read" ? `Permettere all’agente di vedere ${site}?` : `Permettere all’agente di agire su ${site}?`,
  siteNote: {
    read: "Vedrà le pagine di questo sito come le vedi tu, compresi i tuoi account se hai eseguito l’accesso nell’anteprima.",
    act: "Potrà fare clic e scrivere al posto tuo su questo sito. Password e carte restano a te.",
  },
  siteOnce: "In questa conversazione, 24 h",
  siteAlways: "Permetti sempre di vedere questo sito",
  allow: "Consenti",
  reject: "Rifiuta",

  replies: "Risposte proposte",
  advised: "Consigliata",
  repliesKeys: "Prendi la prima, se non c’è nulla di scritto",
  questionStep: (step, all) => `${step} di ${all}`,
  questionNext: "Avanti",
  questionBack: "Domanda precedente",
  questionTitle: "L’agente ti fa una domanda",
  openPage: "Apri la pagina",
  on: "Attivo",
  off: "Non attivo",
  /** How many choices the agent wants. */
  howMany: (least: number, most: number | null) =>
    most === null ? `Almeno ${least}` : least === 0 ? `Al massimo ${most}` : `Da ${least} a ${most}`,
  compacted: "La conversazione è stata riassunta per fare spazio.",
  reply: "Rispondi",
  skip: "Salta",

  project: "Progetto",
  projectReading: "Lettura del progetto…",
  understand: "Capire questo progetto",
  understandNamed: (name) => `Capire ${name}`,
  understandAgain: "Rifai questa pagina",
  projectWhy: "Qui trovi, in una pagina:",
  projectGets: [
    "a che cosa serve, in poche frasi",
    "un diagramma delle sue parti e dei loro collegamenti, da esplorare fino al codice",
    "un esempio, passo per passo, di ciò che succede quando si usa",
    "i suoi comandi, per installarlo, avviarlo e testarlo",
  ],
  projectEmpty: "Questo progetto è ancora vuoto. Ci sarà qualcosa da capire fin dai primi file.",
  projectExplaining: "Questa pagina si riempirà da sola.",
  projectStopped: "L’analisi si è fermata prima della fine.",
  runIt: "Apri nel terminale",
  runNote: "Scrive questo comando nel terminale di Semper. Invio lo esegue.",
  projectOutdated: "Le cartelle del progetto sono cambiate dopo questa analisi.",
  projectFollow: "Vedi la conversazione",
  projectNoStart: "Il progetto non indica nessun comando.",
  projectExplainNote: (agent) => `Con ${agent}. Conta nel tuo utilizzo.`,
  projectRequest:
    "Analizza questo progetto per compilare la sua pagina “Capire”: a che cosa serve, un diagramma della sua architettura, un esempio passo per passo di ciò che succede quando si usa, un diagramma dei suoi dati se li conserva in tabelle, e i suoi comandi. Inizia con project_parts, leggi il codice senza eseguire né modificare nulla, poi usa project_explain. Se non hai questi strumenti, dimmi di aprire una nuova conversazione.",
  enterBlock: "Entra in questo blocco",
  enterBlockNote: "Oppure fai doppio clic. Esc per uscire.",
  explainBlock: "Mostra che cosa contiene",
  explainBlockAgain: "Rifai questo diagramma",
  blockExplaining: "Il diagramma comparirà da solo.",
  blockRequest: (title: string, block: string) =>
    `Mostra l’interno del blocco “${title}” della pagina “Capire”. Inizia con project_parts con block: "${block}", leggi i suoi file senza eseguire né modificare nulla, poi usa project_detail con lo stesso block. Se non hai questi strumenti, dimmi di aprire una nuova conversazione.`,
  projectBy: (agent, at) =>
    `Analizzato da ${agent} ${onDay(new Date(at))}`,
  stale: "da rivedere",
  staleNote: "Queste righe sono cambiate dopo la spiegazione",
  projectFiles: (count, more) => `${more ? "Più di " : ""}${files(count)}`,
  languagesOther: "Altri",
  pulse: (count, last) => (count === 0 ? `Ultimo commit: ${last}` : `${commits(count)} in 30 giorni, ultimo: ${last}`),
  languageShare: (name, share) => `${name} ${share < 1 ? "< 1" : Math.round(share)}%`,
  licence: "Licenza",
  licenceNone: "Senza licenza",
  licenceNoneNote: "Nessuna licenza trovata. Se questo codice non è tuo, chiedi prima di riutilizzarlo.",
  licenceRead: "Leggi la licenza prima di riutilizzare questo codice.",
  licenceWhat: {
    MIT: "In breve: riutilizzabile, anche modificato o venduto, mantenendo la nota originale.",
    ISC: "In breve: riutilizzabile, anche modificato o venduto, mantenendo la nota originale.",
    BSD: "In breve: riutilizzabile, anche modificato o venduto, mantenendo la nota originale.",
    Apache:
      "In breve: riutilizzabile, anche modificato o venduto, mantenendo le note e segnalando le tue modifiche.",
    MPL: "In breve: riutilizzabile, ma i file originali che modifichi restano aperti se lo distribuisci.",
    AGPL: "In breve: se distribuisci la tua versione o la offri online, il codice deve essere aperto con la stessa licenza.",
    LGPL: "In breve: utilizzabile come libreria; se la modifichi e la distribuisci, le tue modifiche restano aperte.",
    GPL: "In breve: se distribuisci la tua versione, il codice deve essere aperto con la stessa licenza.",
    Unlicense: "In breve: nessuna condizione.",
  },
  projectMade: "Come è fatto",
  projectExport: "Salva questa pagina in un file, per chi non ha Semper",
  projectWorks: "Come funziona",
  projectKeeps: "Che cosa conserva",
  projectStart: "Comandi del progetto",
  startIn: (folder) => `In ${folder}:`,
  widen: "Ingrandisci",
  narrow: "Riduci",
  filesChanged: (count) => `${files(count)} ${count === 1 ? "modificato" : "modificati"}`,
  blockUses: "Usa:",
  blockUsedBy: "Usato da:",
  blockFiles: "File:",
  linkTold: "secondo l’agente",
  artifacts: "Artifact",
  allArtifacts: "Tutti gli artifact del progetto",
  noArtifacts: "Ancora nulla. Chiedi all’agente una pagina, un documento o un’immagine.",
  artifactKinds: { page: "Pagina", text: "Documento", image: "Immagine" },
  versions: "Versioni",
  version: (number) => `Versione ${number}`,
  backToVersion: "Torna a questa versione",
  exportAs: "Esporta",
  exportPdf: "PDF",
  exportPicture: "Immagine (PNG)",
  exportFile: (format: string) => `File ${format}`,
  exporting: "Esportazione in corso…",
  exported: (name: string) => `Salvato: ${name}`,
  pointAt: "Mostra un elemento all’agente",
  pointing: "Fai clic su ciò che vuoi cambiare. Esc per annullare.",
  pointedAt: (where: string) => `l’elemento \`${where}\`:`,
  pageFailed: "La pagina ha un errore:",
  fixWithAgent: "Correggi con l’agente",
  fixPage: "la pagina ha un errore, correggilo.",
  draftKept: "Hai modifiche fatte a mano.",
  fullScreen: "Schermo intero",
  openElsewhere: "Apri fuori da Semper",
  copyContent: "Copia il contenuto",
  olderVersion: "Versione precedente",
  newerVersion: "Versione successiva",
  whatChanged: "Cosa è cambiato",
  pageWidth: "Larghezza della pagina",
  pageWidths: { fit: "Adattata", phone: "Telefono", tablet: "Tablet", computer: "Computer" },
  keepVisual: "Conserva",
  keepVisualHint: "Mettilo tra gli artifact del progetto e aprilo a fianco della conversazione",
  noVisual: "Impossibile mostrare questo contenuto visivo.",
  artifactTalkAbout: (title, id) => `A proposito dell’artifact “${title}” (${id}): `,
  when: (at) =>
    new Date(at).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
  diagram: "Diagramma",
  diagramOpen: "Apri",
  diagramLarger: "Ingrandisci (Ctrl + rotellina)",
  diagramSmaller: "Riduci (Ctrl + rotellina)",
  diagramWhole: "Vedi tutto",
  diagramWholeNote: "Vedi tutto il diagramma. Trascina per spostarti.",
  diagramHint: "Fai clic su un blocco per vedere che cosa fa e il suo codice.",
  diagramDeepHint:
    "Fai clic su un blocco per vedere che cosa fa e il suo codice. Fai doppio clic su un blocco impilato per entrarci.",
  diagramLost: "Queste righe sono cambiate dopo il diagramma. Apri il file o chiedi un nuovo diagramma.",
  diagramNoCode: "Questo blocco è fuori dal codice di questo progetto.",
  diagramPlanned: "Non ancora scritto nel codice",
  diagramNoneYet: "Questa parte non è ancora nel codice, o è fuori dal codice di questo progetto.",
  diagramLinks: { main: "Percorso principale", side: "Altri collegamenti", wait: "In attesa di qualcuno" },
  diagramTalk: "Parlane",
  diagramChanged: (count) => (count === 1 ? "1 blocco cambiato" : `${count} blocchi cambiati`),
  diagramStale: (count, steps) =>
    count === 1
      ? `1 ${steps ? "passaggio" : "blocco"} da rivedere: il suo codice è cambiato`
      : `${count} ${steps ? "passaggi" : "blocchi"} da rivedere: il loro codice è cambiato`,
  tablesHint: "Fai clic su una tabella per vedere a che cosa serve e il suo codice. Un collegamento va da ∞ a 1: più righe da un lato, una sola dall’altro.",
  statesHint: "Fai clic su uno stato per vedere che cosa significa e il suo codice. Punto pieno: l’inizio. Punto cerchiato: la fine.",
  tableMore: (count) => (count === 1 ? "1 altra colonna" : `${count} altre colonne`),
  exchangeStep: (number, title, from, to) =>
    from === to ? `${number}. ${title}, ${from}` : `${number}. ${title}, da ${from} a ${to}`,
  exchangeHint: "Fai clic su un passaggio per vedere che cosa succede e il suo codice.",
  exchangeNoCode: "Questo passaggio è fuori dal codice di questo progetto.",
  exchangeAnswer: "Risposta",
  exchangeAlways: "In tutti i casi",
  diagramTalkAbout: (block, diagram, source, steps) =>
    `A proposito del ${steps ? "passaggio" : "blocco"} “${block}” del diagramma “${diagram}”${source ? ` (${source.path}:${source.line})` : ""}: `,
  andMore: (count) => (count === 1 ? "e un altro" : `e altri ${count}`),

  changes: "Modifiche",
  changesNote:
    "Tutto ciò che è cambiato nel progetto, per mano dell’agente, dei suoi comandi o tua. I file ignorati da Git e quelli oltre 10 MB non sono inclusi.",
  changedBlocks: (count) => `${count} ${count > 1 ? "blocchi interessati" : "blocco interessato"} nel diagramma`,
  reviewed: "Rivisto",
  reviewNote: "Segna questo file come rivisto e apre il successivo. Se cambia, sarà di nuovo da rivedere.",
  reviewedOf: (read, all) => `${read} di ${all} ${read === 1 ? "rivisto" : "rivisti"}`,
  unchanged: (count) => `${count} ${count > 1 ? "righe non modificate" : "riga non modificata"}`,
  showLines: "Mostrale",
  undoPart: "Annulla questo frammento",
  undoneLines: "1 frammento riportato come prima.",
  folderGone: "La cartella di questa conversazione non esiste più.",
  noChanges: "Nessun file è cambiato.",
  changesUnknown: "Lo stato della cartella non è ancora noto: viene registrato a ogni messaggio.",
  since: "Da quando",
  sinceWhat: { start: "Dall’inizio", message: "Ultimo messaggio" },
  changeKind: { added: "nuovo", deleted: "eliminato" },
  undo: { added: "Elimina questo file", modified: "Annulla", deleted: "Ripristina questo file" },
  undoAll: "Annulla tutto",
  undoAllConfirm: (files) => `Annulla in ${files > 1 ? `${files} file` : "questo file"}`,
  undoLocked: "Possibile quando l’agente avrà finito",
  undone: (count) => `${files(count)} ${count === 1 ? "riportato" : "riportati"} come prima.`,
  redo: "Ripristina le modifiche",
  restoreProblem: (reason) =>
    ({
      busy: "Un agente sta lavorando in questa cartella. Attendi che abbia finito.",
      changed: "Uno di questi file è appena cambiato. L’elenco è aggiornato: controlla e riprova.",
    })[reason] ?? reason,
  binary: "Questo file non è di testo.",
  tooLong: "Sono cambiate troppe righe per mostrarle qui.",
  onlyLineEnds: "Sono cambiate solo le terminazioni di riga.",
  otherEdits: "Altre modifiche dell’agente",
  otherEditsNote:
    "Fuori dal progetto o ignorate da Git: Semper non può annullarle. Qui compaiono anche quelle già tornate al punto di partenza.",

  terminal: "Terminale",
  newTerminal: "Nuovo terminale",
  endTerminal: "Termina questo terminale",
  findInTerminal: "Cerca nel terminale",
  hide: "Nascondi",
  noTerminal: "Nessun terminale aperto in questa conversazione.",
  quote: "Cita nel messaggio",

  preview: "Anteprima",
  address: "Indirizzo",
  back: "Pagina precedente",
  reload: "Ricarica",
  openOutside: "Apri nel browser",
  startServer: "Avvia",
  startingServer: "Avvio…",
  stopServer: "Arresta",
  serverRuns: "Server locale in funzione",
  logs: "Log",
  loading: "Caricamento…",
  previewHint: "Avvia un server o scrivi l’indirizzo di un sito.",
  previewEmpty: "Scrivi l’indirizzo di un sito, o chiedi all’agente di avviare il progetto nell’anteprima.",
  blockedPage: (url) => `Non aperto qui: ${url}`,
  newTab: "Nuova scheda",
  closeTab: "Chiudi la scheda",
  agentTab: "L’agente sta lavorando in questa scheda",
  siteAccess: {
    none: "L’agente non vede questo sito",
    read: "L’agente può vedere questo sito",
    act: "L’agente può vedere questo sito e agirvi",
  },
  takeBack: "Revoca",
  clearCookies: "Esci da tutti i siti",
  clearCookiesNote: "Cancella i cookie e i dati di tutti i siti aperti nell’anteprima",
  previewProblem: (reason) =>
    reason === "changed"
      ? "Il comando di questo server è appena cambiato. Rileggilo prima di avviarlo."
      : reason.includes("only opens web pages") || reason.includes("invalid")
        ? "Questo non è l’indirizzo di un sito."
        : reason.includes("too many tabs")
          ? "Troppe schede aperte. Chiudine una."
          : reason,

  files: "File",
  openFile: "Apri",
  showTree: "Mostra le cartelle",
  treeRight: "Cartelle a destra",
  showIgnored: "File ignorati da Git",
  wrapLines: "Manda a capo le righe lunghe",
  foldAll: "Chiudi tutte le cartelle",
  copyPath: "Copia il percorso",
  seeLook: "Anteprima",
  searchFile: "Cerca un file",
  reveal: "Mostra in Esplora file",
  openWith: (editor) => `Apri in ${editor}`,
  edit: "Modifica",
  save: "Salva",
  discardEdit: "Scarta",
  discardTitle: "Scartare le tue modifiche?",
  discardText: (file) => `Ciò che hai scritto in ${file} andrà perso.`,
  unsavedEdits: "Non ancora salvati",
  locked: {
    outside: "Questo file non è nella cartella della conversazione.",
    format: "Questo file non è in UTF-8, o mescola diversi fine riga. Salvarlo qui lo danneggerebbe.",
  },
  fileChanged:
    "Questo file è cambiato mentre lo modificavi. Ecco che cosa cambierebbe la tua versione in quella su disco.",
  fileGone: "Questo file non è più su disco. La tua versione è ancora qui.",
  keepMine: "Mantieni la mia versione",
  takeTheirs: "Usa quella su disco",
  notSaved: (reason) => `Il file non è stato salvato: ${reason}`,
  editorPhrases: {
    Find: "Trova",
    Replace: "Sostituisci",
    next: "successivo",
    previous: "precedente",
    all: "tutto",
    "match case": "maiuscole/minuscole",
    regexp: "espressione regolare",
    "by word": "parola intera",
    replace: "sostituisci",
    "replace all": "sostituisci tutto",
    close: "chiudi",
  },
  comment: "Il tuo commento per l’agente",
  commentLine: (line) => `Commenta la riga ${line}`,
  addComment: "Aggiungi al messaggio",
  commented: (path, line, removed, code, comment) =>
    `In \`${path}\`, riga ${line}${removed ? " (eliminata)" : ""}:\n${code}\n${comment}`,
  notText: "Questo file è troppo grande, o non è di testo.",
  notPlayed: "Semper non può riprodurre questo file, o non del tutto.",
  openPlayer: "Apri nel tuo lettore",
  unreadable: (path) => `Impossibile leggere ${path}.`,
  newFile: "nuovo",
  close: "Chiudi",
  copy: "Copia",
  copied: "Copiato",
  fullDate: (at) => new Date(at).toLocaleString(locale, { dateStyle: "full", timeStyle: "short" }),
  seeCode: "Mostra il codice",
  seeDrawing: "Mostra il disegno",
  footnotes: "Note",
  footnoteBack: "Torna al testo",
  framed: {
    note: "Nota",
    tip: "Suggerimento",
    important: "Importante",
    warning: "Attenzione",
    caution: "Pericolo",
  },

  handoverTitle: "Continua con un altro agente",
  handoverText:
    "Riceve il testo di questa conversazione e l’elenco delle azioni svolte, poi continua nella stessa cartella. Tutto questo viene inviato al fornitore del suo modello. Inizia nella propria modalità, indicata sotto il campo del messaggio.",
  handoverGo: "Continua",
  handoverOffer: "Continua con un altro agente…",
  handoverProblem: (reason) =>
    reason === "busy" ? "Un agente o un comando sta ancora lavorando. Attendi la fine, o interrompilo." : reason,
  goOn: "Riprendi da dove ti sei interrotto.",

  endedWhy: {
    max_tokens: "La risposta ha raggiunto la lunghezza massima. Scrivi «continua» per avere il resto.",
    max_turn_requests: "L’agente ha raggiunto il numero massimo di passaggi. Scrivi «continua» per farlo proseguire.",
    refusal: "Il modello si è rifiutato di rispondere a questo messaggio.",
    cancelled: "L’agente si è fermato prima della fine.",
  },
  tooManyFiles: "contiene troppi file.",
  /** The same. */
  noGit: "serve Git, gratuito su git-scm.com. Poi riavvia Semper.",
  notice: (code, text) => {
    switch (code) {
      case "stopped":
        return "Interrotto. L’agente e tutti i suoi comandi sono chiusi; il tuo prossimo messaggio riprenderà la conversazione.";
      case "context_lost":
        return "L’agente non ha ritrovato la memoria di questa conversazione: riparte dal testo dei vostri scambi.";
      case "copy_again":
        return `La copia di questa conversazione e il suo branch non esistevano più. Semper li ha ricreati a partire da ${text}. Ciò che non era in nessun commit non è stato recuperato.`;
      case "one_folder":
        return "Questo agente può lavorare in una sola cartella: non riceve le altre cartelle del progetto.";
      case "servers_missing":
        return `Server non dati all’agente, perché non funzionano: ${text}. Provali in Impostazioni, pagina Strumenti.`;
      case "mode":
        return `L’agente è passato alla modalità “${text}”.`;
      case "work":
        return `Impossibile interrompere questo comando: ${text}`;
      case "setting":
        return `Questa impostazione non è stata applicata: ${text}`;
      case "untracked":
        return `Le modifiche in questa cartella non si possono seguire né annullare: ${text}`;
      case "restored_lines":
        return `Un frammento riportato come prima: ${text}.`;
      case "restored":
      case "redone": {
        const names = text.split("\n");
        const what = names.length <= 3 ? names.join(", ") : `${names.length} file`;
        return code === "redone" ? `Modifiche ripristinate: ${what}.` : `Riportato come prima: ${what}.`;
      }
      case "ended":
        return `L’agente si è interrotto (${text}).`;
      case "quota":
        return `Limite dell’account raggiunto: ${text}`;
      case "handover":
        return `Si continua con ${text}. Riceverà il testo degli scambi con il tuo prossimo messaggio.`;
      case "signed_out":
        return `Accedi all’agente, poi invia di nuovo il messaggio.${text && `\n${text}`}`;
      case "compacted":
        return "La conversazione è stata riassunta per fare spazio.";
      case "not_compacted":
        return `L’agente non ha potuto riassumere la conversazione.${text && `\n${text}`}`;
      case "failed":
        return `L’agente non ha potuto continuare: ${text}`;
      default:
        return text;
    }
  },
};
