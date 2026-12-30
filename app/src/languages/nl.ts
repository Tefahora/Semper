import type { Texts } from "../strings";
import { ago, region } from "./region";

const locale = region("nl");
const commits = (count: number) =>
  count === 1 ? "1 commit" : `${count.toLocaleString(locale)} commits`;
/** The day only when it is not today or tonight. */
const at = (date: Date) => {
  const near = date.getTime() - Date.now() < 20 * 60 * 60 * 1000;
  const time = date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const day = date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  return `${near ? "" : `${day} `}om ${time}`;
};
const files = (count: number) => `${count.toLocaleString(locale)} ${count === 1 ? "bestand" : "bestanden"}`;

export const nl: Texts = {
  newConversation: "Nieuw gesprek",
  newInFolder: (folder) => `Nieuw gesprek in ${folder}`,
  newLoose: "Nieuw gesprek zonder project",
  noProject: "Geen project",
  noProjectNote: "Om te overleggen. Je kunt er later een project van maken.",
  makeProject: "Omzetten in een project",
  makeProjectNote: "De map en het gesprek blijven zoals ze zijn.",
  projects: "Projecten",
  showMore: (count) => `Nog ${count} tonen`,
  showLess: "Minder tonen",
  asksQuestion: "De agent stelt je een vraag",
  seeChanges: "Wijzigingen bekijken",
  withValue: (name, value) => `${name}: ${value}`,
  archives: "Archief",
  archivesNote: "De gesprekken die je hebt opgeborgen. Open ze, zet ze terug in de lijst of verwijder ze.",
  archivesEmpty: "Niets hier. Kies “Archiveren” in het menu van een gesprek om het op te bergen.",
  usage: "Verbruik",
  usageTitle: "Verbruik van de agents",
  spentToday: "Vandaag",
  usageNone: "Nog geen cijfers. Die komen zodra de agent werkt, als hij ze doorgeeft.",
  usageAgain: "Er is een nieuwe periode begonnen. De cijfers komen zodra de agent werkt.",
  usageTold: (name, ago) => `Volgens ${name}, ${ago}`,
  usageCost: (name) => `Volgens de agent ${name}, voor wat je hier doet. De factuur van je account is bepalend.`,
  usageCosts: "Volgens je agents, voor wat je hier doet. De factuur van je account is bepalend.",
  usageOthers: (count) => (count === 1 ? "+ 1 andere" : `+ ${count} andere`),
  usageAccount: "Mijn account bekijken",
  usageShow: "Tonen",
  usageShown: { today: "Als hij vandaag is gebruikt", always: "Altijd", never: "Nooit" },
  library: "Bibliotheek",
  libraryNote: "De pagina’s, documenten en afbeeldingen die je agents hebben gemaakt, in al je projecten.",
  libraryEmpty: "Nog niets. Vraag een agent om een pagina, een document of een afbeelding: je vindt ze hier terug.",
  everyKind: "Alles",
  panelButtons: "Panelen",
  /** In a narrow list: the unit is enough. */
  short: (time) => {
    const minutes = Math.floor(time / 60_000);
    if (minutes < 1) return "nu";
    if (minutes < 60) return `${minutes} min`;
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} u`;
    return `${Math.floor(minutes / 60 / 24)} d`;
  },
  conversations: "Gesprekken",
  chooseFolder: "Map kiezen",
  home: "Start",
  homeTitle: "Wat wil je doen?",
  welcomeTitle: "Welkom bij Semper",
  welcomeNote: "Je code-agents, op één plek. Elk is een programma van zijn eigen maker, met een eigen account.",
  welcomeStart: "Waar beginnen we?",
  welcomeAgent: "Welke agent wil je verbinden?",
  welcomeInstall: "Installeer hem nu.",
  connectAgent: "Verbinden",
  everyAgent: "Alle agents bekijken",
  welcomeNode: "Eerst Node.js. De agents hebben het nodig.",
  install: "Installeren",
  installNote: "‘Installeren’ voert deze opdracht hier uit, in een terminal. Als er iets wordt gevraagd, antwoord dan daar. Semper ziet vanzelf wanneer het klaar is.",
  signInOnce: "Geïnstalleerd. Meld je één keer aan, in de terminal.",
  installedElsewhere: "Al ergens anders geïnstalleerd?",
  homeAsking: "Wacht op jou",
  homeNow: "Op dit moment",
  homeCalm: "Alles gelezen. Er wacht niets op je.",
  homeWaits: (n) => (n === 1 ? "1 agent wacht op je" : `${n} agents wachten op je`),
  homeWorks: (n) => (n === 1 ? "1 agent is aan het werk" : `${n} agents zijn aan het werk`),
  homeToRead: (n) => (n === 1 ? "1 antwoord te lezen" : `${n} antwoorden te lezen`),
  markAllRead: "Alles als gelezen markeren",
  draftOf: (words) => `Concept: ${words}`,
  homeProjects: "Verdergaan",
  compareWith: (name) => `Vergelijken met ${name}`,
  compareSee: "Vergelijking bekijken",
  compareNote: "Een agent leest beide projecten zonder iets te wijzigen. Telt mee voor je verbruik.",
  compareNamed: (mine, theirs) => `${mine} en ${theirs}`,
  compareRequest: (mine, theirs) =>
    `Vergelijk “${mine}”, het project van dit gesprek, met “${theirs}”. Lees beide zonder iets uit te voeren of te wijzigen. Vertel me wat ze gemeen hebben, wat ze echt onderscheidt en vooral wat de moeite waard is om van “${theirs}” over te nemen in “${mine}”, en waar. Noem de bestanden en de regels, met de naam van het project aan het begin van elk pad. Als niets de moeite waard is, zeg dat dan.`,
  projectHere: "Het project van dit gesprek",
  filesOfOther: (name) => `Bestanden van ${name}, niet van dit gesprek.`,
  filesBack: (name) => `Terug naar ${name}`,
  projectChoice: "Project",
  starting: "Voorbereiden…",
  ago: (at) => (Date.now() - at < 60_000 ? "zojuist" : ago(locale, at)),
  lasting: (minutes) =>
    minutes < 1 ? "zojuist" : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} u ${minutes % 60} min`,
  stepsDone: (done, all) => `${done} van ${all}`,
  fileCount: files,
  addProject: "Project toevoegen",
  fromFolder: "Een project openen",
  fromFolderNote: "Een map die je al op je pc hebt.",
  fromAddress: "Een project downloaden",
  fromAddressNote: "Van GitHub of een ander adres.",
  newProject: "Een project maken",
  newProjectNote: "Een nieuwe map, die de agent samen met jou vult.",
  justTalk: "Gewoon praten",
  justTalkNote: "Zonder project. Je kunt er later een maken.",
  projectAddress: "Adres van het project",
  projectName: "Naam van het project",
  createProject: "Project maken",
  putIn: "Opslaan in",
  change: "Wijzigen",
  stepBack: "Terug",
  download: "Downloaden",
  downloading: "Downloaden…",
  stopDownload: "Stoppen",
  whereToWork: "Waar werken",
  inFolder: "In de map",
  inFolderNote: "Wijzigingen komen direct in je project.",
  inCopy: "In een aparte kopie",
  noGitNote: "Deze map heeft nog geen Git-geschiedenis: geen branch en geen aparte kopie.",
  branch: "Branch van het project",
  findBranch: "Branch zoeken of maken",
  copyBranch: "Naam van de branch kopiëren",
  newBranch: (name) => `Branch ${name} maken`,
  branchElsewhere: "Deze branch is al geopend in een andere map, bijvoorbeeld in een aparte kopie.",
  newBranchFrom: (from) => `Vanaf ${from}, met je openstaande wijzigingen`,
  copyFrom: "De kopie begint bij",
  folderWhere: (branch, folder) => `Projectmap, op de branch ${branch}\n${folder}`,
  branchMoved: (was, now) => `Dit gesprek werkte op de branch ${was}. Het project staat nu op ${now}.`,
  backToBranch: (was) => `Terug naar ${was}`,
  switchProblem: (name, reason) => {
    if (reason === "busy") return "Er werkt een agent in dit project. Zodra die klaar is, kun je van branch wisselen.";
    if (reason === "changes")
      return `Door openstaande wijzigingen kun je niet naar ${name}. Er is niets veranderd. Commit ze en probeer het opnieuw.`;
    if (reason === "exists") return `Er is al een branch ${name}, hier of online.`;
    if (reason === "bad_name")
      return `Git accepteert ${name} niet als naam van een branch. Probeer letters, cijfers en koppeltekens.`;
    if (reason === "untrusted") return "Je vertrouwt deze map nog niet.";
    return `Kan niet naar ${name} gaan: ${reason}`;
  },
  projectProblem: (reason) => {
    if (reason === "bad_address")
      return "Dit is niet het adres van een repository. Voorbeeld: https://github.com/auteur/project";
    if (reason === "in_use") return "Een programma gebruikt deze repository nog. Sluit het en probeer het opnieuw.";
    if (reason === "exists") return "Er staat daar al een map met deze naam.";
    if (reason === "bad_name") return "Windows accepteert deze mapnaam niet.";
    if (reason === "too_long") return "Het downloaden duurde te lang en is gestopt.";
    if (/not found|could not read Username|terminal prompts disabled|Authentication|Could not read from remote/i.test(reason))
      return "Deze repository bestaat niet, of je hebt er geen toegang toe.";
    if (/Could not resolve host|Failed to connect|timed out/i.test(reason))
      return "De site reageert niet. Controleer je verbinding.";
    return `Het project kon niet worden toegevoegd: ${reason}`;
  },
  noAgent: "Verbind eerst een agent.",

  search: "Zoeken",
  find: "Zoeken",
  findHint: "Gesprek, bestand, commando…",
  findGroups: {
    conversations: "Gesprekken",
    files: "Bestanden",
    commands: "Commando’s",
    projects: "Nieuw gesprek in",
    said: "In de berichten",
  },
  showPanel: (panel: string) => `Tonen: ${panel}`,
  hidePanel: (panel: string) => `Verbergen: ${panel}`,
  settingsPage: (page: string) => `Instellingen: ${page}`,
  shrinkWindow: "Minimaliseren",
  enlargeWindow: "Maximaliseren",
  restoreWindow: "Vorig formaat",
  closeWindow: "Venster sluiten",
  nothingFound: "Niets gevonden.",
  actions: "Acties",
  rename: "Naam wijzigen",
  pin: "Vastmaken",
  unpin: "Losmaken",
  pinned: "Vastgemaakt",
  dropToPin: "Zet hier neer om vast te maken",
  arrangeList: "Lijst ordenen",
  listBy: "Groeperen",
  listGroupings: { project: "Op project", date: "Op datum", none: "Geen groepen" },
  listSort: "Sorteren",
  projectOptions: "Projectopties",
  elsewhere: "Gesprek van een agent hervatten…",
  elsewhereIn: (project: string) => `Gesprekken buiten Semper, ${project}`,
  elsewhereNote: "De gesprekken die je in dit project buiten Semper met je agents had. Klik op een gesprek om hier verder te gaan.",
  elsewhereTaking: "Gesprek ophalen…",
  elsewhereLooking: "Je agents zoeken…",
  /** Agents that do not tell. */
  elsewhereSilent: (names: string[]) =>
    names.length === 1 ? `${new Intl.ListFormat(locale).format(names)} geeft geen lijst van zijn gesprekken.` : `${new Intl.ListFormat(locale).format(names)} geven geen lijst van hun gesprekken.`,
  projectColour: "Kleur van het project",
  projectColours: ["Blauw", "Oranje", "Groen", "Roze", "Geel", "Turquoise", "Rood", "Limoen", "Indigo", "Hemelsblauw"],
  listSorts: { recent: "Nieuwste eerst", name: "Op naam" },
  ages: {
    today: "Vandaag",
    yesterday: "Gisteren",
    week: "Afgelopen 7 dagen",
    month: "Afgelopen 30 dagen",
    older: "Ouder",
  },
  group: "Groeperen…",
  groupTitle: "In een groep zetten",
  newGroup: "Naam van de nieuwe groep",
  createGroup: "Groep maken",
  ungroup: "Uit de groep halen",
  archive: "Archiveren",
  unarchive: "Uit archief halen",
  archiveChildren: "Gesprekken archiveren die hier zijn geopend…",
  archiveTitle: "Deze gesprekken archiveren?",
  archiveText: "Je vindt ze terug in het archief.",
  archiveWorking: "Is nog bezig: archiveren stopt het.",
  archiveFate: {
    none: "Geen aparte kopie: de bestanden veranderen niet.",
    over: "Alles zit in het project: de kopie wordt verwijderd.",
    branch: "Sommige commits zitten niet in het project: de kopie wordt verwijderd, de branch blijft.",
    kept: "Een deel van het werk is niet in Git vastgelegd: de kopie blijft op de schijf.",
    unknown: "De staat van de kopie kon niet worden gecontroleerd: die blijft als er werk niet in Git is vastgelegd.",
  },
  delete: "Verwijderen",
  apartMaking: "Kopiëren…",
  apartNote: (starts) => {
    const copied = starts.filter(({ branch }) => branch);
    const real = starts.filter(({ branch }) => !branch).map(({ name }) => name);
    const from =
      starts.length === 1
        ? `De kopie begint bij de laatste commit van ${copied[0]?.branch}:`
        : `Elke map begint bij zijn laatste commit, ${copied.map(({ name, branch }) => `${name} (${branch})`).join(", ")}:`;
    return [
      `Werk in een kopie van het project, op een eigen Git-branch, zonder de ${starts.length === 1 ? "map" : "mappen"} aan te raken.`,
      from,
      "wijzigingen die niet gecommit zijn, zitten er niet in.",
      real.length > 0 && `Zonder Git-commit is er geen kopie: de agent werkt direct in ${real.join(", ")}.`,
    ]
      .filter(Boolean)
      .join(" ");
  },
  notCopied: (folder) => `Geen kopie: de agent werkt direct in deze map\n${folder}`,
  apartWhere: (branch, folder) => `Aparte kopie, branch ${branch}\n${folder}`,
  unsavedWork: ({ files, commits }) =>
    [
      files === 1 && "1 gewijzigd bestand is niet gecommit in Git.",
      files > 1 && `${files} gewijzigde bestanden zijn niet gecommit in Git.`,
      commits && "Sommige commits staan misschien op geen enkele branch.",
    ]
      .filter(Boolean)
      .join(" ") + " Dit werk gaat samen met de aparte kopie verloren.",
  copyUnknown: "De staat van de aparte kopie kon niet worden gecontroleerd. Het werk erin kan verloren gaan.",
  merge: "Overnemen in het project",
  merging: "Bezig…",
  mergeReading: "Vergelijken met het project…",
  mergeText: (commits, count, into) =>
    `${commits} ${commits === 1 ? "commit" : "commits"} toe te voegen aan de branch ${into} van het project. ${
      count === 0 ? "Er veranderen geen bestanden" : `Er ${count === 1 ? "verandert" : "veranderen"} ${files(count)}`
    }.`,
  mergeStarted: (from, into) =>
    `De kopie begon bij ${from} en het project staat op ${into}: de commits van ${from} komen ook mee.`,
  mergeNothing: (into) => `Geen nieuwe commits om toe te voegen aan de branch ${into} van het project.`,
  mergeNothingAnywhere: "Geen nieuwe commits om toe te voegen aan het project.",
  mergeTogether: "Alles gaat in één keer: als het bij één map mislukt, worden de andere teruggezet zoals ze waren.",
  mergeStuck: "Alles gaat in één keer: los eerst op wat in de weg zit.",
  mergeUncommitted: (files) =>
    files > 1
      ? `${files} gewijzigde bestanden zitten niet in een commit: ze gaan niet mee.`
      : "1 gewijzigd bestand zit niet in een commit: het gaat niet mee.",
  mergeConflicts: (into) =>
    `Deze bestanden zijn aan beide kanten veranderd, in de kopie en in ${into}. Er is niets gewijzigd. De agent kan dit conflict in zijn kopie oplossen.`,
  mergeBlocked:
    "In je project hebben deze bestanden wijzigingen die niet in een commit zitten. Commit ze eerst of maak ze ongedaan, zodat je ze niet kwijtraakt.",
  mergeMoved: "Het project of de kopie is zojuist veranderd. Dit is de nieuwe vergelijking.",
  merged: (into) => `Klaar: het werk staat in de branch ${into} van het project.`,
  mergeOver: "Alles zit in het project. Archiveren bergt dit gesprek op en verwijdert de kopie. Je vindt het terug in het archief.",
  askAgent: "Vraag aan de agent voorbereiden",
  askCommit: "Leg je werk vast in een commit.",
  askCommits: "Leg je werk vast in een commit, in elke map die je hebt gewijzigd.",
  askConflicts: (into, folder) =>
    `${folder ? `Merge in ${folder}` : "Merge"} de branch ${into} in de jouwe, hier in je kopie, en los de conflicten op met behoud van het werk van beide kanten. Maak daarna de commit.`,
  deleteAll: "Met dit werk verwijderen",
  deleteTitle: "Dit gesprek verwijderen?",
  deleteText: (title, both) =>
    both
      ? `“${title}” wordt voorgoed gewist, uit Semper en bij de agent. Je bestanden veranderen niet.`
      : `“${title}” wordt voorgoed uit Semper gewist. Je bestanden veranderen niet. Deze agent kan niets wissen: hij houdt zijn kopie van het gesprek.`,
  deleteLoose: (folder) => `Als de agent bestanden heeft gemaakt, blijven die in ${folder} staan.`,
  deleteAsides: (count) =>
    count > 1 ? `De ${count} tussenvragen worden ook gewist.` : "De tussenvraag wordt ook gewist.",
  askApart: "Tussenvraag",
  quoteWords: "Citeren",
  newAside: "Nieuwe vraag",
  asideNote:
    "Stel een vraag zonder het gesprek te onderbreken. De agent weet wat daar is gezegd.",
  asideHint: "Stel je vraag",
  takeAside: "Aan het gesprek toevoegen",
  fromAside: (question, answer) =>
    `Dit heb ik geleerd uit een tussenvraag.\n\nVraag: ${question}\n\nAntwoord: ${answer}`,
  family: (asides, copies) =>
    [
      asides > 0 && (asides > 1 ? `${asides} vragen` : "1 vraag"),
      copies > 0 && (copies > 1 ? `${copies} kopieën` : "1 kopie"),
    ]
      .filter(Boolean)
      .join(", "),
  signal: {
    asking: "De agent wacht op je beslissing",
    running: "De agent is aan het werk",
    unread: "Klaar, nog niet gelezen",
  },
  news: {
    asking: "De agent wacht op je beslissing.",
    finished: "De agent is klaar.",
    failed: "De agent is gestopt.",
  },

  panels: {
    conversations: "Gesprekken",
    project: "Begrijpen",
    files: "Bestanden",
    changes: "Wijzigingen",
    preview: "Preview",
    artifacts: "Artifacts",
    diagram: "Diagram",
    aside: "Tussenvraag",
    terminal: "Terminal",
    beside: "Gesprek ernaast",
  },
  conversation: "Gesprek",
  moveTo: {
    left: "Links",
    right: "Rechts",
    bottom: "Onder het gesprek",
    float: "Zwevend",
    window: "In een apart venster",
  },
  panelHint: "rechtsklik om de plaats te kiezen",
  /** Read aloud by screen readers. */
  said: {
    open: (panel: string) => `${panel}: geopend`,
    close: (panel: string) => `${panel}: gesloten`,
    maximize: (panel: string) => `${panel}: vergroot`,
    restore: (panel: string) => `${panel}: weer op normale grootte`,
    float: (panel: string) => `${panel}: zwevend`,
    dock: (panel: string) => `${panel}: terug op zijn plaats`,
    popout: (panel: string) => `${panel}: in een apart venster`,
  },
  nothingHere: "Nog niets om te tonen.",
  zoom: "Weergavegrootte",
  zoomLabel: "De hele weergave",
  zoomNote: "Maakt heel Semper groter of kleiner, niet alleen de teksten. Ook met Ctrl en het muiswiel.",
  widthLabel: "Breedte van het gesprek",
  widthNote: "Hoe breed de tekst hoogstens is. In een klein venster zijn ze alle drie gelijk.",
  widths: { narrow: "Smal", medium: "Gemiddeld", wide: "Breed" },
  zoomIn: "Weergave vergroten",
  zoomOut: "Weergave verkleinen",
  zoomUsual: "Normale weergavegrootte",
  zoomReset: "Herstellen",
  panelPlaces: "Panelen",
  panelPlacesLabel: "Hun plaats",
  panelPlacesNote: "Sleep een paneel aan zijn naam naar de plek die je wilt. Daar blijft het staan.",
  resetLayout: "Oorspronkelijke indeling herstellen",
  waiting: (count) => (count > 1 ? `${count} agents wachten op je` : "Een agent wacht op je"),
  shortcuts: "Sneltoetsen",
  escape: "Esc",
  backquote: "`",
  control: "Ctrl",
  shift: "Shift",
  keyGroups: { talks: "Gesprekken", agent: "Agent", panels: "Panelen", display: "Weergave en instellingen" },
  keysNote: "Klik op een sneltoets en druk op de toetsen die je wilt. Backspace verwijdert hem, Esc annuleert.",
  keysPress: "Druk op de toetsen…",
  keysNone: "Geen",
  keysUsual: "Oorspronkelijke sneltoets herstellen",
  keysReset: "Alle oorspronkelijke sneltoetsen herstellen",
  keysTaken: (label) => `“${label}” gebruikte deze toetsen en heeft nu geen sneltoets meer.`,
  keysKept: (keys) => `${keys} is al in gebruik door Windows of nodig om te typen. Kies andere toetsen.`,
  findHere: "Zoeken in het gesprek",
  foundAt: (at, all) => (all === 0 ? "Geen resultaten" : `${at} van ${all}`),
  foundBefore: "Vorig resultaat",
  foundAfter: "Volgend resultaat",
  nextWaiting: "Volgend gesprek dat op je wacht",
  nextConversation: "Volgend gesprek",
  previousConversation: "Vorig gesprek",
  chooseMode: "Modus kiezen",
  chooseModel: "Model kiezen",
  chooseEffort: "Inspanning kiezen",

  plan: "Plan",
  planDone: "Klaar",
  context: (used, size) => `${used.toLocaleString(locale)} van ${size.toLocaleString(locale)} tokens`,
  contextTitle: "Ruimte in het gesprek, en limieten",
  memory: "Ruimte in het gesprek",
  cost: "Kosten van het gesprek",
  price: ({ amount, currency }) =>
    amount < 0.01
      ? `< ${(0.01).toLocaleString(locale, { style: "currency", currency })}`
      : amount.toLocaleString(locale, { style: "currency", currency }),
  limits: "Limieten van het abonnement",
  tight: (percent) =>
    percent === null || percent >= 100 ? "Limiet bereikt" : `${Math.round(percent)}% van de limiet`,
  period: { PT5H: "Per 5 uur", P7D: "Per 7 dagen" },
  resets: (date) => `Begint opnieuw ${at(date)}`,

  settings: "Instellingen",
  settingsPages: {
    general: "Algemeen",
    appearance: "Weergave",
    keys: "Sneltoetsen",
    memory: "Geheugen",
    skills: "Skills",
    tools: "Tools",
    agents: "Agents",
    security: "Machtigingen",
  },
  forAgents: "Je agents",
  interfaceLanguage: "Taal van de interface",
  interfaceLanguageNote: "Alleen voor Semper. Agents houden hun eigen taal.",
  talks: "Gesprekken",
  viewShown: "Weergave van het werk van de agent",
  sendWith: "Bericht versturen met",
  sendKeys: { enter: "Enter", ctrl: "Ctrl+Enter" },
  sendNotes: { enter: "Shift+Enter begint een nieuwe regel.", ctrl: "Enter begint een nieuwe regel." },
  computer: "Computer",
  shell: "Programma van de terminals",
  shellNote: "Voor de terminals die jij opent. Agents hebben hun eigen terminals.",
  shellAuto: (name) => (name ? `Automatisch (${name})` : "Automatisch"),
  commandPrompt: "Opdrachtprompt",
  systemLanguage: "Zoals Windows",
  memoryNote:
    "Wat je agents onthouden van het ene gesprek naar het andere: zij doen voorstellen, jij beslist. Nuttige notities gaan naar de aanbieder van het model: zet er geen wachtwoorden of sleutels in.",
  searchNotes: "Zoeken in het geheugen",
  newNote: "Nieuwe notitie",
  noNotes: "Nog niets. Schrijf een notitie, of zeg “onthoud dat…” tegen een agent.",
  noNoteFound: "Geen notitie bevat deze woorden.",
  noteTitle: "De kern in één regel",
  noteText: "De details, en waarom",
  noteScope: "Voor",
  everyProject: "Alle projecten",
  deleteNote: "Verwijderen",
  deleteNoteConfirm: "Definitief verwijderen",
  whoRemembers: "Agents die het geheugen gebruiken",
  childTitle: "De agent wil een ander gesprek openen",
  childName: "Titel",
  childBrief: "De opdracht",
  childNote: (apart) =>
    `Het gaat zelfstandig verder en het resultaat komt hier terug. ${apart ? "De kopie begint bij de laatste commit: wat daar nog niet in zit, ontbreekt." : "Beide agents werken dan in dezelfde bestanden."}`,
  byAgent: "Geschreven door de agent van een ander gesprek",
  byAgentOf: (title) => `Geschreven door de agent van ‘${title}’`,
  childOpen: "Openen",
  childHere: "Hier doen",
  childOpened: "Gesprek hiervandaan geopend",
  childReport: "Het antwoord",
  childCut: "Onderbroken voor het einde",
  childSilent: "De agent heeft niets gezegd.",
  childGone: "Gesprek verwijderd",
  childFrom: (title) => `Geopend vanuit ‘${title}’`,
  childrenOf: (title) => `Geopend vanuit ‘${title}’`,
  letterTitle: "De agent wil een ander gesprek een bericht sturen",
  letterTo: "Aan",
  letterChoose: "Kies een gesprek",
  letterText: "Bericht",
  letterNamed: (name) => `De agent vroeg om ‘${name}’.`,
  letterNote: (agent) =>
    `${agent} krijgt dit bericht en het antwoord komt hier terug. Daarna kunnen ze elkaar schrijven zonder het opnieuw te vragen, hooguit 3 berichten totdat jij hier weer schrijft.`,
  letterSent: "Bericht verstuurd",
  keepTitle: "De agent wil dit onthouden",
  keepNote: "Je kunt het nog aanpassen voordat je het bewaart. Daarna kunnen al je agents het gebruiken.",
  keep: "Bewaren",
  replaces: "Vervangt:",
  noteProblem: (reason) => {
    switch (reason) {
      case "note_exists":
        return "Een andere notitie heeft deze titel al. Wijzig de titel, of bewerk de andere notitie.";
      case "note_empty":
        return "Er zijn een titel en een tekst nodig.";
      case "note_long":
        return "Dit is te lang voor een notitie. Bewaar één feit, of maak er meerdere notities van.";
      default:
        return reason;
    }
  },
  skillsNote:
    "Een skill is een handleiding voor een bepaald soort taak. Voeg je hem hier toe, dan kunnen al je agents hem gebruiken zodra ze opnieuw starten.",
  addSkill: "Toevoegen uit een map",
  noSkills:
    "Nog niets. Zoek een skill op internet, of kies een map met een bestand SKILL.md.",
  skillsFound: "Gevonden",
  rowsOn: "Actief",
  rowsOff: "Niet actief",
  searchSkill: "Skill zoeken",
  readSkill: "Lezen",
  readAgain: "Al toegevoegd, opnieuw lezen",
  acceptSkill: "Toevoegen",
  replaceSkill: "De mijne vervangen",
  deleteSkill: "Verwijderen",
  deleteSkillConfirm: "Definitief verwijderen",
  backToList: "Terug",
  skillFiles: (count) =>
    count === 1 ? "1 ander bestand" : `${count.toLocaleString(locale)} andere bestanden`,
  skillAsks: "Naast de tekst stelt deze skill het volgende in. De agent kan dat volgen zonder te vragen:",
  findSkill: "Een skill zoeken",
  findSkillNote: "Kies een skill op skills.sh en plak de link hier. Links naar GitHub werken ook. Lees hem voordat je hem toevoegt: iedereen kan daar publiceren.",
  openSkillSite: "skills.sh openen",
  skillLink: "Link van de skill",
  skillProblem: (reason) => {
    if (reason.startsWith("no_skill"))
      return "Geen skill gevonden. Er is een bestand SKILL.md nodig dat begint met een naam en een beschrijving.";
    if (reason.startsWith("skill_big"))
      return "Deze skill is te groot: maximaal 2.000 bestanden en 100 MB.";
    if (reason.startsWith("skill_busy"))
      return "Een programma gebruikt deze skill. Sluit de agent die hem gebruikt en probeer het opnieuw.";
    return reason;
  },
  inAgents: "Al in je agents",
  inAgentsNote:
    "Je hebt deze in maar één agent geïnstalleerd. Voeg ze hier toe om ze aan alle te geven: de agent houdt de zijne.",
  addAll: "Alles toevoegen",
  connectorsNote:
    "Een MCP-server geeft je agents tools: in je notities zoeken, een database lezen… Voeg je hem hier toe, dan kunnen al je agents hem gebruiken zodra ze opnieuw starten. Een lokale server draait met jouw rechten: voeg alleen servers toe die je kent.",
  addConnector: "Server toevoegen",
  offersTitle: "Catalogus",
  offersNote:
    "Ze komen uit de openbare catalogus van GitHub, die met de meeste sterren eerst. Semper heeft ze niet gecontroleerd: kijk wie hem gemaakt heeft voordat je hem toevoegt.",
  offersSearch: "Naam van een dienst, of een Engels woord: calendar, database…",
  offersNone:
    "Niets gevonden. De catalogus is in het Engels: probeer een woord als ‘calendar’, of de naam van de dienst.",
  offersPlace: "Waar hij draait",
  offersPlaces: { all: "Alle", online: "Online", local: "Op deze pc" },
  offersOwn: "Van de dienst zelf",
  offersOwnHint: "Wie hem publiceert heet net als de dienst. Dat is een aanwijzing, geen garantie.",
  offerPage: "Pagina op GitHub bekijken",
  offerAdded: "Al toegevoegd",
  offersMore: "Meer tonen",
  stars: (count: number) => `${count.toLocaleString(locale)} ${count === 1 ? "ster" : "sterren"}`,
  noConnectors: "Nog geen servers.",
  connectorReach: "Commando of adres",
  connectorReachExample: "npx -y naam-van-de-server",
  connectorReachNote:
    "Je kunt ook de JSON-configuratie van de pagina van de server plakken: de rest wordt vanzelf ingevuld.",
  connectorName: "Naam",
  account: "Account",
  signIn: "Aanmelden",
  signOut: "Afmelden",
  agentLogin: {
    looking: "Account controleren…",
    signed_in: "Aangemeld",
    signed_out: "Niet aangemeld",
    not_needed: "Geen account nodig",
    unknown: "De agent zegt niet of je bent aangemeld",
  },
  signOutEverywhere: "Overal afmelden",
  signOutNote: "De agent vergeet dit account, ook buiten Semper.",
  signedIn: "aangemeld",
  signInNote: "Als de dienst accounts heeft, meld je dan aan in je browser: je hoeft geen sleutel te kopiëren.",
  stopSignIn: "Annuleren",
  signingIn: "Rond het af in je browser en kom dan hier terug.",
  signedInNote:
    "Je bent aangemeld. De toegang blijft in de kluis van Windows: agents gaan via Semper en krijgen hem nooit te zien.",
  signInDone: "Klaar. Je kunt deze pagina sluiten en teruggaan naar Semper.",
  signInFailed: "Het aanmelden is niet gelukt. Ga terug naar Semper om te zien waarom.",
  connectorVariables: "Variabelen",
  connectorHeaders: "Headers",
  secretName: "Naam",
  secretValue: "Waarde",
  secretKept: "Bewaard, ongewijzigd",
  addSecret: "Sleutel toevoegen",
  secretsNote:
    "De waarden blijven in de kluis van Windows en gaan alleen naar de server, via de agent. Zet geen sleutel in het commando.",
  tryConnector: "Testen",
  trying: "Verbinden… De eerste keer wordt er misschien een programma gedownload.",
  savedOff: (problem) => `Bewaard, maar uitgeschakeld omdat de test is mislukt. ${problem}`,
  toolsFound: (count) =>
    count === 0
      ? "De server reageert, maar biedt geen tools."
      : count === 1
        ? "De server reageert: 1 tool"
        : `De server reageert: ${count} tools`,
  oneAtATime: (names) =>
    `Deze configuratie bevat ${names.length} servers (${names.join(", ")}). Dit is de eerste: voeg de andere één voor één toe.`,
  connectorProblem: (reason) => {
    const [code = "", ...rest] = reason.split("\n");
    const more = rest.join("\n").trim();
    const known: Record<string, string> = {
      bad_name: "Er is een korte naam nodig, met kleine letters, cijfers en streepjes.",
      name_taken: "Deze naam is al in gebruik. Kies een andere.",
      program_missing: "Programma niet gevonden. Geef de naam van een geïnstalleerd programma, of het volledige pad.",
      bad_command: "Dit commando kan niet worden uitgevoerd.",
      bad_address: "Er is een adres met https:// nodig, of met http:// als het op deze pc staat.",
      bad_secret: "Een sleutel heeft een lege naam, of een naam of waarde met een ongeldig teken.",
      secret_missing: "Een sleutel staat niet meer in de kluis van Windows. Voer hem opnieuw in.",
      secret_long: "Een waarde is te lang voor de kluis van Windows.",
      server_ended: "Het programma is gestopt zonder te reageren.",
      server_unreachable: "Dit adres is niet bereikbaar.",
      catalog_away: "De catalogus van GitHub antwoordt niet. Je kunt nog steeds zelf een server toevoegen.",
      server_silent: "De server reageert niet als een MCP-server.",
      server_refuses: "De server weigert de toegang. Meld je aan bij je account, of geef een sleutel.",
      account_missing: "Je bent niet meer aangemeld bij deze dienst. Meld je opnieuw aan.",
      sign_in_none: "Bij deze dienst kun je je niet aanmelden met een account. Misschien is er een sleutel nodig.",
      sign_in_closed: "Deze dienst accepteert alleen apps die hij al kent. Maak een sleutel op de site en voeg die hier toe.",
      sign_in_refused: "Je hebt de toegang in de browser geweigerd.",
      sign_in_late: "Het aanmelden duurde te lang. Probeer het opnieuw.",
      sign_in_failed: "Het aanmelden is niet gelukt.",
    };
    const found = Object.keys(known).find((key) => code.startsWith(key));
    const text = found ? known[found]! : code.replace(/^server_status /, "Antwoord van de server: ");
    return more ? `${text}\n${more}` : text;
  },
  agentsNote:
    "Een agent is een programma op je computer, met een eigen account. Semper start het en laat zien wat het doet. Klik op een agent om hem in te stellen.",
  commonFile: "Voor alle agents",
  commonFileNote:
    "Jouw regels voor alle projecten, leeg in het begin. Die van een project gaan voor.",
  addAgent: "Agent toevoegen",
  addAgentNote:
    "Kies een agent uit de officiële lijst. Staat hij nog niet op deze computer, dan helpt Semper je met installeren. Daarna meld je je één keer aan.",
  searchAgent: "Agent zoeken",
  otherAgent: "Andere agent",
  agentFound: "Geïnstalleerd",
  agentHalf: "Geïnstalleerd, behalve wat hem met Semper verbindt",
  agentReady: "Gereed",
  withVersion: (name: string, version: string) => `${name} ${version}`,
  update: "Bijwerken",
  updateReady: "Nieuwe versie",
  updateWaits: "Wacht tot de agent klaar is…",
  updating: "Wordt bijgewerkt…",
  updateSkip: "Deze versie niet",
  agentOff: "Uit",
  agentMissing: "Programma niet gevonden",
  agentToInstall: "Te installeren vanaf de eigen site. Semper ziet hem zodra Windows de opdracht kent.",
  tryAgain: "Opnieuw proberen",
  agentName: "Naam",
  agentProgram: "Programma",
  agentProgramNote:
    "Leeg voor het gebruikelijke programma. Anders de naam van een geïnstalleerd programma, of het volledige pad.",
  agentCommand: "Commando",
  agentCommandNote: "Het programma en de opties. Het moet ACP spreken, de gemeenschappelijke taal van agents.",
  myAccount: "Mijn account",
  myProviders: "Mijn aanbieders",
  provider: "Aanbieder",
  sellerOf: (name: string) => `via ${name}`,
  otherMakers: "Overige",
  providers: "Aanbieders",
  recentModels: "Recent",
  searchModel: "Een model zoeken",
  noProvider: "Nog geen. Voeg er een toe om modellen te hebben.",
  addProvider: "Aanbieder toevoegen",
  addProviderThere: (agent: string) => `${agent} vraagt ernaar in een eigen venster.`,
  searchProvider: "Aanbieder zoeken",
  otherProvider: "Andere dienst",
  otherProviderNote: "Elke dienst die net als OpenAI praat, op internet of op deze computer.",
  modelsCount: (count: number) => (count === 1 ? "1 model" : `${count} modellen`),
  keyInVariable: (name: string) => `sleutel van de variabele ${name}`,
  onThisComputer: "op deze computer",
  providerFields: { key: "Sleutel", address: "Adres", name: "Naam", models: "Modellen" } as Record<string, string>,
  optional: "(optioneel)",
  providerModelsNote: "Gescheiden door komma’s. Alleen als de dienst ze niet opsomt.",
  providerKeyNote: (agent: string) => `Semper geeft de sleutel aan ${agent}, die hem probeert en bewaart. Semper bewaart hem niet.`,
  keyTried: "Bezig met proberen…",
  keyNotChecked: (reason: string) => `De sleutel is bewaard, maar kon niet worden geprobeerd. ${reason}`,
  providerSaid: {
    refused: "De sleutel wordt geweigerd.",
    needs_key: "Deze dienst vraagt om een sleutel.",
    no_models: "Deze dienst geeft geen lijst van zijn modellen. Schrijf hun namen op.",
    unprotected: "Dit adres is niet versleuteld: de sleutel kan onderweg worden gelezen.",
  } as Record<string, string>,
  keepAnyway: "Toch doorgaan",
  removeProvider: "Deze aanbieder vergeten",
  moreSettings: "Meer instellingen",
  modeNote: "Wat de agent doet zonder het je te vragen",
  ownSettingsNote:
    "Wat je buiten Semper in deze agent instelt, werkt hier ook, inclusief de machtigingen, en omgekeerd. Het geldt voor nieuwe gesprekken.",
  ownFiles: { settings: "Instellingen", rules: "Persoonlijke instructies" },
  notJson: (reason: string) => `Dit bestand is niet opgeslagen: het is geen geldige JSON en de agent zou het niet kunnen lezen. (${reason})`,
  agentStart: "Aan het begin van een gesprek",
  agentStartUnknown: "De keuzes verschijnen hier na een eerste gesprek met deze agent.",
  startSame: "Zoals de vorige keer",
  startUsual: "Die van de agent",
  settingName: { mode: "Modus", model: "Model", thought_level: "Inspanning" },
  agentLaunch: "Starten",
  addVariable: "Variabele toevoegen",
  agentVariablesNote:
    "Deze agent krijgt ze bij elke start, als de maker erom vraagt: een sleutel, een ander account. Windows bewaart de waarden.",
  otherAccount: "Ander account toevoegen",
  otherAccountNote: "Dezelfde agent een tweede keer, met eigen instellingen",
  agentInstall: "Dit programma is niet op deze computer geïnstalleerd, of Semper kan het niet vinden.",
  agentSite: "Site openen",
  agentProblem: (reason) => {
    const known: Record<string, string> = {
      sign_in_none: "De agent biedt deze manier van aanmelden niet meer aan.",
      sign_in_late: "Het aanmelden duurde te lang. Probeer het opnieuw.",
      elsewhere_empty: "De agent gaf niets van dit gesprek.",
      elsewhere_known: "Dit gesprek staat al in Semper.",
      untrusted: "Je vertrouwt deze map nog niet.",
      agent_off: "Deze agent staat uit. Zet hem aan in Instellingen → Agents, of geef het gesprek aan een andere agent.",
      agent_absent: "programma niet gevonden. In Instellingen → Agents staat hoe je het installeert.",
      update_failed: "het bijwerken is niet gelukt. Sluit de andere vensters waarin deze agent open is en probeer het opnieuw.",
      link_failed: "wat Semper met deze agent verbindt, kon niet worden gedownload. Daarvoor zijn eenmalig Node.js en internet nodig. Probeer het daarna opnieuw.",
      no_agent: "Deze agent is er niet meer. Geef het gesprek aan een andere, of voeg hem weer toe in Instellingen → Agents.",
      bad_name: "Er is een naam nodig van maximaal 40 tekens, met minstens één cijfer of letter zonder accent.",
      program_missing: "Programma niet gevonden. Geef de naam van een geïnstalleerd programma, of het volledige pad.",
      bad_command: "Dit commando kan niet worden uitgevoerd.",
      bad_variable: "Een variabele heeft een naam of waarde met een ongeldig teken.",
      variable_taken: "Semper stelt deze variabele al in.",
      secret_missing: "Een waarde staat niet meer in de kluis van Windows. Voer hem opnieuw in.",
      secret_long: "Een waarde is te lang voor de kluis van Windows.",
    };
    const code = Object.keys(known).find((key) => reason === key || reason.endsWith(`: ${key}`));
    return code ? reason.slice(0, -code.length) + known[code] : reason;
  },
  openFolder: "Map openen",
  theme: "Thema",
  themeMode: "Licht of donker",
  themes: { system: "Zoals Windows", light: "Licht", dark: "Donker" },
  themeNotes: {
    system: "Semper wisselt mee met Windows: kies een thema voor elk geval.",
    light: "Altijd licht.",
    dark: "Altijd donker.",
  },
  whenWindows: { light: "Als Windows licht is", dark: "Als Windows donker is" },
  fonts: "Lettertypen",
  font: "lettertype",
  fontSize: "grootte",
  zones: {
    interface: "Interface",
    mine: "Jouw berichten",
    replies: "Antwoorden van agents",
    code: "Code",
    terminal: "Terminal",
  },
  zoneNotes: {
    interface: "Menu’s, lijsten en knoppen",
    mine: "Wat jij schrijft",
    replies: "Wat agents je antwoorden",
    code: "Bestanden, wijzigingen, commando’s",
    terminal: "De terminals die jij opent",
  },
  usualFont: "Het oorspronkelijke",
  asZone: (zone) => `Zoals “${zone}”`,
  sameSize: (size) => `Zelfde (${size} px)`,
  monoFonts: "Vaste breedte",
  otherFonts: "Andere",
  sample: {
    title: "Voorbeeld: een gesprek met deze lettertypen",
    mine: "Voeg het totaal van de winkelwagen toe.",
    replies: "Klaar: het totaal past zich aan bij elke wijziging van het aantal.",
  },
  motion: "Beweging",
  still: "Animaties beperken",
  stillNote: "Niets schuift of draait. Als dit uit staat, volgt Semper de instelling van Windows.",
  resetLook: "Oorspronkelijke weergave herstellen",
  notifications: "Meldingen",
  notifyDone: "Melden als een agent klaar is",
  notifyAsking: "Melden als een agent op mijn beslissing wacht",
  notifySound: "Met geluid",
  awake: "Slaapstand voorkomen tijdens het werk",
  awakeNote: "Zolang een agent werkt, blijft de computer aan. Het scherm kan wel uitgaan.",
  trustedFolders: "Vertrouwde mappen",
  searchAllowed: "Map of site zoeken",
  trustedFoldersNote:
    "Als je er een verwijdert, vraagt Semper opnieuw om je toestemming voordat een agent erin werkt.",
  readableSites: "Sites die de agent altijd mag lezen",
  readableSitesNote: "Als je er een verwijdert, moet de agent het je opnieuw vragen.",
  none: "Geen.",
  remove: "Verwijderen",

  trustTitle: "Vertrouw je deze map?",
  trustText:
    "De agent leest de inhoud en past de instellingen toe die erin staan, ook automatische commando’s. Ga niet verder als je niet weet waar de map vandaan komt.",
  trust: "Deze map vertrouwen",
  cancel: "Annuleren",

  placeholder: "Beschrijf wat je wilt doen",
  takeNext: "Deze suggestie gebruiken (→)",
  placeholderRunning: "Schrijf om je vraag te verduidelijken terwijl de agent werkt",
  send: "Versturen",
  dictate: "Dicteren",
  dictateNow: "Ik luister…",
  dictateEnd: "Uitschrijven wat ik zei (Esc om te annuleren)",
  dictateWriting: "Ik schrijf wat je hebt gezegd…",
  dictation: "Dicteren",
  dictationNote: (bytes) =>
    `Het onderdeel dat je stem verstaat, neemt ${Math.round(bytes / 1e6)} MB in op deze pc. Als je het verwijdert, wordt het de volgende keer opnieuw aangeboden.`,
  dictationFirst: (bytes) =>
    `Om te dicteren moet Semper eerst het onderdeel downloaden dat je stem verstaat: ${Math.round(bytes / 1e6)} MB, één keer. Daarna gebeurt alles op deze pc: je stem wordt niet verstuurd en niet bewaard.`,
  dictationGet: "Downloaden",
  dictationFailed: (why) => `Het downloaden is niet gelukt: ${why}`,
  nothingHeard: "Ik heb niets gehoord. Controleer of in Windows de juiste microfoon is gekozen.",
  noMicrophone: "Geen microfoon op deze pc.",
  microphoneRefused:
    "Semper mag van Windows niet meeluisteren. Ga in de instellingen van Windows naar Privacy en beveiliging en dan naar Microfoon.",
  sendLater: "Versturen zodra de agent klaar is",
  later: "Berichten voor later",
  laterAt: (date) => `Gaat vanzelf verder ${at(date)}`,
  laterNow: "Nu versturen",
  laterChange: "Dit bericht terughalen om het te wijzigen",
  laterRemove: "Niet versturen",
  laterFiles: "Bijgevoegde bestanden",
  resumeOffer: (date) => `Vanzelf verdergaan ${at(date)}`,
  resumeText: "De limiet van mijn account is voorbij. Ga verder waar je was gebleven.",
  add: "Toevoegen",
  foldersWith: (name: string) => `Andere mappen van “${name}”`,
  folderCount: (count) => `${count} mappen in dit project`,
  addFolder: "Map toevoegen",
  addFolderTo: (name: string) => `Een map toevoegen aan ${name}`,
  removeFolder: (name) =>
    `“${name}” uit het project verwijderen. De bestanden blijven staan waar ze zijn.`,
  folderOverlap: "Deze map bevat al een map van het project, of zit er zelf in een.",
  addImage: "Bestand toevoegen",
  removeImage: "Dit bestand weghalen",
  badImage: "Dit bestand kon niet worden gelezen.",
  pastedText: (lines) => `Geplakte tekst, ${lines} ${lines === 1 ? "regel" : "regels"}`,
  removePasted: "Uit het bericht halen",
  insertPasted: "In de tekst zetten",
  toEnd: "Naar het einde",
  newBelow: "Hieronder staat meer",
  background: "Op de achtergrond",
  backgroundDone: "Klaar",
  backgroundMore: (count) => `en nog ${count}`,
  model: "Model",
  usualModel: "Het gebruikelijke model",
  workKind: { agent: "Subagent", command: "Commando" },
  workState: { ended: "klaar", failed: "mislukt", stopped: "gestopt" },
  look: "Bekijken",
  noOutput: "Nog niets.",
  duration: (time) => {
    const seconds = Math.max(0, Math.round(time / 1000));
    if (seconds < 60) return `${seconds} s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min ${seconds % 60} s`;
    return `${Math.floor(minutes / 60)} u ${minutes % 60} min`;
  },
  agent: "Agent",
  stop: "Stoppen",
  stopping: "Stoppen…",
  working: "De agent is aan het werk",
  seeWork: "Bekijk wat hij doet",
  /** Said by the agent, when it does not say it itself. */
  doing: {
    think: "Ik denk na",
    sums: "Ik vat het gesprek samen om ruimte te maken",
    answer: "Ik schrijf mijn antwoord",
    wait: "Ik heb je nodig",
    read: (file?: string) => (file ? `Ik lees ${file}` : "Ik lees"),
    write: (file?: string) => (file ? `Ik schrijf in ${file}` : "Ik schrijf"),
    remove: (file?: string) => (file ? `Ik verwijder ${file}` : "Ik verwijder een bestand"),
    move: (file?: string) => (file ? `Ik verplaats ${file}` : "Ik verplaats een bestand"),
    search: (words?: string) => (words ? `Ik zoek ‘${words}’` : "Ik zoek in de bestanden"),
    fetch: (words?: string) => (words ? `Ik zoek op: ${words}` : "Ik kijk op het web"),
    run: "Ik voer een opdracht uit",
    use: (name: string) => `Ik gebruik ${name}`,
  },
  closeAgent: "Agent sluiten",
  emptyConversation: "Schrijf je eerste bericht om de agent in deze map te starten.",

  thought: "Denkproces",
  nextView: "Weergave wisselen",
  views: { normal: "Beknopt", thinking: "Denkproces", detailed: "Uitgebreid" },
  viewNotes: {
    normal: "Het werk van de agent past op één regel tussen twee berichten.",
    thinking: "Zoals beknopt, met het denkproces van de agent.",
    detailed: "Elke actie met het resultaat, en het denkproces.",
  },
  beside: "Ernaast openen",
  besideHint: "Alt + klik in de lijst, of sleep het gesprek ernaast",
  leave: "Deze kant sluiten",
  duplicate: "Dupliceren",
  duplicating: "Dupliceren…",
  copyOf: (title) => `${title} (kopie)`,
  goBack: "Terug naar hier",
  goBackTitle: "Terug naar vóór dit bericht?",
  goBackText:
    "Dit bericht en alles erna verdwijnen uit het gesprek, en de agent vergeet ze. Het bericht komt terug in het tekstveld.",
  goBackNoFiles: "De staat van de bestanden op dat moment is niet bekend: ze veranderen niet.",
  goBackFiles: (count) => `Ook ${files(count)} terugzetten zoals ${count === 1 ? "het was" : "ze waren"}`,
  goBackFilesNote:
    "Alles wat sinds dit bericht in het project is veranderd, hoort erbij, ook als de agent het niet heeft gedaan.",
  goBackConfirm: "Teruggaan",
  duplicateHere: "Bewaren en dupliceren",
  duplicateHereNote:
    "“Bewaren en dupliceren” laat dit gesprek zoals het is en opent een ander gesprek dat vóór dit bericht stopt.",
  oneMoment: "Een ogenblik…",
  branchProblem: (reason) => {
    switch (reason) {
      case "busy":
        return "Dit kan zodra de agent klaar is.";
      case "no_point":
        return "De agent kan dit bericht niet met zekerheid terugvinden in zijn geheugen. Er is niets veranderd. Probeer het met een ander bericht.";
      case "untrusted":
        return "Je vertrouwt deze map niet meer. Verstuur een bericht om hem weer te vertrouwen.";
      case "no_rewind":
        return "Deze agent kan nog niet naar een bepaald bericht teruggaan. Je kunt het hele gesprek dupliceren via het menu in de lijst.";
      case "no_branch":
        return "Deze agent kan niet teruggaan en niet dupliceren.";
      case "apart":
        return "Een gesprek dat in een eigen kopie van het project werkt, kan nog niet worden gedupliceerd.";
      case "changed":
        return "Er is intussen een bestand veranderd. Er is niets gewijzigd. Probeer het opnieuw.";
      default:
        return reason;
    }
  },
  activity: ([first = "", ...rest]) =>
    rest.length === 0
      ? first
      : `${first}, en ${rest.length} ${rest.length === 1 ? "andere actie" : "andere acties"}`,
  missed: (count) => `${count} niet voltooid`,
  toolStatus: {
    pending: "wacht",
    in_progress: "bezig",
    completed: "klaar",
    failed: "niet voltooid",
    interrupted: "onderbroken",
  },

  permissionFrom: (agent) => `De subagent “${agent}” wacht op je beslissing`,
  permissionMore: (count) =>
    count === 1 ? "Er volgt nog 1 verzoek" : `Er volgen nog ${count} verzoeken`,
  asks: {
    run: "Deze opdracht uitvoeren?",
    change: (file: string) => `${file} wijzigen?`,
    changeMany: (count: number) => `${files(count)} wijzigen?`,
    create: (file: string) => `${file} maken?`,
    remove: (file?: string) => (file ? `${file} verwijderen?` : "Een bestand verwijderen?"),
    move: (file?: string) => (file ? `${file} verplaatsen?` : "Een bestand verplaatsen?"),
    read: (file?: string) => (file ? `${file} lezen?` : "Deze bestanden lezen?"),
    web: "Op het web kijken?",
    use: (name: string) => `${name} gebruiken?`,
    other: "Deze actie toestaan?",
  },
  showAll: (lines: number) => `Alles tonen (${lines} regels)`,
  approvePlan: "Dit plan goedkeuren?",
  siteTitle: (site, access) =>
    access === "read" ? `Mag de agent ${site} zien?` : `Mag de agent acties uitvoeren op ${site}?`,
  siteNote: {
    read: "De agent ziet de pagina’s van deze site zoals jij, ook je accounts als je er in de preview op bent aangemeld.",
    act: "De agent kan op deze site voor jou klikken en typen. Wachtwoorden en betaalkaarten blijven van jou.",
  },
  siteOnce: "In dit gesprek, 24 u",
  siteAlways: "Mag deze site altijd zien",
  allow: "Toestaan",
  reject: "Weigeren",

  replies: "Voorgestelde antwoorden",
  advised: "Aanbevolen",
  repliesKeys: "De eerste nemen, als er niets geschreven is",
  questionStep: (step, all) => `${step} van ${all}`,
  questionNext: "Volgende",
  questionBack: "Vorige vraag",
  questionTitle: "De agent heeft een vraag voor je",
  openPage: "Pagina openen",
  on: "Aan",
  off: "Uit",
  /** How many choices the agent wants. */
  howMany: (least: number, most: number | null) =>
    most === null ? `Minstens ${least}` : least === 0 ? `Hoogstens ${most}` : `${least} tot ${most}`,
  compacted: "Het gesprek is samengevat om ruimte te maken.",
  reply: "Antwoorden",
  skip: "Overslaan",

  project: "Project",
  projectReading: "Project lezen…",
  understand: "Dit project begrijpen",
  understandNamed: (name) => `${name} begrijpen`,
  understandAgain: "Deze pagina opnieuw maken",
  projectWhy: "Hier krijg je, op één pagina:",
  projectGets: [
    "waar het voor dient, in een paar zinnen",
    "een diagram van de onderdelen en hun verbanden, te verkennen tot in de code",
    "een voorbeeld, stap voor stap, van wat er gebeurt als je het gebruikt",
    "de opdrachten om het te installeren, te starten en te testen",
  ],
  projectEmpty: "Dit project is nog leeg. Zodra er bestanden zijn, valt er iets te begrijpen.",
  projectExplaining: "Deze pagina wordt vanzelf gevuld.",
  projectStopped: "De analyse is voor het einde gestopt.",
  runIt: "Openen in de terminal",
  runNote: "Schrijft deze opdracht in de terminal van Semper. Enter voert hem uit.",
  projectOutdated: "De mappen van het project zijn veranderd sinds deze analyse.",
  projectFollow: "Gesprek bekijken",
  projectNoStart: "Het project vermeldt geen opdracht.",
  projectExplainNote: (agent) => `Met ${agent}. Telt mee voor je verbruik.`,
  projectRequest:
    "Analyseer dit project om de pagina “Begrijpen” te vullen: waar het voor dient, een diagram van de architectuur, een voorbeeld dat stap voor stap laat zien wat er gebeurt als je het gebruikt, een diagram van de gegevens als het die in tabellen bewaart, en de opdrachten. Begin met project_parts, lees de code zonder iets uit te voeren of te wijzigen, en gebruik daarna project_explain. Als je deze tools niet hebt, zeg me dan dat ik een nieuw gesprek moet openen.",
  enterBlock: "Dit blok openen",
  enterBlockNote: "Of dubbelklik erop. Esc om eruit te gaan.",
  explainBlock: "Tonen wat erin zit",
  explainBlockAgain: "Opnieuw tekenen",
  blockExplaining: "Het diagram verschijnt vanzelf.",
  blockRequest: (title: string, block: string) =>
    `Toon de binnenkant van het blok “${title}” van de pagina “Begrijpen”. Begin met project_parts met block: "${block}", lees de bestanden ervan zonder iets uit te voeren of te wijzigen, en gebruik daarna project_detail met hetzelfde block. Als je deze tools niet hebt, zeg me dan dat ik een nieuw gesprek moet openen.`,
  projectBy: (agent, at) =>
    `Geanalyseerd door ${agent} op ${new Date(at).toLocaleDateString(locale, { day: "numeric", month: "long" })}`,
  stale: "te controleren",
  staleNote: "Deze regels zijn veranderd sinds de uitleg",
  projectFiles: (count, more) => `${more ? "Meer dan " : ""}${files(count)}`,
  languagesOther: "Overige",
  pulse: (count, last) => (count === 0 ? `Laatste commit: ${last}` : `${commits(count)} in 30 dagen, laatste: ${last}`),
  languageShare: (name, share) => `${name} ${share < 1 ? "< 1" : Math.round(share)}%`,
  licence: "Licentie",
  licenceNone: "Geen licentie",
  licenceNoneNote: "Geen licentie gevonden. Als deze code niet van jou is, vraag dan toestemming voordat je die hergebruikt.",
  licenceRead: "Lees de licentie voordat je deze code hergebruikt.",
  licenceWhat: {
    MIT: "Kortom: herbruikbaar, ook gewijzigd of verkocht, als je de oorspronkelijke vermelding behoudt.",
    ISC: "Kortom: herbruikbaar, ook gewijzigd of verkocht, als je de oorspronkelijke vermelding behoudt.",
    BSD: "Kortom: herbruikbaar, ook gewijzigd of verkocht, als je de oorspronkelijke vermelding behoudt.",
    Apache:
      "Kortom: herbruikbaar, ook gewijzigd of verkocht, als je de vermeldingen behoudt en je wijzigingen aangeeft.",
    MPL: "Kortom: herbruikbaar, maar de oorspronkelijke bestanden die je wijzigt, blijven open als je ze verspreidt.",
    AGPL: "Kortom: als je jouw versie verspreidt of online aanbiedt, moet de code open zijn onder dezelfde licentie.",
    LGPL: "Kortom: bruikbaar als bibliotheek; als je die wijzigt en verspreidt, blijven je wijzigingen open.",
    GPL: "Kortom: als je jouw versie verspreidt, moet de code open zijn onder dezelfde licentie.",
    Unlicense: "Kortom: zonder voorwaarden.",
  },
  projectMade: "Hoe het is opgebouwd",
  projectExport: "Deze pagina als bestand opslaan, voor iemand zonder Semper",
  projectWorks: "Hoe het werkt",
  projectKeeps: "Wat het bewaart",
  projectStart: "Opdrachten van het project",
  startIn: (folder) => `In ${folder}:`,
  widen: "Vergroten",
  narrow: "Verkleinen",
  filesChanged: (count) => `${files(count)} gewijzigd`,
  blockUses: "Gebruikt:",
  blockUsedBy: "Gebruikt door:",
  blockFiles: "Bestanden:",
  linkTold: "volgens de agent",
  artifacts: "Artifacts",
  allArtifacts: "Alle artifacts van het project",
  noArtifacts: "Nog niets. Vraag de agent om een pagina, een document of een afbeelding.",
  artifactKinds: { page: "Pagina", text: "Document", image: "Afbeelding" },
  versions: "Versies",
  version: (number) => `Versie ${number}`,
  backToVersion: "Terug naar deze versie",
  exportAs: "Exporteren",
  exportPdf: "PDF",
  exportPicture: "Afbeelding (PNG)",
  exportFile: (format: string) => `${format}-bestand`,
  exporting: "Bezig met exporteren…",
  exported: (name: string) => `Opgeslagen: ${name}`,
  pointAt: "De agent een element tonen",
  pointing: "Klik op wat je wilt veranderen. Esc om te annuleren.",
  pointedAt: (where: string) => `het element \`${where}\`:`,
  pageFailed: "De pagina heeft een fout:",
  fixWithAgent: "Herstellen met de agent",
  fixPage: "de pagina heeft een fout, herstel die.",
  draftKept: "Je hebt wijzigingen met de hand gemaakt.",
  fullScreen: "Volledig scherm",
  openElsewhere: "Buiten Semper openen",
  copyContent: "De inhoud kopiëren",
  olderVersion: "Oudere versie",
  newerVersion: "Nieuwere versie",
  whatChanged: "Wat er is veranderd",
  pageWidth: "Breedte van de pagina",
  pageWidths: { fit: "Passend", phone: "Telefoon", tablet: "Tablet", computer: "Computer" },
  keepVisual: "Bewaren",
  keepVisualHint: "Bij de artifacts van het project zetten en naast het gesprek openen",
  noVisual: "Dit beeld kan niet worden getoond.",
  artifactTalkAbout: (title, id) => `Over het artifact “${title}” (${id}): `,
  when: (at) =>
    new Date(at).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
  diagram: "Diagram",
  diagramOpen: "Openen",
  diagramLarger: "Inzoomen (Ctrl + muiswiel)",
  diagramSmaller: "Uitzoomen (Ctrl + muiswiel)",
  diagramWhole: "Alles zien",
  diagramWholeNote: "Het hele diagram zien. Sleep om te verplaatsen.",
  diagramHint: "Klik op een blok om te zien wat het doet en de code te bekijken.",
  diagramDeepHint:
    "Klik op een blok om te zien wat het doet en de code te bekijken. Dubbelklik op een gestapeld blok om het te openen.",
  diagramLost: "Deze regels zijn veranderd sinds het diagram. Open het bestand, of vraag om een nieuw diagram.",
  diagramNoCode: "Dit blok valt buiten de code van dit project.",
  diagramPlanned: "Nog niet geprogrammeerd",
  diagramNoneYet: "Dit deel is nog niet geprogrammeerd, of valt buiten de code van dit project.",
  diagramLinks: { main: "Hoofdroute", side: "Andere verbanden", wait: "Wacht op iemand" },
  diagramTalk: "Erover praten",
  diagramChanged: (count) => (count === 1 ? "1 blok gewijzigd" : `${count} blokken gewijzigd`),
  diagramStale: (count, steps) =>
    count === 1
      ? `1 ${steps ? "stap" : "blok"} te controleren: de code is veranderd`
      : `${count} ${steps ? "stappen" : "blokken"} te controleren: de code is veranderd`,
  tablesHint: "Klik op een tabel om te zien waar die voor dient, met de code. Een verband gaat van ∞ naar 1: meerdere rijen aan de ene kant, één aan de andere.",
  statesHint: "Klik op een toestand om te zien wat die betekent, met de code. Volle stip: het begin. Stip in een ring: het einde.",
  tableMore: (count) => (count === 1 ? "1 andere kolom" : `${count} andere kolommen`),
  exchangeStep: (number, title, from, to) =>
    from === to ? `${number}. ${title}, ${from}` : `${number}. ${title}, ${from} naar ${to}`,
  exchangeHint: "Klik op een stap om te zien wat er gebeurt en de code te bekijken.",
  exchangeNoCode: "Deze stap valt buiten de code van dit project.",
  exchangeAnswer: "Antwoord",
  exchangeAlways: "In alle gevallen",
  diagramTalkAbout: (block, diagram, source, steps) =>
    `Over ${steps ? "de stap" : "het blok"} “${block}” van het diagram “${diagram}”${source ? ` (${source.path}:${source.line})` : ""}: `,
  andMore: (count) => `en nog ${count}`,

  changes: "Wijzigingen",
  changesNote:
    "Alles wat in het project is veranderd, door de agent, zijn commando’s of jou. Bestanden die Git negeert en bestanden groter dan 10 MB staan er niet bij.",
  changedBlocks: (count) => `${count} ${count > 1 ? "blokken" : "blok"} geraakt in het diagram`,
  reviewed: "Bekeken",
  reviewNote: "Markeert dit bestand als bekeken en opent het volgende. Als het verandert, moet je het opnieuw bekijken.",
  reviewedOf: (read, all) => `${read} van ${all} bekeken`,
  unchanged: (count) => `${count} ongewijzigde ${count > 1 ? "regels" : "regel"}`,
  showLines: "Tonen",
  undoPart: "Dit stuk ongedaan maken",
  undoneLines: "1 stuk teruggezet zoals het was.",
  folderGone: "De map van dit gesprek bestaat niet meer.",
  noChanges: "Er zijn geen bestanden veranderd.",
  changesUnknown: "De staat van de map is nog niet bekend: die wordt bij elk bericht vastgelegd.",
  since: "Sinds",
  sinceWhat: { start: "Sinds het begin", message: "Laatste bericht" },
  changeKind: { added: "nieuw", deleted: "verwijderd" },
  undo: { added: "Dit bestand verwijderen", modified: "Ongedaan maken", deleted: "Dit bestand herstellen" },
  undoAll: "Alles ongedaan maken",
  undoAllConfirm: (files) => `Wijzigingen in ${files > 1 ? `${files} bestanden` : "dit bestand"} ongedaan maken`,
  undoLocked: "Dit kan zodra de agent klaar is",
  undone: (count) => `${files(count)} teruggezet zoals ${count === 1 ? "het was" : "ze waren"}.`,
  redo: "Wijzigingen terugzetten",
  restoreProblem: (reason) =>
    ({
      busy: "Er werkt een agent in deze map. Wacht tot die klaar is.",
      changed: "Een van deze bestanden is zojuist veranderd. De lijst is bijgewerkt: controleer hem en probeer het opnieuw.",
    })[reason] ?? reason,
  binary: "Dit bestand is geen tekst.",
  tooLong: "Er zijn te veel regels veranderd om ze hier te tonen.",
  onlyLineEnds: "Alleen de regeleinden zijn veranderd.",
  otherEdits: "Andere bewerkingen van de agent",
  otherEditsNote:
    "Buiten het project of genegeerd door Git: Semper kan ze niet ongedaan maken. Bewerkingen die al terug bij af zijn, staan hier ook.",

  terminal: "Terminal",
  newTerminal: "Nieuwe terminal",
  endTerminal: "Deze terminal beëindigen",
  findInTerminal: "Zoeken in de terminal",
  hide: "Verbergen",
  noTerminal: "Er is geen terminal open in dit gesprek.",
  quote: "Citeren in het bericht",

  preview: "Preview",
  address: "Adres",
  back: "Vorige pagina",
  reload: "Vernieuwen",
  openOutside: "Openen in de browser",
  startServer: "Starten",
  startingServer: "Starten…",
  stopServer: "Stoppen",
  serverRuns: "Lokale server draait",
  logs: "Logboek",
  loading: "Laden…",
  previewHint: "Start een server, of typ het adres van een site.",
  previewEmpty: "Typ het adres van een site, of vraag de agent om het project in de preview te starten.",
  blockedPage: (url) => `Hier niet geopend: ${url}`,
  newTab: "Nieuw tabblad",
  closeTab: "Tabblad sluiten",
  agentTab: "De agent werkt in dit tabblad",
  siteAccess: {
    none: "De agent ziet deze site niet",
    read: "De agent kan deze site zien",
    act: "De agent kan deze site zien en er acties uitvoeren",
  },
  takeBack: "Intrekken",
  clearCookies: "Overal afmelden",
  clearCookiesNote: "Wist de cookies en gegevens van alle sites die in de preview zijn geopend",
  previewProblem: (reason) =>
    reason === "changed"
      ? "Het commando van deze server is zojuist veranderd. Lees het opnieuw voordat je de server start."
      : reason.includes("only opens web pages") || reason.includes("invalid")
        ? "Dit is niet het adres van een site."
        : reason.includes("too many tabs")
          ? "Er zijn te veel tabbladen open. Sluit er een."
          : reason,

  files: "Bestanden",
  openFile: "Openen",
  showTree: "Mappen tonen",
  treeRight: "Mappen rechts",
  showIgnored: "Bestanden die Git negeert",
  wrapLines: "Lange regels afbreken",
  foldAll: "Alle mappen sluiten",
  copyPath: "Pad kopiëren",
  seeLook: "Voorbeeld",
  searchFile: "Bestand zoeken",
  reveal: "Tonen in Verkenner",
  openWith: (editor) => `Openen in ${editor}`,
  edit: "Bewerken",
  save: "Opslaan",
  discardEdit: "Verwerpen",
  discardTitle: "Je wijzigingen verwerpen?",
  discardText: (file) => `Wat je in ${file} hebt geschreven, gaat verloren.`,
  unsavedEdits: "Nog niet opgeslagen",
  locked: {
    outside: "Dit bestand staat niet in de map van het gesprek.",
    format:
      "Dit bestand is niet in UTF-8, of gebruikt verschillende regeleinden door elkaar. Als je het hier opslaat, raakt het beschadigd.",
  },
  fileChanged:
    "Dit bestand is veranderd terwijl je het bewerkte. Hier zie je wat jouw versie zou veranderen aan die op de schijf.",
  fileGone: "Dit bestand staat niet meer op de schijf. Jouw versie is er nog.",
  keepMine: "Mijn versie behouden",
  takeTheirs: "Die op de schijf gebruiken",
  notSaved: (reason) => `Het bestand is niet opgeslagen: ${reason}`,
  editorPhrases: {
    Find: "Zoeken",
    Replace: "Vervangen",
    next: "volgende",
    previous: "vorige",
    all: "alles",
    "match case": "hoofdlettergevoelig",
    regexp: "regex",
    "by word": "heel woord",
    replace: "vervangen",
    "replace all": "alles vervangen",
    close: "sluiten",
  },
  comment: "Je opmerking voor de agent",
  commentLine: (line) => `Opmerking bij regel ${line}`,
  addComment: "Aan het bericht toevoegen",
  commented: (path, line, removed, code, comment) =>
    `In \`${path}\`, regel ${line}${removed ? " (verwijderd)" : ""}:\n${code}\n${comment}`,
  notText: "Dit bestand is te groot, of is geen tekst.",
  notPlayed: "Semper kan dit bestand niet of niet helemaal afspelen.",
  openPlayer: "Openen in je speler",
  unreadable: (path) => `${path} kan niet worden gelezen.`,
  newFile: "nieuw",
  close: "Sluiten",
  copy: "Kopiëren",
  copied: "Gekopieerd",
  fullDate: (at) => new Date(at).toLocaleString(locale, { dateStyle: "full", timeStyle: "short" }),
  seeCode: "Code tonen",
  seeDrawing: "Tekening tonen",
  footnotes: "Voetnoten",
  footnoteBack: "Terug naar de tekst",
  framed: {
    note: "Opmerking",
    tip: "Tip",
    important: "Belangrijk",
    warning: "Waarschuwing",
    caution: "Gevaar",
  },

  handoverTitle: "Verdergaan met een andere agent",
  handoverText:
    "Die krijgt de tekst van dit gesprek en de lijst van uitgevoerde acties, en gaat dan verder in dezelfde map. Dit alles wordt naar de aanbieder van het model gestuurd. De agent begint in zijn eigen modus, die onder het berichtveld staat.",
  handoverGo: "Verdergaan",
  handoverOffer: "Verdergaan met een andere agent…",
  handoverProblem: (reason) =>
    reason === "busy" ? "Er is nog een agent of commando bezig. Wacht tot het klaar is, of stop het." : reason,
  goOn: "Ga verder waar het is gestopt.",

  endedWhy: {
    max_tokens: "Het antwoord heeft de maximale lengte bereikt. Schrijf ‘ga door’ om de rest te krijgen.",
    max_turn_requests: "De agent heeft het maximale aantal stappen bereikt. Schrijf ‘ga door’ om hem verder te laten gaan.",
    refusal: "Het model weigerde dit bericht te beantwoorden.",
    cancelled: "De agent is voor het einde gestopt.",
  },
  tooManyFiles: "hij bevat te veel bestanden.",
  /** The same. */
  noGit: "daarvoor is Git nodig, gratis op git-scm.com. Start Semper daarna opnieuw.",
  notice: (code, text) => {
    switch (code) {
      case "stopped":
        return "Gestopt. De agent en al zijn commando’s zijn gesloten; met je volgende bericht gaat het gesprek verder.";
      case "context_lost":
        return "De agent heeft zijn geheugen van dit gesprek niet teruggevonden: hij begint opnieuw met de tekst van jullie berichten.";
      case "copy_again":
        return `De kopie van dit gesprek en de bijbehorende branch bestonden niet meer. Semper heeft ze opnieuw gemaakt vanaf ${text}. Wat in geen enkele commit zat, kon niet worden teruggehaald.`;
      case "one_folder":
        return "Deze agent kan maar in één map werken: hij krijgt de andere mappen van het project niet.";
      case "servers_missing":
        return `Servers die de agent niet krijgt, omdat ze niet werken: ${text}. Test ze in Instellingen, pagina Tools.`;
      case "mode":
        return `De agent is overgeschakeld naar de modus “${text}”.`;
      case "work":
        return `Dit commando kon niet worden gestopt: ${text}`;
      case "setting":
        return `Deze instelling is niet toegepast: ${text}`;
      case "untracked":
        return `De wijzigingen in deze map kunnen niet worden gevolgd of ongedaan gemaakt: ${text}`;
      case "restored_lines":
        return `Een stuk teruggezet zoals het was: ${text}.`;
      case "restored":
      case "redone": {
        const names = text.split("\n");
        const what = names.length <= 3 ? names.join(", ") : `${names.length} bestanden`;
        return code === "redone" ? `Wijzigingen opnieuw toegepast: ${what}.` : `Teruggezet zoals eerst: ${what}.`;
      }
      case "ended":
        return `De agent is onderbroken (${text}).`;
      case "quota":
        return `Limiet van het account bereikt: ${text}`;
      case "handover":
        return `${text} neemt het over. Met je volgende bericht krijgt deze agent de tekst van het gesprek.`;
      case "signed_out":
        return `Meld je aan bij de agent en stuur je bericht opnieuw.${text && `\n${text}`}`;
      case "compacted":
        return "Het gesprek is samengevat om ruimte te maken.";
      case "not_compacted":
        return `De agent kon het gesprek niet samenvatten.${text && `\n${text}`}`;
      case "failed":
        return `De agent kon niet verdergaan: ${text}`;
      default:
        return text;
    }
  },
};
