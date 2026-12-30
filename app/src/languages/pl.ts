import type { Texts } from "../strings";
import { ago, region } from "./region";

const locale = region("pl");
const rules = new Intl.PluralRules("pl");
/** "1 plik", "3 pliki", "5 plików": the word alone. */
const plural = (count: number, one: string, few: string, many: string) => {
  const rule = rules.select(count);
  return rule === "one" ? one : rule === "few" ? few : many;
};
/** The same, after its number. */
const counted = (count: number, one: string, few: string, many: string) =>
  `${count.toLocaleString(locale)} ${plural(count, one, few, many)}`;
/** The case that follows "on", which the date of the system does not have. */
const DAYS = ["w niedzielę", "w poniedziałek", "we wtorek", "w środę", "w czwartek", "w piątek", "w sobotę"];
/** The day only when it is not today or tonight. */
const at = (date: Date) => {
  const near = date.getTime() - Date.now() < 20 * 60 * 60 * 1000;
  const time = date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const day = date.toLocaleDateString(locale, { day: "numeric", month: "long" });
  return `${near ? "" : `${DAYS[date.getDay()]} ${day} `}o ${time}`;
};
const files = (count: number) => counted(count, "plik", "pliki", "plików");

export const pl: Texts = {
  newConversation: "Nowa rozmowa",
  newInFolder: (folder) => `Nowa rozmowa w projekcie ${folder}`,
  newLoose: "Nowa rozmowa bez projektu",
  noProject: "Bez projektu",
  noProjectNote: "Żeby porozmawiać. Później możesz zamienić to w projekt.",
  makeProject: "Zamień w projekt",
  makeProjectNote: "Folder i rozmowa pozostaną bez zmian.",
  projects: "Projekty",
  showMore: (count) => `Pokaż jeszcze ${count}`,
  showLess: "Pokaż mniej",
  asksQuestion: "Agent ma do ciebie pytanie",
  seeChanges: "Zobacz zmiany",
  withValue: (name, value) => `${name}: ${value}`,
  archives: "Archiwum",
  archivesNote: "Odłożone rozmowy. Możesz je otworzyć, przywrócić na listę lub usunąć.",
  archivesEmpty: "Nic tu nie ma. Aby odłożyć rozmowę, wybierz „Archiwizuj” w jej menu.",
  usage: "Zużycie",
  usageTitle: "Zużycie agentów",
  spentToday: "Dzisiaj",
  usageNone: "Brak danych. Pojawią się, gdy agent będzie pracować, o ile je podaje.",
  usageAgain: "Zaczął się nowy okres. Dane pojawią się, gdy agent będzie pracować.",
  usageTold: (name, ago) => `Według ${name}, ${ago}`,
  usageCost: (name) => `Według agenta ${name}, za to, co robisz tutaj. Rozstrzyga rachunek na twoim koncie.`,
  usageCosts: "Według twoich agentów, za to, co robisz tutaj. Rozstrzyga rachunek na twoim koncie.",
  usageOthers: (count) => `+ jeszcze ${count}`,
  usageAccount: "Zobacz moje konto",
  usageShow: "Pokazuj",
  usageShown: { today: "Jeśli był dziś używany", always: "Zawsze", never: "Nigdy" },
  library: "Biblioteka",
  libraryNote: "Strony, dokumenty i obrazy utworzone przez twoich agentów we wszystkich projektach.",
  libraryEmpty: "Na razie pusto. Poproś agenta o stronę, dokument lub obraz: znajdziesz je tutaj.",
  everyKind: "Wszystko",
  panelButtons: "Panele",
  /** In a narrow list: the unit is enough. */
  short: (time) => {
    const minutes = Math.floor(time / 60_000);
    if (minutes < 1) return "teraz";
    if (minutes < 60) return `${minutes} min`;
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h`;
    return `${Math.floor(minutes / 60 / 24)} d`;
  },
  conversations: "Rozmowy",
  chooseFolder: "Wybierz folder",
  home: "Strona główna",
  homeTitle: "Co chcesz zrobić?",
  welcomeTitle: "Witaj w Semper",
  welcomeNote: "Twoi agenci do kodu w jednym miejscu. Każdy to program swojego twórcy, z własnym kontem.",
  welcomeStart: "Od czego zaczynamy?",
  welcomeAgent: "Którego agenta chcesz połączyć?",
  welcomeInstall: "Teraz go zainstaluj.",
  connectAgent: "Połącz",
  everyAgent: "Zobacz wszystkich agentów",
  welcomeNode: "Najpierw Node.js. Agenci go potrzebują.",
  install: "Zainstaluj",
  installNote: "„Zainstaluj” uruchamia to polecenie tutaj, w terminalu. Jeśli o coś zapyta, odpowiedz tam. Semper sam zauważy, kiedy się skończy.",
  signInOnce: "Zainstalowano. Zaloguj się raz, w terminalu.",
  installedElsewhere: "Już zainstalowany gdzie indziej?",
  homeAsking: "Czeka na ciebie",
  homeNow: "Teraz",
  homeCalm: "Wszystko przeczytane. Nic na ciebie nie czeka.",
  homeWaits: (n) => `${counted(n, "agent", "agenci", "agentów")} ${plural(n, "czeka", "czekają", "czeka")} na ciebie`,
  homeWorks: (n) => `${counted(n, "agent", "agenci", "agentów")} ${plural(n, "pracuje", "pracują", "pracuje")}`,
  homeToRead: (n) => `${counted(n, "odpowiedź", "odpowiedzi", "odpowiedzi")} do przeczytania`,
  markAllRead: "Oznacz wszystko jako przeczytane",
  draftOf: (words) => `Szkic: ${words}`,
  homeProjects: "Wróć do pracy",
  compareWith: (name) => `Porównaj z ${name}`,
  compareSee: "Zobacz porównanie",
  compareNote: "Agent czyta oba projekty, niczego nie zmieniając. Wlicza się do twojego zużycia.",
  compareNamed: (mine, theirs) => `${mine} i ${theirs}`,
  compareRequest: (mine, theirs) =>
    `Porównaj „${mine}”, projekt tej rozmowy, z „${theirs}”. Przeczytaj oba, niczego nie uruchamiając ani nie zmieniając. Powiedz mi, co mają wspólnego, co je naprawdę różni, a przede wszystkim co warto przenieść z „${theirs}” do „${mine}” i gdzie. Podaj pliki i wiersze, z nazwą projektu na początku każdej ścieżki. Jeśli nic nie jest tego warte, powiedz to.`,
  projectHere: "Projekt tej rozmowy",
  filesOfOther: (name) => `Pliki projektu ${name}, nie tej rozmowy.`,
  filesBack: (name) => `Wróć do ${name}`,
  projectChoice: "Projekt",
  starting: "Przygotowywanie…",
  ago: (at) => (Date.now() - at < 60_000 ? "przed chwilą" : ago(locale, at)),
  lasting: (minutes) =>
    minutes < 1 ? "przed chwilą" : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`,
  stepsDone: (done, all) => `${done} z ${all}`,
  fileCount: files,
  addProject: "Dodaj projekt",
  fromFolder: "Otwórz projekt",
  fromFolderNote: "Folder, który masz już na komputerze.",
  fromAddress: "Pobierz projekt",
  fromAddressNote: "Z GitHuba lub innego adresu.",
  newProject: "Utwórz projekt",
  newProjectNote: "Nowy folder, który agent wypełnia razem z tobą.",
  justTalk: "Tylko porozmawiaj",
  justTalkNote: "Bez projektu. Możesz go utworzyć później.",
  projectAddress: "Adres projektu",
  projectName: "Nazwa projektu",
  createProject: "Utwórz projekt",
  putIn: "Umieść w",
  change: "Zmień",
  stepBack: "Wstecz",
  download: "Pobierz",
  downloading: "Pobieranie…",
  stopDownload: "Zatrzymaj",
  whereToWork: "Gdzie pracować",
  inFolder: "W folderze",
  inFolderNote: "Zmiany trafiają prosto do projektu.",
  inCopy: "W osobnej kopii",
  noGitNote: "Ten folder nie ma jeszcze historii Git: brak gałęzi i osobnej kopii.",
  branch: "Gałąź projektu",
  findBranch: "Znajdź lub utwórz gałąź",
  copyBranch: "Kopiuj nazwę gałęzi",
  newBranch: (name) => `Utwórz gałąź ${name}`,
  branchElsewhere: "Ta gałąź jest już otwarta w innym folderze, na przykład w osobnej kopii.",
  newBranchFrom: (from) => `Od ${from}, razem z bieżącymi zmianami`,
  copyFrom: "Kopia z gałęzi",
  folderWhere: (branch, folder) => `Folder projektu, na gałęzi ${branch}\n${folder}`,
  branchMoved: (was, now) => `Ta rozmowa toczyła się na gałęzi ${was}. Projekt jest teraz na gałęzi ${now}.`,
  backToBranch: (was) => `Wróć na ${was}`,
  switchProblem: (name, reason) => {
    if (reason === "busy") return "W tym projekcie pracuje agent. Gałąź można zmienić, gdy skończy.";
    if (reason === "changes")
      return `Niezapisane w commicie zmiany nie pozwalają przejść na ${name}. Nic się nie zmieniło. Zrób commit i spróbuj ponownie.`;
    if (reason === "exists") return `Gałąź ${name} już istnieje, tutaj lub online.`;
    if (reason === "bad_name")
      return `Git nie przyjmuje ${name} jako nazwy gałęzi. Spróbuj użyć liter, cyfr i łączników.`;
    if (reason === "untrusted") return "Ten folder nie jest jeszcze zaufany.";
    return `Nie udało się przejść na ${name}: ${reason}`;
  },
  projectProblem: (reason) => {
    if (reason === "bad_address")
      return "To nie jest adres repozytorium. Przykład: https://github.com/autor/projekt";
    if (reason === "in_use") return "Jakiś program nadal używa tego repozytorium. Zamknij go i spróbuj ponownie.";
    if (reason === "exists") return "W tym miejscu jest już folder o tej nazwie.";
    if (reason === "bad_name") return "Windows nie przyjmuje takiej nazwy folderu.";
    if (reason === "too_long") return "Pobieranie trwało zbyt długo i zostało zatrzymane.";
    if (/not found|could not read Username|terminal prompts disabled|Authentication|Could not read from remote/i.test(reason))
      return "To repozytorium nie istnieje albo nie masz do niego dostępu.";
    if (/Could not resolve host|Failed to connect|timed out/i.test(reason))
      return "Witryna nie odpowiada. Sprawdź połączenie.";
    return `Nie udało się dodać projektu: ${reason}`;
  },
  noAgent: "Najpierw połącz agenta.",

  search: "Szukaj",
  find: "Szukaj",
  findHint: "Rozmowa, plik, polecenie…",
  findGroups: {
    conversations: "Rozmowy",
    files: "Pliki",
    commands: "Polecenia",
    projects: "Nowa rozmowa w projekcie",
    said: "W wiadomościach",
  },
  showPanel: (panel: string) => `Pokaż: ${panel}`,
  hidePanel: (panel: string) => `Ukryj: ${panel}`,
  settingsPage: (page: string) => `Ustawienia: ${page}`,
  shrinkWindow: "Minimalizuj",
  enlargeWindow: "Maksymalizuj",
  restoreWindow: "Przywróć",
  closeWindow: "Zamknij okno",
  nothingFound: "Brak wyników.",
  actions: "Akcje",
  rename: "Zmień nazwę",
  pin: "Przypnij",
  unpin: "Odepnij",
  pinned: "Przypięte",
  dropToPin: "Upuść tutaj, aby przypiąć",
  arrangeList: "Uporządkuj listę",
  listBy: "Grupuj",
  listGroupings: { project: "Według projektu", date: "Według daty", none: "Bez grup" },
  listSort: "Sortuj",
  projectOptions: "Opcje projektu",
  elsewhere: "Wznów rozmowę z agentem…",
  elsewhereIn: (project: string) => `Rozmowy poza Semperem, ${project}`,
  elsewhereNote: "Rozmowy z agentami w tym projekcie, prowadzone poza Semperem. Kliknij jedną, żeby kontynuować tutaj.",
  elsewhereTaking: "Pobieranie rozmowy…",
  elsewhereLooking: "Agenci szukają…",
  /** Agents that do not tell. */
  elsewhereSilent: (names: string[]) =>
    names.length === 1 ? `${new Intl.ListFormat(locale).format(names)} nie podaje listy swoich rozmów.` : `${new Intl.ListFormat(locale).format(names)} nie podają listy swoich rozmów.`,
  projectColour: "Kolor projektu",
  projectColours: ["Niebieski", "Pomarańczowy", "Zielony", "Różowy", "Żółty", "Turkusowy", "Czerwony", "Limonkowy", "Indygo", "Błękitny"],
  listSorts: { recent: "Od najnowszych", name: "Według nazwy" },
  ages: {
    today: "Dzisiaj",
    yesterday: "Wczoraj",
    week: "Ostatnie 7 dni",
    month: "Ostatnie 30 dni",
    older: "Starsze",
  },
  group: "Grupuj…",
  groupTitle: "Dodaj do grupy",
  newGroup: "Nazwa nowej grupy",
  createGroup: "Utwórz grupę",
  ungroup: "Usuń z grupy",
  archive: "Archiwizuj",
  unarchive: "Przywróć z archiwum",
  archiveChildren: "Archiwizuj rozmowy otwarte stąd…",
  archiveTitle: "Zarchiwizować te rozmowy?",
  archiveText: "Znajdziesz je w archiwum.",
  archiveWorking: "Jeszcze pracuje: archiwizacja ją zatrzyma.",
  archiveFate: {
    none: "Bez osobnej kopii: pliki się nie zmienią.",
    over: "Wszystko jest już w projekcie: osobna kopia zostanie usunięta.",
    branch: "Części commitów nie ma w projekcie: jej kopia zostanie usunięta, a gałąź zostanie.",
    kept: "Część pracy nie jest zapisana w Git: jej kopia zostanie na dysku.",
    unknown: "Nie udało się sprawdzić stanu jej kopii: zostanie, jeśli część pracy nie jest zapisana w Git.",
  },
  delete: "Usuń",
  apartMaking: "Kopiowanie…",
  apartNote: (starts) => {
    const copied = starts.filter(({ branch }) => branch);
    const real = starts.filter(({ branch }) => !branch).map(({ name }) => name);
    const from =
      starts.length === 1
        ? `Punktem wyjścia jest ostatni commit gałęzi ${copied[0]?.branch}:`
        : `Punktem wyjścia jest ostatni commit każdego folderu, ${copied.map(({ name, branch }) => `${name} (${branch})`).join(", ")}:`;
    return [
      `Praca w kopii projektu, na osobnej gałęzi Git, bez ruszania ${starts.length === 1 ? "folderu" : "folderów"}.`,
      from,
      "zmian spoza commitów w niej nie ma.",
      real.length > 0 && `Bez commita Git nie ma kopii: agent pracuje bezpośrednio w ${real.join(", ")}.`,
    ]
      .filter(Boolean)
      .join(" ");
  },
  notCopied: (folder) => `To nie kopia: agent pracuje bezpośrednio w tym folderze\n${folder}`,
  apartWhere: (branch, folder) => `Osobna kopia, gałąź ${branch}\n${folder}`,
  unsavedWork: ({ files, commits }) =>
    [
      files === 1 && "1 zmieniony plik nie jest w żadnym commicie.",
      files > 1 &&
        `${counted(files, "zmieniony plik", "zmienione pliki", "zmienionych plików")} nie ${plural(files, "jest", "są", "jest")} w żadnym commicie.`,
      commits && "Niektóre commity mogą nie należeć do żadnej gałęzi.",
    ]
      .filter(Boolean)
      .join(" ") + " Ta praca przepadnie razem z osobną kopią.",
  copyUnknown: "Nie udało się sprawdzić stanu osobnej kopii. Praca w niej może przepaść.",
  merge: "Przenieś do projektu",
  merging: "W toku…",
  mergeReading: "Porównywanie z projektem…",
  mergeText: (commits, count, into) =>
    `${counted(commits, "commit", "commity", "commitów")} do dodania do gałęzi ${into} projektu. ${
      count === 0 ? "Żaden plik się nie zmieni" : `${plural(count, "Zmieni", "Zmienią", "Zmieni")} się ${files(count)}`
    }.`,
  mergeStarted: (from, into) =>
    `Kopia powstała z gałęzi ${from}, a projekt jest na ${into}: commity z ${from} też zostaną dodane.`,
  mergeNothing: (into) => `Brak nowych commitów do dodania do gałęzi ${into} projektu.`,
  mergeNothingAnywhere: "Brak nowych commitów do dodania do projektu.",
  mergeTogether: "Wszystko jest przenoszone razem: jeśli z jednym folderem się nie uda, pozostałe wrócą do poprzedniego stanu.",
  mergeStuck: "Wszystko jest przenoszone razem: najpierw usuń to, co blokuje.",
  mergeUncommitted: (files) =>
    files > 1
      ? `${counted(files, "zmieniony plik", "zmienione pliki", "zmienionych plików")} nie ${plural(files, "jest", "są", "jest")} w żadnym commicie i nie ${plural(files, "zostanie przeniesiony", "zostaną przeniesione", "zostanie przeniesionych")}.`
      : "1 zmieniony plik nie jest w żadnym commicie i nie zostanie przeniesiony.",
  mergeConflicts: (into) =>
    `Te pliki zmieniły się po obu stronach: w kopii i na gałęzi ${into}. Niczego nie przeniesiono. Agent może rozwiązać ten konflikt w swojej kopii.`,
  mergeBlocked:
    "W twoim projekcie te pliki mają zmiany, których nie ma w żadnym commicie. Najpierw zrób commit albo je cofnij, żeby ich nie stracić.",
  mergeMoved: "W projekcie lub kopii właśnie coś się zmieniło. Oto nowe porównanie.",
  merged: (into) => `Gotowe: praca jest na gałęzi ${into} projektu.`,
  mergeOver: "Wszystko jest w projekcie. Archiwizacja odkłada tę rozmowę i usuwa jej kopię. Znajdziesz ją w archiwum.",
  askAgent: "Przygotuj prośbę do agenta",
  askCommit: "Zapisz swoją pracę w commicie.",
  askCommits: "Zapisz swoją pracę w commicie, w każdym folderze, w którym są twoje zmiany.",
  askConflicts: (into, folder) =>
    `${folder ? `W folderze ${folder} scal` : "Scal"} gałąź ${into} ze swoją, tutaj, w swojej kopii, i rozwiąż konflikty, zachowując pracę z obu stron. Potem zrób commit.`,
  deleteAll: "Usuń razem z tą pracą",
  deleteTitle: "Usunąć tę rozmowę?",
  deleteText: (title, both) =>
    both
      ? `Rozmowa „${title}” zniknie na zawsze z Semper i u agenta. Twoje pliki się nie zmienią.`
      : `Rozmowa „${title}” zniknie z Semper na zawsze. Twoje pliki się nie zmienią. Ten agent nie potrafi usuwać: zachowa swoją kopię rozmowy.`,
  deleteLoose: (folder) => `Jeśli agent utworzył pliki, zostaną w ${folder}.`,
  deleteAsides: (count) =>
    count > 1
      ? `${plural(count, "Zniknie", "Znikną", "Zniknie")} też ${counted(count, "pytanie", "pytania", "pytań")} na boku.`
      : "Zniknie też pytanie na boku.",
  askApart: "Pytanie na boku",
  quoteWords: "Cytuj",
  newAside: "Nowe pytanie",
  asideNote:
    "Zadaj pytanie, nie przerywając rozmowy. Agent wie, co w niej padło.",
  asideHint: "Zadaj pytanie",
  takeAside: "Dodaj do rozmowy",
  fromAside: (question, answer) =>
    `Oto, co wyjaśniło pytanie na boku.\n\nPytanie: ${question}\n\nOdpowiedź: ${answer}`,
  family: (asides, copies) =>
    [
      asides > 0 && counted(asides, "pytanie", "pytania", "pytań"),
      copies > 0 && counted(copies, "kopia", "kopie", "kopii"),
    ]
      .filter(Boolean)
      .join(", "),
  signal: {
    asking: "Agent czeka na twoją decyzję",
    running: "Agent pracuje",
    unread: "Zakończone, jeszcze nieprzeczytane",
  },
  news: {
    asking: "Agent czeka na twoją decyzję.",
    finished: "Agent skończył.",
    failed: "Agent się zatrzymał.",
  },

  panels: {
    conversations: "Rozmowy",
    project: "Poznaj",
    files: "Pliki",
    changes: "Zmiany",
    preview: "Podgląd",
    artifacts: "Artefakty",
    diagram: "Diagram",
    aside: "Pytanie na boku",
    terminal: "Terminal",
    beside: "Rozmowa obok",
  },
  conversation: "Rozmowa",
  moveTo: {
    left: "Po lewej",
    right: "Po prawej",
    bottom: "Pod rozmową",
    float: "Na wierzchu",
    window: "W osobnym oknie",
  },
  panelHint: "kliknij prawym przyciskiem, aby wybrać miejsce",
  /** Read aloud by screen readers. */
  said: {
    open: (panel: string) => `${panel}: otwarto`,
    close: (panel: string) => `${panel}: zamknięto`,
    maximize: (panel: string) => `${panel}: powiększono`,
    restore: (panel: string) => `${panel}: przywrócono rozmiar`,
    float: (panel: string) => `${panel}: na wierzchu`,
    dock: (panel: string) => `${panel}: z powrotem na miejscu`,
    popout: (panel: string) => `${panel}: w osobnym oknie`,
  },
  nothingHere: "Na razie nie ma nic do pokazania.",
  zoom: "Rozmiar widoku",
  zoomLabel: "Cały widok",
  zoomNote: "Powiększa lub pomniejsza cały Semper, nie tylko teksty. Także za pomocą Ctrl i kółka myszy.",
  widthLabel: "Szerokość rozmowy",
  widthNote: "Największa szerokość jej tekstu. W małym oknie wszystkie trzy są takie same.",
  widths: { narrow: "Wąska", medium: "Średnia", wide: "Szeroka" },
  zoomIn: "Powiększ widok",
  zoomOut: "Pomniejsz widok",
  zoomUsual: "Zwykły rozmiar widoku",
  zoomReset: "Resetuj",
  panelPlaces: "Panele",
  panelPlacesLabel: "Ich miejsce",
  panelPlacesNote: "Przeciągnij panel za nazwę tam, gdzie chcesz. Tam pozostanie.",
  resetLayout: "Przywróć układ początkowy",
  waiting: (count) =>
    count > 1 ? `${counted(count, "agent czeka", "agenci czekają", "agentów czeka")} na ciebie` : "Agent czeka na ciebie",
  shortcuts: "Skróty klawiszowe",
  escape: "Esc",
  backquote: "`",
  control: "Ctrl",
  shift: "Shift",
  keyGroups: { talks: "Rozmowy", agent: "Agent", panels: "Panele", display: "Wygląd i ustawienia" },
  keysNote: "Kliknij skrót, a potem naciśnij wybrane klawisze. Backspace usuwa skrót, Esc anuluje.",
  keysPress: "Naciśnij klawisze…",
  keysNone: "Brak",
  keysUsual: "Przywróć domyślny",
  keysReset: "Przywróć wszystkie domyślne",
  keysTaken: (label) => `Te klawisze miała akcja „${label}”: teraz nie ma skrótu.`,
  keysKept: (keys) => `${keys} służy już systemowi Windows lub do pisania. Wybierz inne klawisze.`,
  findHere: "Szukaj w rozmowie",
  foundAt: (at, all) => (all === 0 ? "Brak wyników" : `${at} z ${all}`),
  foundBefore: "Poprzedni wynik",
  foundAfter: "Następny wynik",
  nextWaiting: "Następna rozmowa, która czeka na ciebie",
  nextConversation: "Następna rozmowa",
  previousConversation: "Poprzednia rozmowa",
  chooseMode: "Wybierz tryb",
  chooseModel: "Wybierz model",
  chooseEffort: "Wybierz wysiłek",

  plan: "Plan",
  planDone: "Gotowe",
  context: (used, size) => `${used.toLocaleString(locale)} z ${size.toLocaleString(locale)} tokenów`,
  contextTitle: "Miejsce w rozmowie i limity",
  memory: "Miejsce w rozmowie",
  cost: "Koszt rozmowy",
  price: ({ amount, currency }) =>
    amount < 0.01
      ? `< ${(0.01).toLocaleString(locale, { style: "currency", currency })}`
      : amount.toLocaleString(locale, { style: "currency", currency }),
  limits: "Limity subskrypcji",
  tight: (percent) =>
    percent === null || percent >= 100 ? "Limit osiągnięty" : `${Math.round(percent)}% limitu`,
  period: { PT5H: "W ciągu 5 godzin", P7D: "W ciągu 7 dni" },
  resets: (date) => `Odnowi się ${at(date)}`,

  settings: "Ustawienia",
  settingsPages: {
    general: "Ogólne",
    appearance: "Wygląd",
    keys: "Skróty",
    memory: "Pamięć",
    skills: "Skille",
    tools: "Narzędzia",
    agents: "Agenci",
    security: "Uprawnienia",
  },
  forAgents: "Twoi agenci",
  interfaceLanguage: "Język interfejsu",
  interfaceLanguageNote: "Tylko dla Semper. Agenci zachowują swój.",
  talks: "Rozmowy",
  viewShown: "Widok pracy agenta",
  sendWith: "Wysyłaj wiadomość klawiszem",
  sendKeys: { enter: "Enter", ctrl: "Ctrl+Enter" },
  sendNotes: { enter: "Shift+Enter zaczyna nowy wiersz.", ctrl: "Enter zaczyna nowy wiersz." },
  computer: "Komputer",
  shell: "Program terminali",
  shellNote: "Dla terminali, które otwierasz. Agenci mają własne.",
  shellAuto: (name) => (name ? `Automatycznie (${name})` : "Automatycznie"),
  commandPrompt: "Wiersz polecenia",
  systemLanguage: "Taki jak w Windows",
  memoryNote:
    "To, co twoi agenci pamiętają między rozmowami: oni proponują, ty decydujesz. Przydatne notatki trafiają do dostawcy modelu: nie wpisuj w nich haseł ani kluczy.",
  searchNotes: "Szukaj w pamięci",
  newNote: "Nowa notatka",
  noNotes: "Na razie pusto. Napisz notatkę albo powiedz agentowi „zapamiętaj, że…”.",
  noNoteFound: "Żadna notatka nie zawiera tych słów.",
  noteTitle: "Najważniejsze w jednym wierszu",
  noteText: "Szczegóły i powód",
  noteScope: "Dla",
  everyProject: "Wszystkie projekty",
  deleteNote: "Usuń",
  deleteNoteConfirm: "Usuń na dobre",
  whoRemembers: "Agenci, którzy korzystają z pamięci",
  childTitle: "Agent chce otworzyć inną rozmowę",
  childName: "Tytuł",
  childBrief: "Jej zadanie",
  childNote: (apart) =>
    `Toczy się sama, a jej wynik wraca tutaj. ${apart ? "Kopia zaczyna się od ostatniego commita: tego, czego w nim jeszcze nie ma, zabraknie." : "Obaj agenci będą pracować na tych samych plikach."}`,
  byAgent: "Napisane przez agenta z innej rozmowy",
  byAgentOf: (title) => `Napisane przez agenta z rozmowy „${title}”`,
  childOpen: "Otwórz",
  childHere: "Zrób to tutaj",
  childOpened: "Rozmowa otwarta stąd",
  childReport: "Odpowiedź",
  childCut: "Przerwana przed końcem",
  childSilent: "Agent nic nie powiedział.",
  childGone: "Rozmowa usunięta",
  childFrom: (title) => `Otwarta z „${title}”`,
  childrenOf: (title) => `Otwarte z „${title}”`,
  letterTitle: "Agent chce napisać do innej rozmowy",
  letterTo: "Do",
  letterChoose: "Wybierz rozmowę",
  letterText: "Wiadomość",
  letterNamed: (name) => `Agent podał nazwę „${name}”.`,
  letterNote: (agent) =>
    `${agent} otrzyma tę wiadomość, a odpowiedź wróci tutaj. Potem mogą pisać do siebie bez ponownego pytania, najwyżej 3 wiadomości, zanim znów tu napiszesz.`,
  letterSent: "Wiadomość wysłana",
  keepTitle: "Agent chce to zapamiętać",
  keepNote: "Możesz to poprawić przed zachowaniem. Potem skorzystają z tego wszyscy twoi agenci.",
  keep: "Zachowaj",
  replaces: "Zastępuje:",
  noteProblem: (reason) => {
    switch (reason) {
      case "note_exists":
        return "Inna notatka ma już ten tytuł. Zmień tytuł albo edytuj tamtą notatkę.";
      case "note_empty":
        return "Potrzebny jest tytuł i tekst.";
      case "note_long":
        return "To za długie na notatkę. Zostaw jeden fakt albo zrób kilka notatek.";
      default:
        return reason;
    }
  },
  skillsNote:
    "Skill to zestaw instrukcji do określonego rodzaju zadań. Dodany tutaj, służy wszystkim twoim agentom od ich następnego uruchomienia.",
  addSkill: "Dodaj z folderu",
  noSkills:
    "Na razie pusto. Znajdź skill w internecie albo wybierz folder, w którym jest plik SKILL.md.",
  skillsFound: "Znalezione",
  rowsOn: "Włączone",
  rowsOff: "Wyłączone",
  searchSkill: "Szukaj skilla",
  readSkill: "Czytaj",
  readAgain: "Już dodany, przeczytaj ponownie",
  acceptSkill: "Dodaj",
  replaceSkill: "Zastąp mój",
  deleteSkill: "Usuń",
  deleteSkillConfirm: "Usuń na dobre",
  backToList: "Wstecz",
  skillFiles: (count) => counted(count, "inny plik", "inne pliki", "innych plików"),
  skillAsks: "Oprócz tekstu ten skill ustawia poniższe. Agent może to wykonać bez pytania:",
  findSkill: "Znajdź skill",
  findSkillNote: "Wybierz skill na skills.sh, a potem wklej tu jego link. Linki do GitHuba też działają. Przeczytaj go przed dodaniem: każdy może tam publikować.",
  openSkillSite: "Otwórz skills.sh",
  skillLink: "Link do skilla",
  skillProblem: (reason) => {
    if (reason.startsWith("no_skill"))
      return "Nie ma tu skilla. Potrzebny jest plik SKILL.md, który zaczyna się od nazwy i opisu.";
    if (reason.startsWith("skill_big"))
      return "Ten skill jest za duży: najwyżej 2000 plików i 100 MB.";
    if (reason.startsWith("skill_busy"))
      return "Jakiś program używa tego skilla. Zamknij agenta, który z niego korzysta, i spróbuj ponownie.";
    return reason;
  },
  inAgents: "Już w twoich agentach",
  inAgentsNote:
    "Zainstalowano je tylko w jednym agencie. Dodaj je tutaj, aby dać je wszystkim: agent zachowa swoje.",
  addAll: "Dodaj wszystkie",
  connectorsNote:
    "Serwer MCP daje twoim agentom narzędzia: przeszukiwanie notatek, odczyt bazy danych… Dodany tutaj, służy im wszystkim od następnego uruchomienia. Serwer lokalny działa z twoimi uprawnieniami: dodawaj tylko te, które znasz.",
  addConnector: "Dodaj serwer",
  offersTitle: "Katalog",
  offersNote:
    "Pochodzą z publicznego katalogu GitHuba, najpierw te z największą liczbą gwiazdek. Semper ich nie sprawdził: zanim dodasz serwer, zobacz, kto go zrobił.",
  offersSearch: "Nazwa usługi lub angielskie słowo: calendar, database…",
  offersNone:
    "Nic nie pasuje. Katalog jest po angielsku: spróbuj słowa takiego jak „calendar” albo nazwy usługi.",
  offersPlace: "Gdzie działa",
  offersPlaces: { all: "Wszystkie", online: "Online", local: "Na tym komputerze" },
  offersOwn: "Od samej usługi",
  offersOwnHint: "Wydawca nazywa się tak samo jak usługa. To wskazówka, a nie gwarancja.",
  offerPage: "Zobacz stronę na GitHubie",
  offerAdded: "Już dodany",
  offersMore: "Pokaż więcej",
  stars: (count: number) => `Gwiazdki: ${count.toLocaleString(locale)}`,
  noConnectors: "Na razie brak serwerów.",
  connectorReach: "Polecenie lub adres",
  connectorReachExample: "npx -y nazwa-serwera",
  connectorReachNote:
    "Możesz też wkleić konfigurację JSON ze strony serwera: reszta wypełni się automatycznie.",
  connectorName: "Nazwa",
  account: "Konto",
  signIn: "Zaloguj się",
  signOut: "Wyloguj się",
  agentLogin: {
    looking: "Sprawdzanie konta…",
    signed_in: "Zalogowano",
    signed_out: "Nie zalogowano",
    not_needed: "Konto nie jest potrzebne",
    unknown: "Agent nie mówi, czy jesteś zalogowany",
  },
  signOutEverywhere: "Wyloguj się wszędzie",
  signOutNote: "Agent zapomni to konto, także poza Semperem.",
  signedIn: "zalogowano",
  signInNote: "Jeśli usługa ma konta, zaloguj się w przeglądarce: nie trzeba kopiować klucza.",
  stopSignIn: "Zrezygnuj",
  signingIn: "Dokończ w przeglądarce, a potem wróć tutaj.",
  signedInNote:
    "Zalogowano. Dane dostępu zostają w magazynie poświadczeń Windows: agenci łączą się przez Semper i nigdy ich nie widzą.",
  signInDone: "Gotowe. Możesz zamknąć tę stronę i wrócić do Semper.",
  signInFailed: "Logowanie się nie powiodło. Wróć do Semper, aby sprawdzić dlaczego.",
  connectorVariables: "Zmienne",
  connectorHeaders: "Nagłówki",
  secretName: "Nazwa",
  secretValue: "Wartość",
  secretKept: "Zachowana, bez zmian",
  addSecret: "Dodaj klucz",
  secretsNote:
    "Wartości zostają w magazynie poświadczeń Windows i trafiają tylko do serwera, przez agenta. Nie wpisuj klucza w poleceniu.",
  tryConnector: "Wypróbuj",
  trying: "Łączenie… Za pierwszym razem może się pobrać program.",
  savedOff: (problem) => `Zachowano, ale serwer jest wyłączony, bo próba się nie powiodła. ${problem}`,
  toolsFound: (count) =>
    count === 0
      ? "Serwer odpowiada, ale nie oferuje żadnych narzędzi."
      : `Serwer odpowiada: ${counted(count, "narzędzie", "narzędzia", "narzędzi")}`,
  oneAtATime: (names) =>
    `Ta konfiguracja zawiera ${counted(names.length, "serwer", "serwery", "serwerów")} (${names.join(", ")}). Oto pierwszy: pozostałe dodaj po kolei.`,
  connectorProblem: (reason) => {
    const [code = "", ...rest] = reason.split("\n");
    const more = rest.join("\n").trim();
    const known: Record<string, string> = {
      bad_name: "Potrzebna jest krótka nazwa z małych liter, cyfr i łączników.",
      name_taken: "Ta nazwa jest już zajęta. Wybierz inną.",
      program_missing: "Nie znaleziono programu. Podaj nazwę zainstalowanego programu albo jego pełną ścieżkę.",
      bad_command: "Nie można uruchomić tego polecenia.",
      bad_address: "Potrzebny jest adres https:// albo http://, jeśli serwer jest na tym komputerze.",
      bad_secret: "Jeden z kluczy ma pustą nazwę albo niedozwolony znak w nazwie lub wartości.",
      secret_missing: "Jednego z kluczy nie ma już w magazynie poświadczeń Windows. Wpisz go ponownie.",
      secret_long: "Jedna z wartości jest za długa dla magazynu poświadczeń Windows.",
      server_ended: "Program zatrzymał się bez odpowiedzi.",
      server_unreachable: "Nie można połączyć się z tym adresem.",
      catalog_away: "Katalog GitHuba nie odpowiada. Nadal możesz dodać serwer ręcznie.",
      server_silent: "Serwer nie odpowiada jak serwer MCP.",
      server_refuses: "Serwer odmawia dostępu. Zaloguj się na swoje konto albo podaj klucz.",
      account_missing: "Logowanie do tej usługi wygasło. Zaloguj się ponownie.",
      sign_in_none: "Ta usługa nie ma kont, na które można się zalogować. Może potrzebować klucza.",
      sign_in_closed: "Ta usługa przyjmuje tylko aplikacje, które już zna. Utwórz klucz w jej witrynie i dodaj go tutaj.",
      sign_in_refused: "W przeglądarce odmówiono dostępu.",
      sign_in_late: "Logowanie trwało zbyt długo. Spróbuj ponownie.",
      sign_in_failed: "Logowanie się nie powiodło.",
    };
    const found = Object.keys(known).find((key) => code.startsWith(key));
    const text = found ? known[found]! : code.replace(/^server_status /, "Odpowiedź serwera: ");
    return more ? `${text}\n${more}` : text;
  },
  agentsNote:
    "Agent to program na twoim komputerze, z własnym kontem. Semper go uruchamia i pokazuje, co robi. Kliknij agenta, aby go skonfigurować.",
  commonFile: "Wspólne dla wszystkich agentów",
  commonFileNote:
    "Twoje zasady dla wszystkich projektów, na początku puste. Zasady projektu mają pierwszeństwo.",
  addAgent: "Dodaj agenta",
  addAgentNote:
    "Wybierz agenta z oficjalnej listy. Jeśli nie ma go jeszcze na tym komputerze, Semper pomoże ci go zainstalować. Potem logujesz się raz.",
  searchAgent: "Szukaj agenta",
  otherAgent: "Inny agent",
  agentFound: "Zainstalowany",
  agentHalf: "Zainstalowany, brakuje tylko łącznika z Semper",
  agentReady: "Gotowy",
  withVersion: (name: string, version: string) => `${name} ${version}`,
  update: "Aktualizuj",
  updateReady: "Nowa wersja",
  updateWaits: "Czeka, aż agent skończy…",
  updating: "Aktualizowanie…",
  updateSkip: "Nie ta wersja",
  agentOff: "Wyłączony",
  agentMissing: "Nie znaleziono programu",
  agentToInstall: "Do zainstalowania z jego strony. Semper zobaczy go, gdy Windows pozna jego polecenie.",
  tryAgain: "Spróbuj ponownie",
  agentName: "Nazwa",
  agentProgram: "Program",
  agentProgramNote: "Zostaw puste, aby użyć domyślnego. Możesz też podać nazwę zainstalowanego programu albo jego pełną ścieżkę.",
  agentCommand: "Polecenie",
  agentCommandNote: "Program i jego opcje. Musi obsługiwać ACP, wspólny język agentów.",
  myAccount: "Moje konto",
  myProviders: "Moi dostawcy",
  provider: "Dostawca",
  sellerOf: (name: string) => `przez ${name}`,
  otherMakers: "Inne",
  providers: "Dostawcy",
  recentModels: "Ostatnie",
  searchModel: "Szukaj modelu",
  noProvider: "Na razie brak. Dodaj dostawcę, aby mieć modele.",
  addProvider: "Dodaj dostawcę",
  addProviderThere: (agent: string) => `${agent} pyta o to we własnym oknie.`,
  searchProvider: "Szukaj dostawcy",
  otherProvider: "Inna usługa",
  otherProviderNote: "Dowolna usługa, która działa tak jak OpenAI, w internecie lub na tym komputerze.",
  modelsCount: (count: number) => (count === 1 ? "1 model" : `Modele: ${count}`),
  keyInVariable: (name: string) => `klucz ze zmiennej ${name}`,
  onThisComputer: "na tym komputerze",
  providerFields: { key: "Klucz", address: "Adres", name: "Nazwa", models: "Modele" } as Record<string, string>,
  optional: "(opcjonalnie)",
  providerModelsNote: "Oddzielone przecinkami. Tylko jeśli usługa nie podaje ich listy.",
  providerKeyNote: (agent: string) => `Semper przekazuje klucz agentowi ${agent}, który go sprawdza i przechowuje. Semper go nie zachowuje.`,
  keyTried: "Sprawdzanie…",
  keyNotChecked: (reason: string) => `Klucz jest zapisany, ale nie udało się go sprawdzić. ${reason}`,
  providerSaid: {
    refused: "Klucz został odrzucony.",
    needs_key: "Ta usługa wymaga klucza.",
    no_models: "Ta usługa nie podaje listy modeli. Wpisz ich nazwy.",
    unprotected: "Ten adres nie jest szyfrowany: ktoś mógłby odczytać klucz po drodze.",
  } as Record<string, string>,
  keepAnyway: "Kontynuuj mimo to",
  removeProvider: "Zapomnij tego dostawcę",
  moreSettings: "Więcej ustawień",
  modeNote: "Co agent robi bez pytania",
  ownSettingsNote:
    "To, co ustawisz w tym agencie poza Semper, działa również tutaj, łącznie z uprawnieniami, i odwrotnie. Dotyczy to nowych rozmów.",
  ownFiles: { settings: "Ustawienia", rules: "Osobiste instrukcje" },
  notJson: (reason: string) => `Ten plik nie został zapisany: to nie jest poprawny JSON i agent nie mógłby go odczytać. (${reason})`,
  agentStart: "Na początku rozmowy",
  agentStartUnknown: "Opcje pojawią się tutaj po pierwszej rozmowie z tym agentem.",
  startSame: "Jak ostatnio",
  startUsual: "Tryb agenta",
  settingName: { mode: "Tryb", model: "Model", thought_level: "Wysiłek" },
  agentLaunch: "Uruchamianie",
  addVariable: "Dodaj zmienną",
  agentVariablesNote:
    "Agent dostaje je przy każdym uruchomieniu, jeśli wymaga tego jego twórca: klucz, inne konto. Wartości przechowuje Windows.",
  otherAccount: "Dodaj inne konto",
  otherAccountNote: "Ten sam agent po raz drugi, z własnymi ustawieniami",
  agentInstall: "Ten program nie jest zainstalowany na tym komputerze albo Semper nie może go znaleźć.",
  agentSite: "Otwórz jego witrynę",
  agentProblem: (reason) => {
    const known: Record<string, string> = {
      sign_in_none: "Agent nie oferuje już tego sposobu logowania.",
      sign_in_late: "Logowanie trwało zbyt długo. Spróbuj ponownie.",
      elsewhere_empty: "Agent nie przekazał nic z tej rozmowy.",
      elsewhere_known: "Ta rozmowa jest już w Semperze.",
      untrusted: "Ten folder nie jest jeszcze zaufany.",
      agent_off: "Ten agent jest wyłączony. Możesz go włączyć w menu Ustawienia → Agenci albo przekazać rozmowę innemu.",
      agent_absent: "nie znaleziono programu. W menu Ustawienia → Agenci zobaczysz, jak go zainstalować.",
      update_failed: "aktualizacja się nie powiodła. Zamknij inne okna, w których ten agent jest otwarty, i spróbuj ponownie.",
      link_failed: "nie udało się pobrać tego, co łączy Semper z tym agentem. Potrzebne są Node.js i internet, tylko raz. Potem spróbuj ponownie.",
      no_agent: "Tego agenta już nie ma. Przekaż rozmowę innemu albo dodaj go ponownie w menu Ustawienia → Agenci.",
      bad_name: "Potrzebna jest nazwa do 40 znaków, z co najmniej jedną cyfrą lub literą bez znaków diakrytycznych.",
      program_missing: "Nie znaleziono programu. Podaj nazwę zainstalowanego programu albo jego pełną ścieżkę.",
      bad_command: "Nie można uruchomić tego polecenia.",
      bad_variable: "Jedna ze zmiennych ma niedozwolony znak w nazwie lub wartości.",
      variable_taken: "Semper już ustawia tę zmienną.",
      secret_missing: "Jednej z wartości nie ma już w magazynie poświadczeń Windows. Wpisz ją ponownie.",
      secret_long: "Jedna z wartości jest za długa dla magazynu poświadczeń Windows.",
    };
    const code = Object.keys(known).find((key) => reason === key || reason.endsWith(`: ${key}`));
    return code ? reason.slice(0, -code.length) + known[code] : reason;
  },
  openFolder: "Otwórz folder",
  theme: "Motyw",
  themeMode: "Jasny lub ciemny",
  themes: { system: "Jak Windows", light: "Jasny", dark: "Ciemny" },
  themeNotes: {
    system: "Semper zmienia się razem z Windows: wybierz motyw na każdy przypadek.",
    light: "Zawsze jasny.",
    dark: "Zawsze ciemny.",
  },
  whenWindows: { light: "Gdy Windows jest jasny", dark: "Gdy Windows jest ciemny" },
  fonts: "Czcionki",
  font: "czcionka",
  fontSize: "rozmiar",
  zones: {
    interface: "Interfejs",
    mine: "Twoje wiadomości",
    replies: "Odpowiedzi agentów",
    code: "Kod",
    terminal: "Terminal",
  },
  zoneNotes: {
    interface: "Menu, listy i przyciski",
    mine: "To, co piszesz",
    replies: "To, co odpowiadają agenci",
    code: "Pliki, zmiany, polecenia",
    terminal: "Terminale, które otwierasz",
  },
  usualFont: "Domyślna",
  asZone: (zone) => `Jak „${zone}”`,
  sameSize: (size) => `Taki sam (${size} px)`,
  monoFonts: "O stałej szerokości",
  otherFonts: "Pozostałe",
  sample: {
    title: "Przykład: rozmowa z tymi czcionkami",
    mine: "Dodaj sumę koszyka.",
    replies: "Gotowe: suma zmienia się wraz z każdą zmianą ilości.",
  },
  motion: "Ruch",
  still: "Ogranicz animacje",
  stillNote: "Nic się nie przesuwa ani nie obraca. Bez tej opcji Semper stosuje ustawienie Windows.",
  resetLook: "Przywróć domyślny wygląd",
  notifications: "Powiadomienia",
  notifyDone: "Powiadamiaj, gdy agent skończy",
  notifyAsking: "Powiadamiaj, gdy agent czeka na moją decyzję",
  notifySound: "Z dźwiękiem",
  awake: "Nie usypiaj komputera podczas pracy",
  awakeNote: "Dopóki agent pracuje, komputer pozostaje włączony. Ekran nadal może się wyłączyć.",
  trustedFolders: "Zaufane foldery",
  searchAllowed: "Szukaj folderu lub witryny",
  trustedFoldersNote:
    "Jeśli usuniesz folder z listy, Semper ponownie poprosi o zgodę, zanim agent zacznie w nim pracować.",
  readableSites: "Witryny, które agent może zawsze czytać",
  readableSitesNote: "Jeśli usuniesz witrynę z listy, agent będzie musiał ponownie zapytać.",
  none: "Brak.",
  remove: "Usuń",

  trustTitle: "Ufasz temu folderowi?",
  trustText:
    "Agent przeczyta jego zawartość i zastosuje zapisane w nim ustawienia, w tym automatyczne polecenia. Jeśli nie wiesz, skąd pochodzi, nie kontynuuj.",
  trust: "Ufam temu folderowi",
  cancel: "Anuluj",

  placeholder: "Opisz, co chcesz zrobić",
  takeNext: "Użyj tej propozycji (→)",
  placeholderRunning: "Napisz, aby doprecyzować prośbę, gdy agent pracuje",
  send: "Wyślij",
  dictate: "Dyktuj",
  dictateNow: "Słucham…",
  dictateEnd: "Zapisz podyktowany tekst (Esc, aby zrezygnować)",
  dictateWriting: "Zapisywanie podyktowanego tekstu…",
  dictation: "Dyktowanie",
  dictationNote: (bytes) =>
    `Moduł rozpoznawania mowy zajmuje ${Math.round(bytes / 1e6)} MB na tym komputerze. Jeśli go usuniesz, następnym razem znów pojawi się propozycja pobrania.`,
  dictationFirst: (bytes) =>
    `Aby można było dyktować, Semper musi najpierw pobrać moduł rozpoznawania mowy: ${Math.round(bytes / 1e6)} MB, tylko raz. Potem wszystko odbywa się na tym komputerze: twój głos nie jest nigdzie wysyłany ani zapisywany.`,
  dictationGet: "Pobierz",
  dictationFailed: (why) => `Pobieranie się nie powiodło: ${why}`,
  nothingHeard: "Nic nie było słychać. Sprawdź, czy w Windows wybrany jest właściwy mikrofon.",
  noMicrophone: "Na tym komputerze nie ma mikrofonu.",
  microphoneRefused:
    "Windows nie pozwala aplikacji Semper słuchać. W ustawieniach Windows: Prywatność i zabezpieczenia, potem Mikrofon.",
  sendLater: "Wyślij, gdy skończy",
  later: "Wiadomości do wysłania później",
  laterAt: (date) => `Automatyczne wznowienie ${at(date)}`,
  laterNow: "Wyślij teraz",
  laterChange: "Wróć do edycji tej wiadomości",
  laterRemove: "Nie wysyłaj",
  laterFiles: "Załączone pliki",
  resumeOffer: (date) => `Wznów automatycznie ${at(date)}`,
  resumeText: "Limit mojego konta już się odnowił. Kontynuuj od miejsca, w którym praca została przerwana.",
  add: "Dodaj",
  foldersWith: (name: string) => `Inne foldery projektu „${name}”`,
  folderCount: (count) => `${counted(count, "folder", "foldery", "folderów")} w tym projekcie`,
  addFolder: "Dodaj folder",
  addFolderTo: (name: string) => `Dodaj folder do ${name}`,
  removeFolder: (name) =>
    `Usuń „${name}” z projektu. Pliki zostaną na swoim miejscu.`,
  folderOverlap: "Ten folder zawiera już folder projektu albo sam się w nim znajduje.",
  addImage: "Dodaj plik",
  removeImage: "Usuń ten plik",
  badImage: "Nie udało się odczytać tego pliku.",
  pastedText: (lines) => `Wklejony tekst, ${counted(lines, "wiersz", "wiersze", "wierszy")}`,
  removePasted: "Usuń z wiadomości",
  insertPasted: "Wstaw do tekstu",
  toEnd: "Przejdź na koniec",
  newBelow: "Niżej jest ciąg dalszy",
  background: "W tle",
  backgroundDone: "Gotowe",
  backgroundMore: (count) => `i jeszcze ${count}`,
  model: "Model",
  usualModel: "Jego zwykły model",
  workKind: { agent: "Subagent", command: "Polecenie" },
  workState: { ended: "gotowe", failed: "błąd", stopped: "zatrzymane" },
  look: "Zobacz",
  noOutput: "Na razie nic.",
  duration: (time) => {
    const seconds = Math.max(0, Math.round(time / 1000));
    if (seconds < 60) return `${seconds} s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min ${seconds % 60} s`;
    return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  },
  agent: "Agent",
  stop: "Zatrzymaj",
  stopping: "Zatrzymywanie…",
  working: "Agent pracuje",
  seeWork: "Zobacz, co robi",
  /** Said by the agent, when it does not say it itself. */
  doing: {
    think: "Zastanawiam się",
    sums: "Streszczam rozmowę, żeby zrobić miejsce",
    answer: "Piszę odpowiedź",
    wait: "Potrzebuję cię",
    read: (file?: string) => (file ? `Czytam ${file}` : "Czytam"),
    write: (file?: string) => (file ? `Piszę w ${file}` : "Piszę"),
    remove: (file?: string) => (file ? `Usuwam ${file}` : "Usuwam plik"),
    move: (file?: string) => (file ? `Przenoszę ${file}` : "Przenoszę plik"),
    search: (words?: string) => (words ? `Szukam „${words}”` : "Szukam w plikach"),
    fetch: (words?: string) => (words ? `Sprawdzam ${words}` : "Sprawdzam w sieci"),
    run: "Uruchamiam polecenie",
    use: (name: string) => `Używam ${name}`,
  },
  closeAgent: "Zamknij agenta",
  emptyConversation: "Napisz pierwszą wiadomość, aby uruchomić agenta w tym folderze.",

  thought: "Rozumowanie",
  nextView: "Zmień widok",
  views: { normal: "Skrócony", thinking: "Rozumowanie", detailed: "Szczegółowy" },
  viewNotes: {
    normal: "Praca agenta zajmuje jeden wiersz między dwiema wiadomościami.",
    thinking: "Jak widok skrócony, ale z rozumowaniem agenta.",
    detailed: "Każda akcja z wynikiem oraz rozumowanie.",
  },
  beside: "Otwórz obok",
  besideHint: "Alt + kliknięcie na liście lub przeciągnięcie obok",
  leave: "Zamknij tę część",
  duplicate: "Duplikuj",
  duplicating: "Duplikowanie…",
  copyOf: (title) => `${title} (kopia)`,
  goBack: "Wróć tutaj",
  goBackTitle: "Wrócić do stanu sprzed tej wiadomości?",
  goBackText:
    "Ta wiadomość i wszystko po niej znikną z rozmowy, a agent o nich zapomni. Wiadomość wróci do pola tekstowego.",
  goBackNoFiles: "Stan plików z tamtej chwili nie jest znany: pliki się nie zmienią.",
  goBackFiles: (count) => `Przywróć też ${files(count)} do poprzedniego stanu`,
  goBackFilesNote:
    "Dotyczy wszystkiego, co zmieniło się w projekcie od tej wiadomości, nawet jeśli nie zrobił tego agent.",
  goBackConfirm: "Wróć",
  duplicateHere: "Zachowaj i duplikuj",
  duplicateHereNote:
    "„Zachowaj i duplikuj” zostawia tę rozmowę bez zmian i otwiera drugą, która kończy się przed tą wiadomością.",
  oneMoment: "Chwileczkę…",
  branchProblem: (reason) => {
    switch (reason) {
      case "busy":
        return "Będzie to możliwe, gdy agent skończy.";
      case "no_point":
        return "Agent nie może z całą pewnością odnaleźć tej wiadomości w swojej pamięci. Nic się nie zmieniło. Spróbuj z inną wiadomością.";
      case "untrusted":
        return "Ten folder nie jest już zaufany. Wyślij wiadomość, aby znów mu zaufać.";
      case "no_rewind":
        return "Ten agent nie potrafi jeszcze wrócić do wybranej wiadomości. Możesz zduplikować całą rozmowę z jej menu na liście.";
      case "no_branch":
        return "Ten agent nie potrafi ani cofać, ani duplikować rozmowy.";
      case "apart":
        return "Rozmowy, która toczy się we własnej kopii projektu, nie można jeszcze zduplikować.";
      case "changed":
        return "W międzyczasie zmienił się jeden z plików. Operacja nie została wykonana. Spróbuj ponownie.";
      default:
        return reason;
    }
  },
  activity: ([first = "", ...rest]) =>
    rest.length === 0
      ? first
      : `${first} i ${counted(rest.length, "inna akcja", "inne akcje", "innych akcji")}`,
  missed: (count) => `nieukończone: ${count}`,
  toolStatus: {
    pending: "oczekuje",
    in_progress: "w toku",
    completed: "gotowe",
    failed: "nieukończone",
    interrupted: "przerwane",
  },

  permissionFrom: (agent) => `Subagent „${agent}” czeka na twoją decyzję`,
  permissionMore: (count) => `potem jeszcze ${counted(count, "prośba", "prośby", "próśb")}`,
  asks: {
    run: "Uruchomić to polecenie?",
    change: (file: string) => `Zmienić ${file}?`,
    changeMany: (count: number) => `Zmienić ${counted(count, "plik", "pliki", "plików")}?`,
    create: (file: string) => `Utworzyć ${file}?`,
    remove: (file?: string) => (file ? `Usunąć ${file}?` : "Usunąć plik?"),
    move: (file?: string) => (file ? `Przenieść ${file}?` : "Przenieść plik?"),
    read: (file?: string) => (file ? `Odczytać ${file}?` : "Odczytać te pliki?"),
    web: "Zajrzeć do sieci?",
    use: (name: string) => `Użyć ${name}?`,
    other: "Zezwolić na to działanie?",
  },
  showAll: (lines: number) => `Pokaż wszystko (${counted(lines, "wiersz", "wiersze", "wierszy")})`,
  approvePlan: "Zatwierdzić ten plan?",
  siteTitle: (site, access) =>
    access === "read" ? `Pozwolić agentowi widzieć ${site}?` : `Pozwolić agentowi działać na ${site}?`,
  siteNote: {
    read: "Zobaczy strony tej witryny tak jak ty, łącznie z twoimi kontami zalogowanymi w podglądzie.",
    act: "Będzie mógł klikać i pisać za ciebie w tej witrynie. Hasła i karty pozostają w twoich rękach.",
  },
  siteOnce: "W tej rozmowie, 24 h",
  siteAlways: "Zawsze pozwalaj widzieć tę witrynę",
  allow: "Zezwól",
  reject: "Odmów",

  replies: "Proponowane odpowiedzi",
  advised: "Zalecana",
  repliesKeys: "Wybierz pierwszą, gdy nic nie jest napisane",
  questionStep: (step, all) => `${step} z ${all}`,
  questionNext: "Dalej",
  questionBack: "Poprzednie pytanie",
  questionTitle: "Agent ma do ciebie pytanie",
  openPage: "Otwórz stronę",
  on: "Włączone",
  off: "Wyłączone",
  /** How many choices the agent wants. */
  howMany: (least: number, most: number | null) =>
    most === null ? `Co najmniej ${least}` : least === 0 ? `Co najwyżej ${most}` : `Od ${least} do ${most}`,
  compacted: "Rozmowa została streszczona, żeby zrobić miejsce.",
  reply: "Odpowiedz",
  skip: "Pomiń",

  project: "Projekt",
  projectReading: "Czytanie projektu…",
  understand: "Poznaj ten projekt",
  understandNamed: (name) => `Poznaj projekt ${name}`,
  understandAgain: "Przygotuj tę stronę od nowa",
  projectWhy: "Znajdziesz tu na jednej stronie:",
  projectGets: [
    "do czego służy projekt, w kilku zdaniach",
    "diagram jego części i powiązań, z możliwością zejścia aż do kodu",
    "przykład, krok po kroku, co się dzieje podczas używania",
    "polecenia do instalacji, uruchamiania i testowania",
  ],
  projectEmpty: "Ten projekt jest jeszcze pusty. Będzie co poznawać, gdy pojawią się pierwsze pliki.",
  projectExplaining: "Ta strona wypełni się automatycznie.",
  projectStopped: "Analiza zatrzymała się przed końcem.",
  runIt: "Otwórz w terminalu",
  runNote: "Wpisuje to polecenie w terminalu Semper. Enter je uruchamia.",
  projectOutdated: "Foldery projektu zmieniły się od czasu tej analizy.",
  projectFollow: "Zobacz rozmowę",
  projectNoStart: "Projekt nie podaje żadnego polecenia.",
  projectExplainNote: (agent) => `${agent}. Wlicza się do twojego zużycia.`,
  projectRequest:
    "Przeanalizuj ten projekt, aby wypełnić jego stronę „Poznaj”: do czego służy, diagram architektury, przykład pokazujący krok po kroku, co się dzieje podczas używania, diagram danych, jeśli przechowuje je w tabelach, oraz polecenia. Zacznij od project_parts, przeczytaj kod, niczego nie uruchamiając ani nie zmieniając, a potem użyj project_explain. Jeśli nie masz tych narzędzi, poproś mnie o otwarcie nowej rozmowy.",
  enterBlock: "Wejdź do tego bloku",
  enterBlockNote: "Albo kliknij go dwukrotnie. Esc, aby wyjść.",
  explainBlock: "Pokaż, co jest w środku",
  explainBlockAgain: "Narysuj od nowa",
  blockExplaining: "Diagram pojawi się automatycznie.",
  blockRequest: (title: string, block: string) =>
    `Pokaż wnętrze bloku „${title}” ze strony „Poznaj”. Zacznij od project_parts z block: "${block}", przeczytaj jego pliki, niczego nie uruchamiając ani nie zmieniając, a potem użyj project_detail z tym samym block. Jeśli nie masz tych narzędzi, poproś mnie o otwarcie nowej rozmowy.`,
  projectBy: (agent, at) =>
    `Analiza: ${agent}, ${new Date(at).toLocaleDateString(locale, { day: "numeric", month: "long" })}`,
  stale: "do sprawdzenia",
  staleNote: "Te wiersze zmieniły się od czasu wyjaśnienia",
  projectFiles: (count, more) => `${more ? "Ponad " : ""}${files(count)}`,
  languagesOther: "Inne",
  pulse: (count, last) => (count === 0 ? `Ostatni commit: ${last}` : `Commity z 30 dni: ${count.toLocaleString(locale)}, ostatni: ${last}`),
  languageShare: (name, share) => `${name} ${share < 1 ? "< 1" : Math.round(share)}%`,
  licence: "Licencja",
  licenceNone: "Bez licencji",
  licenceNoneNote: "Nie znaleziono licencji. Jeśli to nie twój kod, zapytaj, zanim go wykorzystasz.",
  licenceRead: "Przeczytaj licencję, zanim wykorzystasz ten kod.",
  licenceWhat: {
    MIT: "W skrócie: można wykorzystać, także po zmianach lub na sprzedaż, z zachowaniem oryginalnej noty.",
    ISC: "W skrócie: można wykorzystać, także po zmianach lub na sprzedaż, z zachowaniem oryginalnej noty.",
    BSD: "W skrócie: można wykorzystać, także po zmianach lub na sprzedaż, z zachowaniem oryginalnej noty.",
    Apache:
      "W skrócie: można wykorzystać, także po zmianach lub na sprzedaż, z zachowaniem not i informacją o zmianach.",
    MPL: "W skrócie: można wykorzystać, ale zmienione oryginalne pliki pozostają otwarte przy rozpowszechnianiu.",
    AGPL: "W skrócie: jeśli rozpowszechniasz swoją wersję lub udostępniasz ją w sieci, jej kod musi być otwarty na tej samej licencji.",
    LGPL: "W skrócie: można używać jako biblioteki; jeśli ją zmienisz i rozpowszechnisz, twoje zmiany pozostają otwarte.",
    GPL: "W skrócie: jeśli rozpowszechniasz swoją wersję, jej kod musi być otwarty na tej samej licencji.",
    Unlicense: "W skrócie: bez żadnych warunków.",
  },
  projectMade: "Jak jest zbudowany",
  projectExport: "Zapisz tę stronę w pliku dla kogoś bez Semper",
  projectWorks: "Jak działa",
  projectKeeps: "Co przechowuje",
  projectStart: "Polecenia projektu",
  startIn: (folder) => `W ${folder}:`,
  widen: "Powiększ",
  narrow: "Zmniejsz",
  filesChanged: (count) => counted(count, "zmieniony plik", "zmienione pliki", "zmienionych plików"),
  blockUses: "Używa:",
  blockUsedBy: "Używany przez:",
  blockFiles: "Pliki:",
  linkTold: "według agenta",
  artifacts: "Artefakty",
  allArtifacts: "Wszystkie artefakty projektu",
  noArtifacts: "Na razie pusto. Poproś agenta o stronę, dokument lub obraz.",
  artifactKinds: { page: "Strona", text: "Dokument", image: "Obraz" },
  versions: "Wersje",
  version: (number) => `Wersja ${number}`,
  backToVersion: "Wróć do tej wersji",
  exportAs: "Eksportuj",
  exportPdf: "PDF",
  exportPicture: "Obraz (PNG)",
  exportFile: (format: string) => `Plik ${format}`,
  exporting: "Eksportowanie…",
  exported: (name: string) => `Zapisano: ${name}`,
  pointAt: "Pokaż agentowi element",
  pointing: "Kliknij to, co chcesz zmienić. Esc, aby anulować.",
  pointedAt: (where: string) => `element \`${where}\`:`,
  pageFailed: "Strona ma błąd:",
  fixWithAgent: "Napraw z agentem",
  fixPage: "strona ma błąd, napraw go.",
  draftKept: "Masz zmiany wprowadzone ręcznie.",
  fullScreen: "Pełny ekran",
  openElsewhere: "Otwórz poza Semper",
  copyContent: "Kopiuj zawartość",
  olderVersion: "Starsza wersja",
  newerVersion: "Nowsza wersja",
  whatChanged: "Co się zmieniło",
  pageWidth: "Szerokość strony",
  pageWidths: { fit: "Dopasowana", phone: "Telefon", tablet: "Tablet", computer: "Komputer" },
  keepVisual: "Zachowaj",
  keepVisualHint: "Dodaj do artefaktów projektu i otwórz obok rozmowy",
  noVisual: "Nie można wyświetlić tej grafiki.",
  artifactTalkAbout: (title, id) => `W sprawie artefaktu „${title}” (${id}): `,
  when: (at) =>
    new Date(at).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
  diagram: "Diagram",
  diagramOpen: "Otwórz",
  diagramLarger: "Powiększ (Ctrl + kółko myszy)",
  diagramSmaller: "Pomniejsz (Ctrl + kółko myszy)",
  diagramWhole: "Pokaż całość",
  diagramWholeNote: "Pokaż cały diagram. Przeciągnij, aby go przesunąć.",
  diagramHint: "Kliknij blok, aby zobaczyć, co robi, i jego kod.",
  diagramDeepHint:
    "Kliknij blok, aby zobaczyć, co robi, i jego kod. Kliknij dwukrotnie blok złożony z warstw, aby do niego wejść.",
  diagramLost: "Te wiersze zmieniły się od czasu powstania diagramu. Otwórz plik albo poproś o nowy diagram.",
  diagramNoCode: "Ten blok jest poza kodem tego projektu.",
  diagramPlanned: "Jeszcze nie w kodzie",
  diagramNoneYet: "Tej części nie ma jeszcze w kodzie albo jest poza kodem tego projektu.",
  diagramLinks: { main: "Główna ścieżka", side: "Inne powiązania", wait: "Oczekiwanie na kogoś" },
  diagramTalk: "Porozmawiaj o tym",
  diagramChanged: (count) => counted(count, "zmieniony blok", "zmienione bloki", "zmienionych bloków"),
  diagramStale: (count, steps) =>
    `${steps ? counted(count, "krok", "kroki", "kroków") : counted(count, "blok", "bloki", "bloków")} do sprawdzenia: ${
      count === 1 ? "jego" : "ich"
    } kod się zmienił`,
  tablesHint: "Kliknij tabelę, aby zobaczyć, do czego służy, i jej kod. Powiązanie biegnie od ∞ do 1: wiele wierszy z jednej strony, tylko jeden z drugiej.",
  statesHint: "Kliknij stan, aby zobaczyć, co oznacza, i jego kod. Pełna kropka: początek. Kropka w pierścieniu: koniec.",
  tableMore: (count) => `jeszcze ${counted(count, "kolumna", "kolumny", "kolumn")}`,
  exchangeStep: (number, title, from, to) =>
    from === to ? `${number}. ${title}, ${from}` : `${number}. ${title}, ${from} → ${to}`,
  exchangeHint: "Kliknij krok, aby zobaczyć, co się w nim dzieje, i jego kod.",
  exchangeNoCode: "Ten krok jest poza kodem tego projektu.",
  exchangeAnswer: "Odpowiedź",
  exchangeAlways: "W każdym przypadku",
  diagramTalkAbout: (block, diagram, source, steps) =>
    `W sprawie ${steps ? "kroku" : "bloku"} „${block}” z diagramu „${diagram}”${source ? ` (${source.path}:${source.line})` : ""}: `,
  andMore: (count) => `i jeszcze ${count}`,

  changes: "Zmiany",
  changesNote:
    "Wszystko, co zmieniło się w projekcie za sprawą agenta, jego poleceń lub twoją. Bez plików ignorowanych przez Git i większych niż 10 MB.",
  changedBlocks: (count) => `Zmiany w ${count} ${count > 1 ? "blokach" : "bloku"} diagramu`,
  reviewed: "Przejrzany",
  reviewNote: "Oznacza ten plik jako przejrzany i otwiera następny. Jeśli się zmieni, trzeba będzie go przejrzeć ponownie.",
  reviewedOf: (read, all) => `Przejrzano ${read} z ${all}`,
  unchanged: (count) => `Wiersze bez zmian: ${count}`,
  showLines: "Pokaż je",
  undoPart: "Cofnij ten fragment",
  undoneLines: "Cofnięto 1 fragment.",
  folderGone: "Folder tej rozmowy już nie istnieje.",
  noChanges: "Żaden plik się nie zmienił.",
  changesUnknown: "Stan folderu nie jest jeszcze znany: jest zapisywany przy każdej wiadomości.",
  since: "Od",
  sinceWhat: { start: "Od początku", message: "Ostatnia wiadomość" },
  changeKind: { added: "nowy", deleted: "usunięty" },
  undo: { added: "Usuń ten plik", modified: "Cofnij", deleted: "Przywróć ten plik" },
  undoAll: "Cofnij wszystko",
  undoAllConfirm: (files) => `Cofnij zmiany w ${files > 1 ? `${files} plikach` : "tym pliku"}`,
  undoLocked: "Będzie to możliwe, gdy agent skończy",
  undone: (count) => `Przywrócono ${files(count)} do poprzedniego stanu.`,
  redo: "Przywróć zmiany",
  restoreProblem: (reason) =>
    ({
      busy: "W tym folderze pracuje agent. Poczekaj, aż skończy.",
      changed: "Jeden z tych plików właśnie się zmienił. Lista jest aktualna: sprawdź ją i spróbuj ponownie.",
    })[reason] ?? reason,
  binary: "Ten plik nie jest tekstem.",
  tooLong: "Zmieniło się zbyt wiele wierszy, aby je tu pokazać.",
  onlyLineEnds: "Zmieniły się tylko zakończenia wierszy.",
  otherEdits: "Inne edycje agenta",
  otherEditsNote:
    "Poza projektem lub ignorowane przez Git: Semper nie może ich cofnąć. Są tu też te, które wróciły już do stanu wyjściowego.",

  terminal: "Terminal",
  newTerminal: "Nowy terminal",
  endTerminal: "Zakończ ten terminal",
  findInTerminal: "Szukaj w terminalu",
  hide: "Ukryj",
  noTerminal: "W tej rozmowie nie ma otwartego terminala.",
  quote: "Cytuj w wiadomości",

  preview: "Podgląd",
  address: "Adres",
  back: "Poprzednia strona",
  reload: "Odśwież",
  openOutside: "Otwórz w przeglądarce",
  startServer: "Uruchom",
  startingServer: "Uruchamianie…",
  stopServer: "Zatrzymaj",
  serverRuns: "Serwer lokalny działa",
  logs: "Dziennik",
  loading: "Ładowanie…",
  previewHint: "Uruchom serwer albo wpisz adres witryny.",
  previewEmpty: "Wpisz adres witryny albo poproś agenta o uruchomienie projektu w podglądzie.",
  blockedPage: (url) => `Nie otwarto tutaj: ${url}`,
  newTab: "Nowa karta",
  closeTab: "Zamknij kartę",
  agentTab: "Agent pracuje w tej karcie",
  siteAccess: {
    none: "Agent nie widzi tej witryny",
    read: "Agent może widzieć tę witrynę",
    act: "Agent może widzieć tę witrynę i w niej działać",
  },
  takeBack: "Odbierz dostęp",
  clearCookies: "Wyloguj wszędzie",
  clearCookiesNote: "Usuwa pliki cookie i dane wszystkich witryn otwartych w podglądzie",
  previewProblem: (reason) =>
    reason === "changed"
      ? "Polecenie tego serwera właśnie się zmieniło. Przeczytaj je ponownie, zanim uruchomisz serwer."
      : reason.includes("only opens web pages") || reason.includes("invalid")
        ? "To nie jest adres witryny."
        : reason.includes("too many tabs")
          ? "Otwartych jest zbyt wiele kart. Zamknij jedną."
          : reason,

  files: "Pliki",
  openFile: "Otwórz",
  showTree: "Pokaż foldery",
  treeRight: "Foldery po prawej",
  showIgnored: "Pliki ignorowane przez Gita",
  wrapLines: "Zawijaj długie wiersze",
  foldAll: "Zwiń wszystkie foldery",
  copyPath: "Kopiuj ścieżkę",
  seeLook: "Podgląd",
  searchFile: "Szukaj pliku",
  reveal: "Pokaż w Eksploratorze",
  openWith: (editor) => `Otwórz w ${editor}`,
  edit: "Edytuj",
  save: "Zapisz",
  discardEdit: "Odrzuć",
  discardTitle: "Odrzucić zmiany?",
  discardText: (file) => `To, co jest wpisane w ${file}, przepadnie.`,
  unsavedEdits: "Jeszcze niezapisane",
  locked: {
    outside: "Tego pliku nie ma w folderze rozmowy.",
    format: "Ten plik nie jest w UTF-8 albo ma różne znaki końca wiersza. Zapisanie go tutaj by go uszkodziło.",
  },
  fileChanged:
    "Ten plik zmienił się podczas twojej edycji. Oto, co twoja wersja zmieniłaby w pliku na dysku.",
  fileGone: "Tego pliku nie ma już na dysku. Twoja wersja nadal tu jest.",
  keepMine: "Zachowaj moją wersję",
  takeTheirs: "Weź wersję z dysku",
  notSaved: (reason) => `Plik nie został zapisany: ${reason}`,
  editorPhrases: {
    Find: "Znajdź",
    Replace: "Zamień",
    next: "następny",
    previous: "poprzedni",
    all: "wszystkie",
    "match case": "wielkość liter",
    regexp: "wyrażenie regularne",
    "by word": "całe słowa",
    replace: "zamień",
    "replace all": "zamień wszystkie",
    close: "zamknij",
  },
  comment: "Twój komentarz dla agenta",
  commentLine: (line) => `Skomentuj wiersz ${line}`,
  addComment: "Dodaj do wiadomości",
  commented: (path, line, removed, code, comment) =>
    `W \`${path}\`, wiersz ${line}${removed ? " (usunięty)" : ""}:\n${code}\n${comment}`,
  notText: "Ten plik jest za duży albo nie jest tekstem.",
  notPlayed: "Semper nie może odtworzyć tego pliku albo nie w całości.",
  openPlayer: "Otwórz w swoim odtwarzaczu",
  unreadable: (path) => `Nie można odczytać ${path}.`,
  newFile: "nowy",
  close: "Zamknij",
  copy: "Kopiuj",
  copied: "Skopiowano",
  fullDate: (at) => new Date(at).toLocaleString(locale, { dateStyle: "full", timeStyle: "short" }),
  seeCode: "Pokaż kod",
  seeDrawing: "Pokaż rysunek",
  footnotes: "Przypisy",
  footnoteBack: "Wróć do tekstu",
  framed: {
    note: "Uwaga",
    tip: "Wskazówka",
    important: "Ważne",
    warning: "Ostrzeżenie",
    caution: "Niebezpieczeństwo",
  },

  handoverTitle: "Kontynuuj z innym agentem",
  handoverText:
    "Dostanie tekst tej rozmowy i listę wykonanych akcji, a potem będzie kontynuować w tym samym folderze. Wszystko to trafi do dostawcy jego modelu. Zacznie we własnym trybie, widocznym pod polem wiadomości.",
  handoverGo: "Kontynuuj",
  handoverOffer: "Kontynuuj z innym agentem…",
  handoverProblem: (reason) =>
    reason === "busy" ? "Agent lub polecenie nadal działa. Poczekaj na koniec albo je zatrzymaj." : reason,
  goOn: "Kontynuuj od miejsca, w którym praca została przerwana.",

  endedWhy: {
    max_tokens: "Odpowiedź osiągnęła maksymalną długość. Napisz „kontynuuj”, aby otrzymać resztę.",
    max_turn_requests: "Agent osiągnął maksymalną liczbę kroków. Napisz „kontynuuj”, aby pracował dalej.",
    refusal: "Model odmówił odpowiedzi na tę wiadomość.",
    cancelled: "Agent zatrzymał się przed końcem.",
  },
  tooManyFiles: "zawiera zbyt wiele plików.",
  /** The same. */
  noGit: "potrzebny jest Git, bezpłatny na git-scm.com. Potem uruchom Semper ponownie.",
  notice: (code, text) => {
    switch (code) {
      case "stopped":
        return "Zatrzymano. Agent i wszystkie jego polecenia są zamknięte; twoja następna wiadomość wznowi rozmowę.";
      case "context_lost":
        return "Agent nie odnalazł swojej pamięci tej rozmowy: zaczyna od nowa z jej tekstem.";
      case "copy_again":
        return `Kopia tej rozmowy i jej gałąź już nie istniały. Semper utworzył je ponownie od ${text}. Tego, czego nie było w żadnym commicie, nie udało się odzyskać.`;
      case "one_folder":
        return "Ten agent potrafi pracować tylko w jednym folderze: nie dostaje pozostałych folderów projektu.";
      case "servers_missing":
        return `Serwery nieprzekazane agentowi, bo nie działają: ${text}. Wypróbuj je w Ustawieniach, na stronie Narzędzia.`;
      case "mode":
        return `Agent przeszedł w tryb „${text}”.`;
      case "work":
        return `Nie udało się zatrzymać tego polecenia: ${text}`;
      case "setting":
        return `To ustawienie nie zostało zastosowane: ${text}`;
      case "untracked":
        return `Zmian w tym folderze nie można śledzić ani cofnąć: ${text}`;
      case "restored_lines":
        return `Cofnięto fragment: ${text}.`;
      case "restored":
      case "redone": {
        const names = text.split("\n");
        const what = names.length <= 3 ? names.join(", ") : files(names.length);
        return code === "redone" ? `Przywrócono zmiany: ${what}.` : `Przywrócono do poprzedniego stanu: ${what}.`;
      }
      case "ended":
        return `Praca agenta została przerwana (${text}).`;
      case "quota":
        return `Osiągnięto limit konta: ${text}`;
      case "handover":
        return `Rozmowę przejmuje ${text}. Dostanie jej tekst razem z twoją następną wiadomością.`;
      case "signed_out":
        return `Zaloguj się do agenta, a potem wyślij wiadomość ponownie.${text && `\n${text}`}`;
      case "compacted":
        return "Rozmowa została streszczona, żeby zrobić miejsce.";
      case "not_compacted":
        return `Agent nie zdołał streścić rozmowy.${text && `\n${text}`}`;
      case "failed":
        return `Agent nie mógł kontynuować: ${text}`;
      default:
        return text;
    }
  },
};
