import type { Texts } from "../strings";
import { ago, region } from "./region";

const locale = region("de");
const commits = (count: number) =>
  count === 1 ? "1 Commit" : `${count.toLocaleString(locale)} Commits`;
/** The day only when it is not today or tonight. */
const at = (date: Date) => {
  const near = date.getTime() - Date.now() < 20 * 60 * 60 * 1000;
  const time = date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const day = date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  return `${near ? "" : `am ${day}, `}um ${time} Uhr`;
};
const files = (count: number) => `${count.toLocaleString(locale)} ${count === 1 ? "Datei" : "Dateien"}`;

export const de: Texts = {
  newConversation: "Neue Unterhaltung",
  newInFolder: (folder) => `Neue Unterhaltung in ${folder}`,
  newLoose: "Neue Unterhaltung ohne Projekt",
  noProject: "Ohne Projekt",
  noProjectNote: "Einfach zum Reden. Ein Projekt kannst du später daraus machen.",
  makeProject: "In Projekt umwandeln",
  makeProjectNote: "Ordner und Unterhaltung bleiben, wie sie sind.",
  projects: "Projekte",
  showMore: (count) => `${count} weitere anzeigen`,
  showLess: "Weniger anzeigen",
  asksQuestion: "Der Agent hat eine Frage",
  seeChanges: "Änderungen ansehen",
  withValue: (name, value) => `${name}: ${value}`,
  archives: "Archiv",
  archivesNote: "Unterhaltungen, die du weggeräumt hast. Du kannst sie öffnen, in die Liste zurückholen oder löschen.",
  archivesEmpty: "Noch nichts hier. Um eine Unterhaltung wegzuräumen, wähle in ihrem Menü „Archivieren“.",
  usage: "Verbrauch",
  usageTitle: "Verbrauch der Agenten",
  spentToday: "Heute",
  usageNone: "Noch kein Wert. Er kommt, wenn der Agent arbeitet und ihn mitteilt.",
  usageAgain: "Ein neuer Zeitraum hat begonnen. Der Wert kommt, sobald der Agent arbeitet.",
  usageTold: (name, ago) => `Laut ${name}, ${ago}`,
  usageCost: (name) => `Laut dem Agenten ${name}, für deine Arbeit hier. Maßgeblich ist die Rechnung deines Kontos.`,
  usageCosts: "Laut deinen Agenten, für deine Arbeit hier. Maßgeblich ist die Rechnung deines Kontos.",
  usageOthers: (count) => (count === 1 ? "+ 1 weiterer" : `+ ${count} weitere`),
  usageAccount: "Mein Konto ansehen",
  usageShow: "Anzeigen",
  usageShown: { today: "Wenn heute genutzt", always: "Immer", never: "Nie" },
  library: "Bibliothek",
  libraryNote: "Seiten, Dokumente und Bilder, die deine Agenten erstellt haben, aus allen Projekten.",
  libraryEmpty: "Noch nichts hier. Bitte einen Agenten um eine Seite, ein Dokument oder ein Bild: Hier findest du sie wieder.",
  everyKind: "Alle",
  panelButtons: "Panels",
  /** In a narrow list: the unit is enough. */
  short: (time) => {
    const minutes = Math.floor(time / 60_000);
    if (minutes < 1) return "jetzt";
    if (minutes < 60) return `${minutes} min`;
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h`;
    return `${Math.floor(minutes / 60 / 24)} d`;
  },
  conversations: "Unterhaltungen",
  chooseFolder: "Ordner auswählen",
  home: "Start",
  homeTitle: "Was möchtest du tun?",
  welcomeTitle: "Willkommen bei Semper",
  welcomeNote: "Deine Coding-Agenten an einem Ort. Jeder ist ein Programm seines eigenen Herstellers, mit eigenem Konto.",
  welcomeStart: "Womit fangen wir an?",
  welcomeAgent: "Welchen Agenten möchtest du verbinden?",
  welcomeInstall: "Jetzt installieren.",
  connectAgent: "Verbinden",
  everyAgent: "Alle Agenten ansehen",
  welcomeNode: "Zuerst Node.js. Die Agenten brauchen es.",
  install: "Installieren",
  installNote: "„Installieren“ führt diesen Befehl hier in einem Terminal aus. Wenn es etwas fragt, antworte dort. Semper merkt von selbst, wenn es fertig ist.",
  signInOnce: "Installiert. Melde dich einmal im Terminal an.",
  installedElsewhere: "Schon woanders installiert?",
  homeAsking: "Wartet auf dich",
  homeNow: "Gerade jetzt",
  homeCalm: "Alles gelesen. Nichts wartet auf dich.",
  homeWaits: (n) => (n === 1 ? "1 Agent wartet auf dich" : `${n} Agenten warten auf dich`),
  homeWorks: (n) => (n === 1 ? "1 Agent arbeitet" : `${n} Agenten arbeiten`),
  homeToRead: (n) => (n === 1 ? "1 ungelesene Antwort" : `${n} ungelesene Antworten`),
  markAllRead: "Alles als gelesen markieren",
  draftOf: (words) => `Entwurf: ${words}`,
  homeProjects: "Weitermachen",
  compareWith: (name) => `Mit ${name} vergleichen`,
  compareSee: "Vergleich ansehen",
  compareNote: "Ein Agent liest beide Projekte, ohne etwas zu ändern. Zählt zu deinem Verbrauch.",
  compareNamed: (mine, theirs) => `${mine} und ${theirs}`,
  compareRequest: (mine, theirs) =>
    `Vergleiche „${mine}“, das Projekt dieser Unterhaltung, mit „${theirs}“. Lies beide, ohne etwas auszuführen oder zu ändern. Sag mir, was sie gemeinsam haben, was sie wirklich unterscheidet und vor allem, was es wert ist, aus „${theirs}“ in „${mine}“ übernommen zu werden, und wo. Nenne die Dateien und Zeilen, jeder Pfad beginnt mit dem Namen des Projekts. Wenn sich nichts lohnt, sag es.`,
  projectHere: "Das Projekt dieser Unterhaltung",
  filesOfOther: (name) => `Dateien von ${name}, nicht von dieser Unterhaltung.`,
  filesBack: (name) => `Zurück zu ${name}`,
  projectChoice: "Projekt",
  starting: "Wird vorbereitet…",
  ago: (at) => (Date.now() - at < 60_000 ? "gerade eben" : ago(locale, at)),
  lasting: (minutes) =>
    minutes < 1 ? "gerade eben" : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`,
  stepsDone: (done, all) => `${done} von ${all}`,
  fileCount: files,
  addProject: "Projekt hinzufügen",
  fromFolder: "Projekt öffnen",
  fromFolderNote: "Ein Ordner, den du schon auf deinem PC hast.",
  fromAddress: "Projekt herunterladen",
  fromAddressNote: "Von GitHub oder einer anderen Adresse.",
  newProject: "Projekt erstellen",
  newProjectNote: "Ein neuer Ordner, den der Agent mit dir füllt.",
  justTalk: "Einfach reden",
  justTalkNote: "Ohne Projekt. Du kannst später eins daraus machen.",
  projectAddress: "Adresse des Projekts",
  projectName: "Name des Projekts",
  createProject: "Projekt erstellen",
  putIn: "Ablegen in",
  change: "Ändern",
  stepBack: "Zurück",
  download: "Herunterladen",
  downloading: "Wird heruntergeladen…",
  stopDownload: "Stoppen",
  whereToWork: "Wo arbeiten",
  inFolder: "Im Ordner",
  inFolderNote: "Änderungen landen direkt in deinem Projekt.",
  inCopy: "In einer separaten Kopie",
  noGitNote: "Dieser Ordner hat noch keinen Git-Verlauf: kein Branch und keine separate Kopie.",
  branch: "Branch des Projekts",
  findBranch: "Branch suchen oder erstellen",
  copyBranch: "Namen des Branches kopieren",
  newBranch: (name) => `Branch ${name} erstellen`,
  branchElsewhere: "Dieser Branch ist schon in einem anderen Ordner geöffnet, zum Beispiel in einer separaten Kopie.",
  newBranchFrom: (from) => `Ausgehend von ${from}, mit deinen offenen Änderungen`,
  copyFrom: "Die Kopie basiert auf",
  folderWhere: (branch, folder) => `Projektordner, auf dem Branch ${branch}\n${folder}`,
  branchMoved: (was, now) => `Diese Unterhaltung lief auf dem Branch ${was}. Das Projekt ist jetzt auf ${now}.`,
  backToBranch: (was) => `Zurück zu ${was}`,
  switchProblem: (name, reason) => {
    if (reason === "busy") return "Ein Agent arbeitet in diesem Projekt. Du kannst den Branch wechseln, sobald er fertig ist.";
    if (reason === "changes")
      return `Offene Änderungen verhindern den Wechsel zu ${name}. Es wurde nichts geändert. Committe sie und versuch es noch einmal.`;
    if (reason === "exists") return `Es gibt schon einen Branch ${name}, hier oder online.`;
    if (reason === "bad_name")
      return `Git akzeptiert ${name} nicht als Branch-Namen. Versuch es mit Buchstaben, Ziffern und Bindestrichen.`;
    if (reason === "untrusted") return "Du vertraust diesem Ordner noch nicht.";
    return `Wechsel zu ${name} nicht möglich: ${reason}`;
  },
  projectProblem: (reason) => {
    if (reason === "bad_address")
      return "Das ist nicht die Adresse eines Repositorys. Beispiel: https://github.com/autor/projekt";
    if (reason === "in_use") return "Ein Programm verwendet dieses Repository noch. Schließ es und versuch es noch einmal.";
    if (reason === "exists") return "Dort gibt es schon einen Ordner mit diesem Namen.";
    if (reason === "bad_name") return "Windows erlaubt diesen Ordnernamen nicht.";
    if (reason === "too_long") return "Der Download hat zu lange gedauert und wurde gestoppt.";
    if (/not found|could not read Username|terminal prompts disabled|Authentication|Could not read from remote/i.test(reason))
      return "Dieses Repository gibt es nicht, oder du hast keinen Zugriff darauf.";
    if (/Could not resolve host|Failed to connect|timed out/i.test(reason))
      return "Die Website antwortet nicht. Prüf deine Verbindung.";
    return `Das Projekt konnte nicht hinzugefügt werden: ${reason}`;
  },
  noAgent: "Verbinde zuerst einen Agenten.",

  search: "Suchen",
  find: "Suchen",
  findHint: "Unterhaltung, Datei, Befehl…",
  findGroups: {
    conversations: "Unterhaltungen",
    files: "Dateien",
    commands: "Befehle",
    projects: "Neue Unterhaltung in",
    said: "In den Nachrichten",
  },
  showPanel: (panel: string) => `Anzeigen: ${panel}`,
  hidePanel: (panel: string) => `Ausblenden: ${panel}`,
  settingsPage: (page: string) => `Einstellungen: ${page}`,
  shrinkWindow: "Minimieren",
  enlargeWindow: "Maximieren",
  restoreWindow: "Wiederherstellen",
  closeWindow: "Fenster schließen",
  nothingFound: "Keine Treffer.",
  actions: "Aktionen",
  rename: "Umbenennen",
  pin: "Anheften",
  unpin: "Lösen",
  pinned: "Angeheftet",
  dropToPin: "Zum Anheften hier ablegen",
  arrangeList: "Liste anordnen",
  listBy: "Gruppieren",
  listGroupings: { project: "Nach Projekt", date: "Nach Datum", none: "Ohne Gruppen" },
  listSort: "Sortieren",
  projectOptions: "Projektoptionen",
  elsewhere: "Unterhaltung eines Agenten fortsetzen…",
  elsewhereIn: (project: string) => `Unterhaltungen außerhalb von Semper, ${project}`,
  elsewhereNote: "Die Unterhaltungen, die du in diesem Projekt außerhalb von Semper mit deinen Agenten geführt hast. Klicke auf eine, um hier weiterzumachen.",
  elsewhereTaking: "Unterhaltung wird geholt…",
  elsewhereLooking: "Deine Agenten suchen…",
  /** Agents that do not tell. */
  elsewhereSilent: (names: string[]) =>
    names.length === 1 ? `${new Intl.ListFormat(locale).format(names)} listet seine Unterhaltungen nicht auf.` : `${new Intl.ListFormat(locale).format(names)} listen ihre Unterhaltungen nicht auf.`,
  projectColour: "Projektfarbe",
  projectColours: ["Blau", "Orange", "Grün", "Rosa", "Gelb", "Türkis", "Rot", "Limette", "Indigo", "Himmelblau"],
  listSorts: { recent: "Neueste zuerst", name: "Nach Name" },
  ages: {
    today: "Heute",
    yesterday: "Gestern",
    week: "Letzte 7 Tage",
    month: "Letzte 30 Tage",
    older: "Älter",
  },
  group: "Gruppieren…",
  groupTitle: "In eine Gruppe legen",
  newGroup: "Name der neuen Gruppe",
  createGroup: "Gruppe erstellen",
  ungroup: "Aus der Gruppe entfernen",
  archive: "Archivieren",
  unarchive: "Aus dem Archiv holen",
  archiveChildren: "Von hier geöffnete Unterhaltungen archivieren…",
  archiveTitle: "Diese Unterhaltungen archivieren?",
  archiveText: "Du findest sie im Archiv wieder.",
  archiveWorking: "Arbeitet noch: Archivieren hält sie an.",
  archiveFate: {
    none: "Keine separate Kopie: Die Dateien ändern sich nicht.",
    over: "Alles ist schon im Projekt: Die separate Kopie wird entfernt.",
    branch: "Einige Commits sind nicht im Projekt: Die separate Kopie wird entfernt, ihr Branch bleibt.",
    kept: "Ein Teil der Arbeit ist nicht in Git gesichert: Die separate Kopie bleibt auf der Festplatte.",
    unknown: "Der Zustand der separaten Kopie konnte nicht geprüft werden: Sie bleibt, wenn Arbeit nicht in Git gesichert ist.",
  },
  delete: "Löschen",
  apartMaking: "Wird kopiert…",
  apartNote: (starts) => {
    const copied = starts.filter(({ branch }) => branch);
    const real = starts.filter(({ branch }) => !branch).map(({ name }) => name);
    const from =
      starts.length === 1
        ? `Sie basiert auf dem letzten Commit von ${copied[0]?.branch}:`
        : `Jeder Ordner basiert auf seinem letzten Commit, ${copied.map(({ name, branch }) => `${name} (${branch})`).join(", ")}:`;
    return [
      `In einer Kopie des Projekts arbeiten, auf einem eigenen Git-Branch. ${starts.length === 1 ? "Der Ordner selbst bleibt" : "Die Ordner selbst bleiben"} unberührt.`,
      from,
      "Nicht committete Änderungen sind nicht enthalten.",
      real.length > 0 && `Ohne Git-Commit gibt es keine Kopie: Der Agent arbeitet direkt in ${real.join(", ")}.`,
    ]
      .filter(Boolean)
      .join(" ");
  },
  notCopied: (folder) => `Keine Kopie: Der Agent arbeitet direkt in diesem Ordner\n${folder}`,
  apartWhere: (branch, folder) => `Separate Kopie, Branch ${branch}\n${folder}`,
  unsavedWork: ({ files, commits }) =>
    [
      files === 1 && "1 geänderte Datei ist nicht in Git committet.",
      files > 1 && `${files} geänderte Dateien sind nicht in Git committet.`,
      commits && "Einige Commits sind vielleicht auf keinem Branch.",
    ]
      .filter(Boolean)
      .join(" ") + " Diese Arbeit geht mit der separaten Kopie verloren.",
  copyUnknown: "Der Zustand der separaten Kopie konnte nicht geprüft werden. Ihre Arbeit kann verloren gehen.",
  merge: "Ins Projekt übernehmen",
  merging: "Wird übernommen…",
  mergeReading: "Wird mit dem Projekt verglichen…",
  mergeText: (commits, count, into) =>
    `${commits} ${commits === 1 ? "Commit kommt" : "Commits kommen"} auf den Branch ${into} des Projekts. ${
      count === 0 ? "Keine Datei wird" : count === 1 ? "1 Datei wird" : `${files(count)} werden`
    } geändert.`,
  mergeStarted: (from, into) =>
    `Die Kopie basiert auf ${from}, und das Projekt ist auf ${into}: Die Commits von ${from} kommen also mit.`,
  mergeNothing: (into) => `Keine neuen Commits für den Branch ${into} des Projekts.`,
  mergeNothingAnywhere: "Keine neuen Commits für das Projekt.",
  mergeTogether: "Alles wird zusammen übernommen: Schlägt ein Ordner fehl, bleiben auch die anderen, wie sie waren.",
  mergeStuck: "Alles wird zusammen übernommen: Löse zuerst, was im Weg steht.",
  mergeUncommitted: (files) =>
    files > 1
      ? `${files} geänderte Dateien sind in keinem Commit: Sie werden nicht übernommen.`
      : "1 geänderte Datei ist in keinem Commit: Sie wird nicht übernommen.",
  mergeConflicts: (into) =>
    `Diese Dateien wurden auf beiden Seiten geändert, in der Kopie und in ${into}. Es wurde nichts verändert. Der Agent kann diesen Konflikt in seiner Kopie lösen.`,
  mergeBlocked:
    "In deinem Projekt haben diese Dateien Änderungen, die in keinem Commit sind. Committe sie zuerst oder setz sie zurück, damit nichts verloren geht.",
  mergeMoved: "Das Projekt oder die Kopie hat sich gerade geändert. Hier ist der neue Vergleich.",
  merged: (into) => `Fertig: Die Arbeit ist auf dem Branch ${into} des Projekts.`,
  mergeOver: "Alles ist im Projekt. Archivieren räumt diese Unterhaltung weg und entfernt ihre Kopie. Du findest sie im Archiv wieder.",
  askAgent: "Anfrage an den Agenten vorbereiten",
  askCommit: "Sichere deine Arbeit in einem Commit.",
  askCommits: "Sichere deine Arbeit in einem Commit, in jedem Ordner, den du geändert hast.",
  askConflicts: (into, folder) =>
    `${folder ? `Merge in ${folder}` : "Merge"} den Branch ${into} in deinen, hier in deiner Kopie, und löse die Konflikte so, dass die Arbeit beider Seiten erhalten bleibt. Mach dann den Commit.`,
  deleteAll: "Samt dieser Arbeit löschen",
  deleteTitle: "Diese Unterhaltung löschen?",
  deleteText: (title, both) =>
    both
      ? `„${title}“ wird endgültig gelöscht, in Semper und beim Agenten. Deine Dateien ändern sich nicht.`
      : `„${title}“ wird endgültig aus Semper gelöscht. Deine Dateien ändern sich nicht. Dieser Agent kann nichts löschen: Er behält seine Kopie des Verlaufs.`,
  deleteLoose: (folder) => `Falls der Agent Dateien erstellt hat, bleiben sie in ${folder}.`,
  deleteAsides: (count) =>
    count > 1 ? `Ihre ${count} Zwischenfragen werden auch gelöscht.` : "Ihre Zwischenfrage wird auch gelöscht.",
  askApart: "Zwischenfrage",
  quoteWords: "Zitieren",
  newAside: "Neue Frage",
  asideNote:
    "Stell eine Frage, ohne die Unterhaltung zu stören. Der Agent weiß, was dort gesagt wurde.",
  asideHint: "Stell deine Frage",
  takeAside: "Zur Unterhaltung hinzufügen",
  fromAside: (question, answer) =>
    `Das habe ich in einer Zwischenfrage erfahren.\n\nFrage: ${question}\n\nAntwort: ${answer}`,
  family: (asides, copies) =>
    [
      asides > 0 && (asides > 1 ? `${asides} Fragen` : "1 Frage"),
      copies > 0 && (copies > 1 ? `${copies} Kopien` : "1 Kopie"),
    ]
      .filter(Boolean)
      .join(", "),
  signal: {
    asking: "Der Agent wartet auf deine Entscheidung",
    running: "Der Agent arbeitet",
    unread: "Fertig, noch nicht gelesen",
  },
  news: {
    asking: "Der Agent wartet auf deine Entscheidung.",
    finished: "Der Agent ist fertig.",
    failed: "Der Agent hat angehalten.",
  },

  panels: {
    conversations: "Unterhaltungen",
    project: "Verstehen",
    files: "Dateien",
    changes: "Änderungen",
    preview: "Vorschau",
    artifacts: "Artifacts",
    diagram: "Diagramm",
    aside: "Zwischenfrage",
    terminal: "Terminal",
    beside: "Unterhaltung daneben",
  },
  conversation: "Unterhaltung",
  moveTo: {
    left: "Links",
    right: "Rechts",
    bottom: "Unter der Unterhaltung",
    float: "Im Vordergrund",
    window: "In eigenem Fenster",
  },
  panelHint: "Rechtsklick: Platz wählen",
  /** Read aloud by screen readers. */
  said: {
    open: (panel: string) => `${panel}: geöffnet`,
    close: (panel: string) => `${panel}: geschlossen`,
    maximize: (panel: string) => `${panel}: vergrößert`,
    restore: (panel: string) => `${panel}: wieder in normaler Größe`,
    float: (panel: string) => `${panel}: im Vordergrund`,
    dock: (panel: string) => `${panel}: wieder an seinem Platz`,
    popout: (panel: string) => `${panel}: in eigenem Fenster`,
  },
  nothingHere: "Im Moment gibt es nichts zu zeigen.",
  zoom: "Anzeigegröße",
  zoomLabel: "Gesamte Anzeige",
  zoomNote: "Vergrößert oder verkleinert ganz Semper, nicht nur die Texte. Auch mit Strg und dem Mausrad.",
  widthLabel: "Breite der Unterhaltung",
  widthNote: "So breit kann ihr Text höchstens sein. In einem kleinen Fenster sind alle drei gleich.",
  widths: { narrow: "Schmal", medium: "Mittel", wide: "Breit" },
  zoomIn: "Anzeige vergrößern",
  zoomOut: "Anzeige verkleinern",
  zoomUsual: "Normale Anzeigegröße",
  zoomReset: "Zurücksetzen",
  panelPlaces: "Panels",
  panelPlacesLabel: "Anordnung",
  panelPlacesNote: "Zieh ein Panel an seinem Namen dorthin, wo du es haben willst. Da bleibt es.",
  resetLayout: "Anordnung zurücksetzen",
  waiting: (count) => (count > 1 ? `${count} Agenten warten auf dich` : "Ein Agent wartet auf dich"),
  shortcuts: "Tastenkürzel",
  escape: "Esc",
  backquote: "^",
  control: "Strg",
  shift: "Umschalt",
  keyGroups: { talks: "Unterhaltungen", agent: "Agent", panels: "Panels", display: "Anzeige und Einstellungen" },
  keysNote: "Klick auf ein Tastenkürzel und drück dann die gewünschten Tasten. Rücktaste entfernt es, Esc bricht ab.",
  keysPress: "Tasten drücken…",
  keysNone: "Keins",
  keysUsual: "Auf Standard zurücksetzen",
  keysReset: "Alle auf Standard zurücksetzen",
  keysTaken: (label) => `„${label}“ hatte diese Tasten schon und hat jetzt kein Tastenkürzel mehr.`,
  keysKept: (keys) => `${keys} wird schon von Windows oder zum Schreiben gebraucht. Wähle andere Tasten.`,
  findHere: "In der Unterhaltung suchen",
  foundAt: (at, all) => (all === 0 ? "Keine Treffer" : `${at} von ${all}`),
  foundBefore: "Vorheriger Treffer",
  foundAfter: "Nächster Treffer",
  nextWaiting: "Nächste Unterhaltung, die auf dich wartet",
  nextConversation: "Nächste Unterhaltung",
  previousConversation: "Vorherige Unterhaltung",
  chooseMode: "Modus wählen",
  chooseModel: "Modell wählen",
  chooseEffort: "Aufwand wählen",

  plan: "Plan",
  planDone: "Fertig",
  context: (used, size) => `${used.toLocaleString(locale)} von ${size.toLocaleString(locale)} Tokens`,
  contextTitle: "Platz in der Unterhaltung und Limits",
  memory: "Platz in der Unterhaltung",
  cost: "Kosten der Unterhaltung",
  price: ({ amount, currency }) =>
    amount < 0.01
      ? `< ${(0.01).toLocaleString(locale, { style: "currency", currency })}`
      : amount.toLocaleString(locale, { style: "currency", currency }),
  limits: "Limits des Abos",
  tight: (percent) =>
    percent === null || percent >= 100 ? "Limit erreicht" : `Limit zu ${Math.round(percent)} % erreicht`,
  period: { PT5H: "5 Stunden", P7D: "7 Tage" },
  resets: (date) => `Beginnt neu ${at(date)}`,

  settings: "Einstellungen",
  settingsPages: {
    general: "Allgemein",
    appearance: "Darstellung",
    keys: "Tastenkürzel",
    memory: "Gedächtnis",
    skills: "Skills",
    tools: "Tools",
    agents: "Agenten",
    security: "Berechtigungen",
  },
  forAgents: "Deine Agenten",
  interfaceLanguage: "Sprache der Oberfläche",
  interfaceLanguageNote: "Nur für Semper. Die Agenten behalten ihre eigene.",
  talks: "Unterhaltungen",
  viewShown: "Ansicht der Agentenarbeit",
  sendWith: "Nachricht senden mit",
  sendKeys: { enter: "Eingabe", ctrl: "Strg+Eingabe" },
  sendNotes: { enter: "Umschalt+Eingabe beginnt eine neue Zeile.", ctrl: "Eingabe beginnt eine neue Zeile." },
  computer: "Computer",
  shell: "Programm für Terminals",
  shellNote: "Für die Terminals, die du öffnest. Agenten haben ihre eigenen.",
  shellAuto: (name) => (name ? `Automatisch (${name})` : "Automatisch"),
  commandPrompt: "Eingabeaufforderung",
  systemLanguage: "Wie Windows",
  memoryNote:
    "Was sich deine Agenten von einer Unterhaltung zur nächsten merken: Sie schlagen vor, du entscheidest. Nützliche Notizen gehen an den Anbieter des Modells: Schreib keine Passwörter oder Schlüssel hinein.",
  searchNotes: "Gedächtnis durchsuchen",
  newNote: "Neue Notiz",
  noNotes: "Noch nichts hier. Schreib eine Notiz, oder sag einem Agenten „Merk dir, dass…“.",
  noNoteFound: "Keine Notiz enthält diese Wörter.",
  noteTitle: "Das Wichtigste in einer Zeile",
  noteText: "Die Einzelheiten, und warum",
  noteScope: "Für",
  everyProject: "Alle Projekte",
  deleteNote: "Löschen",
  deleteNoteConfirm: "Endgültig löschen",
  whoRemembers: "Agenten, die das Gedächtnis nutzen",
  childTitle: "Der Agent möchte eine weitere Unterhaltung öffnen",
  childName: "Titel",
  childBrief: "Ihr Auftrag",
  childNote: (apart) =>
    `Sie läuft für sich weiter, und ihr Ergebnis kommt hierher zurück. ${apart ? "Die Kopie beginnt beim letzten Commit: Was noch nicht darin ist, fehlt dort." : "Beide Agenten arbeiten dann in denselben Dateien."}`,
  byAgent: "Vom Agenten einer anderen Unterhaltung geschrieben",
  byAgentOf: (title) => `Vom Agenten von „${title}“ geschrieben`,
  childOpen: "Öffnen",
  childHere: "Hier erledigen",
  childOpened: "Von hier geöffnete Unterhaltung",
  childReport: "Antwort des Agenten",
  childCut: "Vor dem Ende unterbrochen",
  childSilent: "Der Agent hat nichts gesagt.",
  childGone: "Unterhaltung gelöscht",
  childFrom: (title) => `Geöffnet aus „${title}“`,
  childrenOf: (title) => `Geöffnet aus „${title}“`,
  letterTitle: "Der Agent möchte einer anderen Unterhaltung schreiben",
  letterTo: "An",
  letterChoose: "Unterhaltung auswählen",
  letterText: "Nachricht",
  letterNamed: (name) => `Der Agent hat „${name}“ angegeben.`,
  letterNote: (agent) =>
    `${agent} erhält diese Nachricht, und die Antwort kommt hierher zurück. Danach können sie sich ohne neue Rückfrage schreiben, höchstens 3 Nachrichten, bis du hier wieder schreibst.`,
  letterSent: "Nachricht gesendet",
  keepTitle: "Der Agent möchte sich das merken",
  keepNote: "Du kannst es vor dem Behalten korrigieren. Danach können alle deine Agenten es nutzen.",
  keep: "Behalten",
  replaces: "Ersetzt:",
  noteProblem: (reason) => {
    switch (reason) {
      case "note_exists":
        return "Eine andere Notiz hat schon diesen Titel. Ändere den Titel, oder bearbeite die andere Notiz.";
      case "note_empty":
        return "Titel und Text dürfen nicht leer sein.";
      case "note_long":
        return "Das ist zu lang für eine Notiz. Behalte nur einen Punkt, oder mach mehrere Notizen daraus.";
      default:
        return reason;
    }
  },
  skillsNote:
    "Ein Skill ist eine Anleitung für eine Art von Aufgabe. Hier hinzugefügt, steht er allen deinen Agenten ab ihrem nächsten Start zur Verfügung.",
  addSkill: "Aus einem Ordner hinzufügen",
  noSkills:
    "Noch nichts hier. Finde einen Skill im Internet oder wähle einen Ordner mit einer Datei SKILL.md.",
  skillsFound: "Gefunden",
  rowsOn: "Aktiv",
  rowsOff: "Nicht aktiv",
  searchSkill: "Skill suchen",
  readSkill: "Lesen",
  readAgain: "Schon hinzugefügt, neu lesen",
  acceptSkill: "Hinzufügen",
  replaceSkill: "Meinen ersetzen",
  deleteSkill: "Löschen",
  deleteSkillConfirm: "Endgültig löschen",
  backToList: "Zurück",
  skillFiles: (count) =>
    count === 1 ? "1 weitere Datei" : `${count.toLocaleString(locale)} weitere Dateien`,
  skillAsks: "Neben seinem Text legt dieser Skill Folgendes fest. Der Agent kann es ohne Rückfrage befolgen:",
  findSkill: "Skill finden",
  findSkillNote: "Such dir auf skills.sh einen Skill aus und füge hier seinen Link ein. Links zu GitHub gehen auch. Lies ihn, bevor du ihn hinzufügst: Dort kann jeder veröffentlichen.",
  openSkillSite: "skills.sh öffnen",
  skillLink: "Link des Skills",
  skillProblem: (reason) => {
    if (reason.startsWith("no_skill"))
      return "Hier ist kein Skill. Nötig ist eine Datei SKILL.md, die mit Name und Beschreibung beginnt.";
    if (reason.startsWith("skill_big"))
      return "Dieser Skill ist zu groß: höchstens 2.000 Dateien und 100 MB.";
    if (reason.startsWith("skill_busy"))
      return "Ein Programm verwendet diesen Skill. Schließ den Agenten, der ihn nutzt, und versuch es noch einmal.";
    return reason;
  },
  inAgents: "Schon in deinen Agenten",
  inAgentsNote:
    "Du hast sie nur in einem Agenten installiert. Füge sie hier hinzu, damit alle sie bekommen: Der Agent behält seine eigenen.",
  addAll: "Alle hinzufügen",
  connectorsNote:
    "Ein MCP-Server gibt deinen Agenten Tools: deine Notizen durchsuchen, eine Datenbank lesen… Hier hinzugefügt, steht er allen ab ihrem nächsten Start zur Verfügung. Ein lokaler Server läuft mit deinen Rechten: Füg nur solche hinzu, die du kennst.",
  addConnector: "Server hinzufügen",
  offersTitle: "Katalog",
  offersNote:
    "Sie stammen aus dem öffentlichen Katalog von GitHub, die mit den meisten Sternen zuerst. Semper hat sie nicht geprüft: Sieh nach, von wem er ist, bevor du ihn hinzufügst.",
  offersSearch: "Name eines Dienstes oder ein englisches Wort: calendar, database…",
  offersNone:
    "Nichts gefunden. Der Katalog ist auf Englisch: Versuch es mit einem Wort wie „calendar“ oder dem Namen des Dienstes.",
  offersPlace: "Wo er läuft",
  offersPlaces: { all: "Alle", online: "Online", local: "Auf diesem PC" },
  offersOwn: "Vom Dienst selbst",
  offersOwnHint: "Wer ihn veröffentlicht, heißt wie der Dienst. Das ist ein Hinweis, keine Garantie.",
  offerPage: "Seite auf GitHub ansehen",
  offerAdded: "Schon hinzugefügt",
  offersMore: "Mehr anzeigen",
  stars: (count: number) => `${count.toLocaleString(locale)} ${count === 1 ? "Stern" : "Sterne"}`,
  noConnectors: "Noch kein Server.",
  connectorReach: "Befehl oder Adresse",
  connectorReachExample: "npx -y name-des-servers",
  connectorReachNote:
    "Du kannst auch die JSON-Konfiguration von der Seite des Servers einfügen: Der Rest füllt sich von selbst aus.",
  connectorName: "Name",
  account: "Konto",
  signIn: "Anmelden",
  signOut: "Abmelden",
  agentLogin: {
    looking: "Konto wird geprüft…",
    signed_in: "Angemeldet",
    signed_out: "Nicht angemeldet",
    not_needed: "Kein Konto nötig",
    unknown: "Der Agent sagt nicht, ob du angemeldet bist",
  },
  signOutEverywhere: "Überall abmelden",
  signOutNote: "Der Agent vergisst dieses Konto, auch außerhalb von Semper.",
  signedIn: "angemeldet",
  signInNote: "Wenn der Dienst Konten hat, melde dich im Browser an: Du musst keinen Schlüssel kopieren.",
  stopSignIn: "Abbrechen",
  signingIn: "Schließ die Anmeldung im Browser ab und komm dann hierher zurück.",
  signedInNote: "Du bist angemeldet. Der Zugang bleibt im Windows-Tresor: Agenten gehen über Semper und sehen ihn nie.",
  signInDone: "Fertig. Du kannst diese Seite schließen und zu Semper zurückkehren.",
  signInFailed: "Die Anmeldung hat nicht geklappt. Den Grund erfährst du in Semper.",
  connectorVariables: "Variablen",
  connectorHeaders: "Header",
  secretName: "Name",
  secretValue: "Wert",
  secretKept: "Gespeichert, unverändert",
  addSecret: "Schlüssel hinzufügen",
  secretsNote:
    "Die Werte bleiben im Windows-Tresor und gehen nur an den Server, über den Agenten. Schreib keinen Schlüssel in den Befehl.",
  tryConnector: "Testen",
  trying: "Verbindung wird hergestellt… Beim ersten Mal wird eventuell ein Programm heruntergeladen.",
  savedOff: (problem) => `Gespeichert, aber ausgeschaltet, weil der Test fehlgeschlagen ist. ${problem}`,
  toolsFound: (count) =>
    count === 0
      ? "Der Server antwortet, bietet aber keine Tools."
      : count === 1
        ? "Der Server antwortet: 1 Tool"
        : `Der Server antwortet: ${count} Tools`,
  oneAtATime: (names) =>
    `Diese Konfiguration enthält ${names.length} Server (${names.join(", ")}). Hier ist der erste: Füg die anderen einzeln hinzu.`,
  connectorProblem: (reason) => {
    const [code = "", ...rest] = reason.split("\n");
    const more = rest.join("\n").trim();
    const known: Record<string, string> = {
      bad_name: "Nötig ist ein kurzer Name aus Kleinbuchstaben, Ziffern und Bindestrichen.",
      name_taken: "Dieser Name ist schon vergeben. Wähle einen anderen.",
      program_missing: "Programm nicht gefunden. Gib den Namen eines installierten Programms oder den vollständigen Pfad an.",
      bad_command: "Dieser Befehl kann nicht ausgeführt werden.",
      bad_address: "Nötig ist eine Adresse mit https://, oder mit http://, wenn sie auf diesem PC liegt.",
      bad_secret: "Ein Schlüssel hat keinen Namen, oder sein Name oder Wert enthält ein unzulässiges Zeichen.",
      secret_missing: "Ein Schlüssel ist nicht mehr im Windows-Tresor. Gib ihn noch einmal ein.",
      secret_long: "Ein Wert ist zu lang für den Windows-Tresor.",
      server_ended: "Das Programm wurde beendet, ohne zu antworten.",
      server_unreachable: "Diese Adresse ist nicht erreichbar.",
      catalog_away: "Der Katalog von GitHub antwortet nicht. Du kannst einen Server weiterhin von Hand hinzufügen.",
      server_silent: "Der Server antwortet nicht wie ein MCP-Server.",
      server_refuses: "Der Server verweigert den Zugriff. Melde dich bei deinem Konto an, oder gib einen Schlüssel an.",
      account_missing: "Die Anmeldung bei diesem Dienst gilt nicht mehr. Melde dich noch einmal an.",
      sign_in_none: "Dieser Dienst bietet keine Anmeldung mit einem Konto. Vielleicht braucht er einen Schlüssel.",
      sign_in_closed:
        "Dieser Dienst akzeptiert nur Apps, die er schon kennt. Erstelle auf seiner Website einen Schlüssel und füg ihn hier hinzu.",
      sign_in_refused: "Du hast den Zugriff im Browser abgelehnt.",
      sign_in_late: "Die Anmeldung hat zu lange gedauert. Versuch es noch einmal.",
      sign_in_failed: "Die Anmeldung hat nicht geklappt.",
    };
    const found = Object.keys(known).find((key) => code.startsWith(key));
    const text = found ? known[found]! : code.replace(/^server_status /, "Antwort des Servers: ");
    return more ? `${text}\n${more}` : text;
  },
  agentsNote:
    "Ein Agent ist ein Programm auf deinem PC, mit eigenem Konto. Semper startet ihn und zeigt dir, was er tut. Klick auf einen Agenten, um ihn einzustellen.",
  commonFile: "Für alle Agenten",
  commonFileNote:
    "Deine Regeln für alle Projekte, anfangs leer. Die Regeln eines Projekts haben Vorrang.",
  addAgent: "Agent hinzufügen",
  addAgentNote:
    "Wähl einen Agenten aus der offiziellen Liste. Ist er noch nicht auf diesem Computer, hilft dir Semper beim Installieren. Danach meldest du dich einmal an.",
  searchAgent: "Agent suchen",
  otherAgent: "Anderer Agent",
  agentFound: "Installiert",
  agentHalf: "Installiert, außer der Verbindung zu Semper",
  agentReady: "Bereit",
  withVersion: (name: string, version: string) => `${name} ${version}`,
  update: "Aktualisieren",
  updateReady: "Neue Version",
  updateWaits: "Wartet, bis der Agent fertig ist…",
  updating: "Wird aktualisiert…",
  updateSkip: "Diese Version nicht",
  agentOff: "Ausgeschaltet",
  agentMissing: "Programm nicht gefunden",
  agentToInstall: "Von seiner Website zu installieren. Semper sieht ihn, sobald Windows seinen Befehl kennt.",
  tryAgain: "Erneut versuchen",
  agentName: "Name",
  agentProgram: "Programm",
  agentProgramNote:
    "Leer lassen für das übliche Programm. Sonst der Name eines installierten Programms oder der vollständige Pfad.",
  agentCommand: "Befehl",
  agentCommandNote: "Das Programm und seine Optionen. Es muss ACP sprechen, die gemeinsame Sprache der Agenten.",
  myAccount: "Mein Konto",
  myProviders: "Meine Anbieter",
  provider: "Anbieter",
  sellerOf: (name: string) => `über ${name}`,
  otherMakers: "Andere",
  providers: "Anbieter",
  recentModels: "Zuletzt verwendet",
  searchModel: "Modell suchen",
  noProvider: "Noch keiner. Füg einen hinzu, um Modelle zu haben.",
  addProvider: "Anbieter hinzufügen",
  addProviderThere: (agent: string) => `${agent} fragt in einem eigenen Fenster danach.`,
  searchProvider: "Anbieter suchen",
  otherProvider: "Anderer Dienst",
  otherProviderNote: "Jeder Dienst, der wie OpenAI spricht, im Internet oder auf diesem PC.",
  modelsCount: (count: number) => (count === 1 ? "1 Modell" : `${count} Modelle`),
  keyInVariable: (name: string) => `Schlüssel der Variable ${name}`,
  onThisComputer: "auf diesem PC",
  providerFields: { key: "Schlüssel", address: "Adresse", name: "Name", models: "Modelle" } as Record<string, string>,
  optional: "(optional)",
  providerModelsNote: "Durch Kommas getrennt. Nur wenn der Dienst sie nicht auflistet.",
  providerKeyNote: (agent: string) => `Semper gibt den Schlüssel an ${agent} weiter, der ihn prüft und aufbewahrt. Semper behält ihn nicht.`,
  keyTried: "Wird geprüft…",
  keyNotChecked: (reason: string) => `Der Schlüssel ist gespeichert, konnte aber nicht geprüft werden. ${reason}`,
  providerSaid: {
    refused: "Der Schlüssel wird abgelehnt.",
    needs_key: "Dieser Dienst verlangt einen Schlüssel.",
    no_models: "Dieser Dienst listet seine Modelle nicht auf. Schreib ihre Namen.",
    unprotected: "Diese Adresse ist nicht verschlüsselt: Der Schlüssel könnte unterwegs gelesen werden.",
  } as Record<string, string>,
  keepAnyway: "Trotzdem fortfahren",
  removeProvider: "Diesen Anbieter vergessen",
  moreSettings: "Weitere Einstellungen",
  modeNote: "Was der Agent tut, ohne dich zu fragen",
  ownSettingsNote:
    "Was du in diesem Agenten außerhalb von Semper einstellst, gilt auch hier, samt Berechtigungen, und umgekehrt. Neue Unterhaltungen berücksichtigen es.",
  ownFiles: { settings: "Einstellungen", rules: "Persönliche Anweisungen" },
  notJson: (reason: string) => `Diese Datei wurde nicht gespeichert: Sie ist kein gültiges JSON, der Agent könnte sie nicht lesen. (${reason})`,
  agentStart: "Zu Beginn einer Unterhaltung",
  agentStartUnknown: "Die Auswahl erscheint hier nach einer ersten Unterhaltung mit diesem Agenten.",
  startSame: "Wie beim letzten Mal",
  startUsual: "Wie im Agenten",
  settingName: { mode: "Modus", model: "Modell", thought_level: "Aufwand" },
  agentLaunch: "Start",
  addVariable: "Variable hinzufügen",
  agentVariablesNote:
    "Der Agent bekommt sie bei jedem Start, wenn sein Hersteller es verlangt: ein Schlüssel, ein anderes Konto. Windows bewahrt die Werte auf.",
  otherAccount: "Weiteres Konto hinzufügen",
  otherAccountNote: "Derselbe Agent ein zweites Mal, mit eigenen Einstellungen",
  agentInstall: "Dieses Programm ist auf diesem PC nicht installiert, oder Semper findet es nicht.",
  agentSite: "Website öffnen",
  agentProblem: (reason) => {
    const known: Record<string, string> = {
      sign_in_none: "Der Agent bietet diese Art der Anmeldung nicht mehr an.",
      sign_in_late: "Die Anmeldung hat zu lange gedauert. Versuch es noch einmal.",
      elsewhere_empty: "Der Agent hat nichts von dieser Unterhaltung geliefert.",
      elsewhere_known: "Diese Unterhaltung ist schon in Semper.",
      untrusted: "Du vertraust diesem Ordner noch nicht.",
      agent_off:
        "Dieser Agent ist ausgeschaltet. Schalte ihn unter Einstellungen → Agenten ein, oder übergib die Unterhaltung einem anderen.",
      agent_absent: "Programm nicht gefunden. Einstellungen → Agenten zeigt, wie du es installierst.",
      update_failed: "Die Aktualisierung ist fehlgeschlagen. Schließe die anderen Fenster, in denen dieser Agent offen ist, und versuche es noch einmal.",
      link_failed: "Was Semper mit diesem Agenten verbindet, konnte nicht heruntergeladen werden. Dafür braucht es einmalig Node.js und Internet. Versuche es dann noch einmal.",
      no_agent:
        "Diesen Agenten gibt es nicht mehr. Übergib die Unterhaltung einem anderen, oder füg ihn unter Einstellungen → Agenten wieder hinzu.",
      bad_name: "Nötig ist ein Name mit höchstens 40 Zeichen und mindestens einem Buchstaben von A bis Z oder einer Ziffer.",
      program_missing: "Programm nicht gefunden. Gib den Namen eines installierten Programms oder den vollständigen Pfad an.",
      bad_command: "Dieser Befehl kann nicht ausgeführt werden.",
      bad_variable: "Name oder Wert einer Variable enthält ein unzulässiges Zeichen.",
      variable_taken: "Semper setzt diese Variable schon selbst.",
      secret_missing: "Ein Wert ist nicht mehr im Windows-Tresor. Gib ihn noch einmal ein.",
      secret_long: "Ein Wert ist zu lang für den Windows-Tresor.",
    };
    const code = Object.keys(known).find((key) => reason === key || reason.endsWith(`: ${key}`));
    return code ? reason.slice(0, -code.length) + known[code] : reason;
  },
  openFolder: "Ordner öffnen",
  theme: "Design",
  themeMode: "Hell oder dunkel",
  themes: { system: "Wie Windows", light: "Hell", dark: "Dunkel" },
  themeNotes: {
    system: "Semper wechselt mit Windows: Wähle für jeden Fall ein Design.",
    light: "Immer hell.",
    dark: "Immer dunkel.",
  },
  whenWindows: { light: "Wenn Windows hell ist", dark: "Wenn Windows dunkel ist" },
  fonts: "Schriften",
  font: "Schrift",
  fontSize: "Größe",
  zones: {
    interface: "Oberfläche",
    mine: "Deine Nachrichten",
    replies: "Antworten der Agenten",
    code: "Code",
    terminal: "Terminal",
  },
  zoneNotes: {
    interface: "Menüs, Listen und Buttons",
    mine: "Was du schreibst",
    replies: "Was dir die Agenten antworten",
    code: "Dateien, Änderungen, Befehle",
    terminal: "Die Terminals, die du öffnest",
  },
  usualFont: "Standard",
  asZone: (zone) => `Wie „${zone}“`,
  sameSize: (size) => `Gleich (${size} px)`,
  monoFonts: "Feste Breite",
  otherFonts: "Andere",
  sample: {
    title: "Beispiel: eine Unterhaltung mit diesen Schriften",
    mine: "Füg die Summe des Warenkorbs hinzu.",
    replies: "Fertig: Die Summe folgt jeder Änderung der Menge.",
  },
  motion: "Bewegung",
  still: "Animationen reduzieren",
  stillNote: "Nichts gleitet oder dreht sich. Sonst folgt Semper der Einstellung von Windows.",
  resetLook: "Darstellung zurücksetzen",
  notifications: "Benachrichtigungen",
  notifyDone: "Benachrichtigen, wenn ein Agent fertig ist",
  notifyAsking: "Benachrichtigen, wenn ein Agent auf meine Entscheidung wartet",
  notifySound: "Mit Ton",
  awake: "Energiesparmodus während der Arbeit verhindern",
  awakeNote: "Solange ein Agent arbeitet, bleibt der Computer an. Der Bildschirm kann trotzdem ausgehen.",
  trustedFolders: "Vertrauenswürdige Ordner",
  searchAllowed: "Ordner oder Website suchen",
  trustedFoldersNote:
    "Wenn du einen entfernst, fragt Semper dich erneut, bevor ein Agent darin arbeitet.",
  readableSites: "Websites, die der Agent immer lesen darf",
  readableSitesNote: "Wenn du eine entfernst, muss der Agent dich wieder fragen.",
  none: "Keine.",
  remove: "Entfernen",

  trustTitle: "Vertraust du diesem Ordner?",
  trustText:
    "Der Agent liest den Inhalt und wendet die Einstellungen darin an, auch automatische Befehle. Wenn du nicht weißt, woher der Ordner stammt, mach nicht weiter.",
  trust: "Diesem Ordner vertrauen",
  cancel: "Abbrechen",

  placeholder: "Beschreib, was du tun möchtest",
  takeNext: "Diesen Vorschlag übernehmen (→)",
  placeholderRunning: "Schreib, um deine Anfrage zu präzisieren, während er arbeitet",
  send: "Senden",
  dictate: "Diktieren",
  dictateNow: "Ich höre zu …",
  dictateEnd: "Gesagtes aufschreiben (Esc zum Verwerfen)",
  dictateWriting: "Gesagtes wird aufgeschrieben…",
  dictation: "Diktat",
  dictationNote: (bytes) =>
    `Das Modell, das deine Stimme versteht, belegt ${Math.round(bytes / 1e6)} MB auf diesem PC. Entfernst du es, wird es dir beim nächsten Mal wieder angeboten.`,
  dictationFirst: (bytes) =>
    `Zum Diktieren muss Semper zuerst das Modell herunterladen, das deine Stimme versteht: ${Math.round(bytes / 1e6)} MB, nur einmal. Danach passiert alles auf diesem PC: Deine Stimme wird weder gesendet noch gespeichert.`,
  dictationGet: "Herunterladen",
  dictationFailed: (why) => `Der Download hat nicht geklappt: ${why}`,
  nothingHeard: "Es war nichts zu hören. Prüf, ob in Windows das richtige Mikrofon ausgewählt ist.",
  noMicrophone: "Kein Mikrofon an diesem PC.",
  microphoneRefused:
    "Windows lässt Semper nicht zuhören. In den Einstellungen von Windows: Datenschutz und Sicherheit, dann Mikrofon.",
  sendLater: "Senden, sobald er fertig ist",
  later: "Nachrichten für später",
  laterAt: (date) => `Macht ${at(date)} von selbst weiter`,
  laterNow: "Jetzt senden",
  laterChange: "Nachricht zurückholen und ändern",
  laterRemove: "Nicht mehr senden",
  laterFiles: "Angehängte Dateien",
  resumeOffer: (date) => `Von selbst weitermachen ${at(date)}`,
  resumeText: "Das Limit meines Kontos ist aufgehoben. Mach da weiter, wo du aufgehört hast.",
  add: "Hinzufügen",
  foldersWith: (name: string) => `Weitere Ordner von „${name}“`,
  folderCount: (count) => `${count} Ordner in diesem Projekt`,
  addFolder: "Ordner hinzufügen",
  addFolderTo: (name: string) => `Ordner zu ${name} hinzufügen`,
  removeFolder: (name) =>
    `„${name}“ aus dem Projekt entfernen. Die Dateien bleiben, wo sie sind.`,
  folderOverlap: "Dieser Ordner enthält schon einen Ordner des Projekts oder liegt in einem.",
  addImage: "Datei hinzufügen",
  removeImage: "Diese Datei entfernen",
  badImage: "Diese Datei konnte nicht gelesen werden.",
  pastedText: (lines) => `Eingefügter Text, ${lines} ${lines === 1 ? "Zeile" : "Zeilen"}`,
  removePasted: "Aus der Nachricht entfernen",
  insertPasted: "In den Text übernehmen",
  toEnd: "Zum Ende",
  newBelow: "Unten geht es weiter",
  background: "Im Hintergrund",
  backgroundDone: "Fertig",
  backgroundMore: (count) => `und ${count} weitere`,
  model: "Modell",
  usualModel: "Sein übliches Modell",
  workKind: { agent: "Subagent", command: "Befehl" },
  workState: { ended: "fertig", failed: "fehlgeschlagen", stopped: "gestoppt" },
  look: "Ansehen",
  noOutput: "Noch nichts.",
  duration: (time) => {
    const seconds = Math.max(0, Math.round(time / 1000));
    if (seconds < 60) return `${seconds} s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min ${seconds % 60} s`;
    return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  },
  agent: "Agent",
  stop: "Stoppen",
  stopping: "Wird gestoppt…",
  working: "Der Agent arbeitet",
  seeWork: "Ansehen, was er tut",
  /** Said by the agent, when it does not say it itself. */
  doing: {
    think: "Ich denke nach",
    sums: "Ich fasse die Unterhaltung zusammen, um Platz zu schaffen",
    answer: "Ich schreibe meine Antwort",
    wait: "Ich brauche dich",
    read: (file?: string) => (file ? `Ich lese ${file}` : "Ich lese"),
    write: (file?: string) => (file ? `Ich schreibe in ${file}` : "Ich schreibe"),
    remove: (file?: string) => (file ? `Ich lösche ${file}` : "Ich lösche eine Datei"),
    move: (file?: string) => (file ? `Ich verschiebe ${file}` : "Ich verschiebe eine Datei"),
    search: (words?: string) => (words ? `Ich suche „${words}“` : "Ich suche in den Dateien"),
    fetch: (words?: string) => (words ? `Ich schlage nach: ${words}` : "Ich sehe im Web nach"),
    run: "Ich führe einen Befehl aus",
    use: (name: string) => `Ich benutze ${name}`,
  },
  closeAgent: "Agent schließen",
  emptyConversation: "Schreib deine erste Nachricht, um den Agenten in diesem Ordner zu starten.",

  thought: "Überlegung",
  nextView: "Ansicht wechseln",
  views: { normal: "Kompakt", thinking: "Überlegungen", detailed: "Ausführlich" },
  viewNotes: {
    normal: "Die Arbeit des Agenten steht in einer Zeile zwischen zwei Nachrichten.",
    thinking: "Wie die kompakte Ansicht, mit den Überlegungen des Agenten.",
    detailed: "Jede Aktion mit ihrem Ergebnis, und die Überlegungen.",
  },
  beside: "Daneben öffnen",
  besideHint: "Alt + Klick in der Liste, oder zieh sie daneben",
  leave: "Diese Hälfte schließen",
  duplicate: "Duplizieren",
  duplicating: "Wird dupliziert…",
  copyOf: (title) => `${title} (Kopie)`,
  goBack: "Hierher zurückgehen",
  goBackTitle: "Vor diese Nachricht zurückgehen?",
  goBackText:
    "Diese Nachricht und alles danach verschwinden aus der Unterhaltung, und der Agent vergisst sie. Die Nachricht kommt zurück ins Eingabefeld.",
  goBackNoFiles: "Der damalige Zustand der Dateien ist nicht bekannt: Sie ändern sich nicht.",
  goBackFiles: (count) => `Auch ${files(count)} zurücksetzen`,
  goBackFilesNote:
    "Dazu gehört alles, was sich seit dieser Nachricht im Projekt geändert hat, auch wenn es nicht vom Agenten kommt.",
  goBackConfirm: "Zurückgehen",
  duplicateHere: "Behalten und duplizieren",
  duplicateHereNote:
    "„Behalten und duplizieren“ lässt diese Unterhaltung, wie sie ist, und öffnet eine weitere, die vor dieser Nachricht endet.",
  oneMoment: "Einen Moment…",
  branchProblem: (reason) => {
    switch (reason) {
      case "busy":
        return "Möglich, sobald der Agent fertig ist.";
      case "no_point":
        return "Der Agent findet diese Nachricht nicht sicher in seinem Gedächtnis. Es wurde nichts geändert. Versuch es mit einer anderen Nachricht.";
      case "untrusted":
        return "Du vertraust diesem Ordner nicht mehr. Sende eine Nachricht, um ihm wieder zu vertrauen.";
      case "no_rewind":
        return "Dieser Agent kann noch nicht zu einer bestimmten Nachricht zurückgehen. Du kannst die ganze Unterhaltung duplizieren, über ihr Menü in der Liste.";
      case "no_branch":
        return "Dieser Agent kann weder zurückgehen noch duplizieren.";
      case "apart":
        return "Eine Unterhaltung, die in ihrer eigenen Kopie des Projekts arbeitet, kann noch nicht dupliziert werden.";
      case "changed":
        return "Eine Datei hat sich inzwischen geändert. Es wurde nichts verändert. Versuch es noch einmal.";
      default:
        return reason;
    }
  },
  activity: ([first = "", ...rest]) =>
    rest.length === 0
      ? first
      : `${first} und ${rest.length} ${rest.length === 1 ? "weitere Aktion" : "weitere Aktionen"}`,
  missed: (count) => `${count} nicht abgeschlossen`,
  toolStatus: {
    pending: "wartet",
    in_progress: "läuft",
    completed: "fertig",
    failed: "nicht abgeschlossen",
    interrupted: "unterbrochen",
  },

  permissionFrom: (agent) => `Der Subagent „${agent}“ wartet auf deine Entscheidung`,
  permissionMore: (count) =>
    count === 1 ? "1 weitere Anfrage folgt" : `${count} weitere Anfragen folgen`,
  asks: {
    run: "Diesen Befehl ausführen?",
    change: (file: string) => `${file} ändern?`,
    changeMany: (count: number) => `${files(count)} ändern?`,
    create: (file: string) => `${file} erstellen?`,
    remove: (file?: string) => (file ? `${file} löschen?` : "Eine Datei löschen?"),
    move: (file?: string) => (file ? `${file} verschieben?` : "Eine Datei verschieben?"),
    read: (file?: string) => (file ? `${file} lesen?` : "Diese Dateien lesen?"),
    web: "Im Web nachsehen?",
    use: (name: string) => `${name} benutzen?`,
    other: "Diese Aktion erlauben?",
  },
  showAll: (lines: number) => `Alles anzeigen (${lines} Zeilen)`,
  approvePlan: "Diesem Plan zustimmen?",
  siteTitle: (site, access) =>
    access === "read" ? `Darf der Agent ${site} sehen?` : `Darf der Agent auf ${site} handeln?`,
  siteNote: {
    read: "Er sieht die Seiten dieser Website wie du, auch deine Konten, wenn du in der Vorschau angemeldet bist.",
    act: "Er kann auf dieser Website für dich klicken und schreiben. Passwörter und Karten bleiben deine Sache.",
  },
  siteOnce: "In dieser Unterhaltung, 24 h",
  siteAlways: "Diese Website immer erlauben",
  allow: "Erlauben",
  reject: "Ablehnen",

  replies: "Vorgeschlagene Antworten",
  advised: "Empfohlen",
  repliesKeys: "Die erste nehmen, wenn nichts geschrieben ist",
  questionStep: (step, all) => `${step} von ${all}`,
  questionNext: "Weiter",
  questionBack: "Vorherige Frage",
  questionTitle: "Der Agent hat eine Frage an dich",
  openPage: "Seite öffnen",
  on: "An",
  off: "Aus",
  /** How many choices the agent wants. */
  howMany: (least: number, most: number | null) =>
    most === null ? `Mindestens ${least}` : least === 0 ? `Höchstens ${most}` : `${least} bis ${most}`,
  compacted: "Die Unterhaltung wurde zusammengefasst, um Platz zu schaffen.",
  reply: "Antworten",
  skip: "Überspringen",

  project: "Projekt",
  projectReading: "Projekt wird gelesen…",
  understand: "Dieses Projekt verstehen",
  understandNamed: (name) => `${name} verstehen`,
  understandAgain: "Seite neu erstellen",
  projectWhy: "Das bekommst du hier, auf einer Seite:",
  projectGets: [
    "wozu es dient, in wenigen Sätzen",
    "ein Diagramm seiner Teile und ihrer Verbindungen, das bis zum Code führt",
    "ein Beispiel, Schritt für Schritt, was bei der Nutzung geschieht",
    "seine Befehle zum Installieren, Starten und Testen",
  ],
  projectEmpty: "Dieses Projekt ist noch leer. Mit den ersten Dateien gibt es hier etwas zu verstehen.",
  projectExplaining: "Diese Seite füllt sich von selbst.",
  projectStopped: "Die Analyse wurde vor dem Ende abgebrochen.",
  runIt: "Im Terminal öffnen",
  runNote: "Schreibt diesen Befehl in das Terminal von Semper. Die Eingabetaste führt ihn aus.",
  projectOutdated: "Die Ordner des Projekts haben sich seit dieser Analyse geändert.",
  projectFollow: "Unterhaltung ansehen",
  projectNoStart: "Das Projekt nennt keinen Befehl.",
  projectExplainNote: (agent) => `Mit ${agent}. Zählt zu deinem Verbrauch.`,
  projectRequest:
    "Analysiere dieses Projekt, um seine Seite „Verstehen“ zu füllen: wozu es dient, ein Diagramm seiner Architektur, ein Beispiel, das Schritt für Schritt zeigt, was bei der Nutzung geschieht, ein Diagramm seiner Daten, falls es welche in Tabellen speichert, und seine Befehle. Beginne mit project_parts, lies den Code, ohne etwas auszuführen oder zu ändern, und verwende dann project_explain. Wenn du diese Tools nicht hast, sag mir, dass ich eine neue Unterhaltung öffnen soll.",
  enterBlock: "In diesen Block gehen",
  enterBlockNote: "Oder Doppelklick darauf. Esc führt wieder hinaus.",
  explainBlock: "Zeigen, was darin ist",
  explainBlockAgain: "Diagramm neu erstellen",
  blockExplaining: "Das Diagramm erscheint von selbst.",
  blockRequest: (title: string, block: string) =>
    `Zeig das Innere des Blocks „${title}“ der Seite „Verstehen“. Beginne mit project_parts mit block: "${block}", lies seine Dateien, ohne etwas auszuführen oder zu ändern, und verwende dann project_detail mit demselben block. Wenn du diese Tools nicht hast, sag mir, dass ich eine neue Unterhaltung öffnen soll.`,
  projectBy: (agent, at) =>
    `Analysiert von ${agent} am ${new Date(at).toLocaleDateString(locale, { day: "numeric", month: "long" })}`,
  stale: "zu prüfen",
  staleNote: "Diese Zeilen haben sich seit der Erklärung geändert",
  projectFiles: (count, more) => `${more ? "Mehr als " : ""}${files(count)}`,
  languagesOther: "Andere",
  pulse: (count, last) => (count === 0 ? `Letzter Commit: ${last}` : `${commits(count)} in 30 Tagen, letzter: ${last}`),
  languageShare: (name, share) => `${name} ${share < 1 ? "< 1" : Math.round(share)} %`,
  licence: "Lizenz",
  licenceNone: "Ohne Lizenz",
  licenceNoneNote: "Keine Lizenz gefunden. Wenn der Code nicht von dir ist, frag nach, bevor du ihn weiterverwendest.",
  licenceRead: "Lies die Lizenz, bevor du diesen Code weiterverwendest.",
  licenceWhat: {
    MIT: "Kurz gesagt: frei verwendbar, auch geändert oder verkauft, wenn der ursprüngliche Hinweis erhalten bleibt.",
    ISC: "Kurz gesagt: frei verwendbar, auch geändert oder verkauft, wenn der ursprüngliche Hinweis erhalten bleibt.",
    BSD: "Kurz gesagt: frei verwendbar, auch geändert oder verkauft, wenn der ursprüngliche Hinweis erhalten bleibt.",
    Apache:
      "Kurz gesagt: frei verwendbar, auch geändert oder verkauft, wenn die Hinweise bleiben und du deine Änderungen angibst.",
    MPL: "Kurz gesagt: frei verwendbar, aber Originaldateien, die du änderst, bleiben bei Weitergabe offen.",
    AGPL: "Kurz gesagt: Gibst du deine Version weiter oder bietest sie online an, muss ihr Code unter derselben Lizenz offen sein.",
    LGPL: "Kurz gesagt: als Bibliothek verwendbar; änderst du sie und gibst sie weiter, bleiben deine Änderungen offen.",
    GPL: "Kurz gesagt: Gibst du deine Version weiter, muss ihr Code unter derselben Lizenz offen sein.",
    Unlicense: "Kurz gesagt: ohne Bedingungen.",
  },
  projectMade: "Wie es aufgebaut ist",
  projectExport: "Diese Seite als Datei speichern, für jemanden ohne Semper",
  projectWorks: "Wie es funktioniert",
  projectKeeps: "Was es speichert",
  projectStart: "Befehle des Projekts",
  startIn: (folder) => `In ${folder}:`,
  widen: "Vergrößern",
  narrow: "Verkleinern",
  filesChanged: (count) => `${files(count)} geändert`,
  blockUses: "Verwendet:",
  blockUsedBy: "Verwendet von:",
  blockFiles: "Dateien:",
  linkTold: "laut dem Agenten",
  artifacts: "Artifacts",
  allArtifacts: "Alle Artifacts des Projekts",
  noArtifacts: "Noch nichts hier. Bitte den Agenten um eine Seite, ein Dokument oder ein Bild.",
  artifactKinds: { page: "Seite", text: "Dokument", image: "Bild" },
  versions: "Versionen",
  version: (number) => `Version ${number}`,
  backToVersion: "Zu dieser Version zurückkehren",
  exportAs: "Exportieren",
  exportPdf: "PDF",
  exportPicture: "Bild (PNG)",
  exportFile: (format: string) => `${format}-Datei`,
  exporting: "Wird exportiert…",
  exported: (name: string) => `Gespeichert: ${name}`,
  pointAt: "Dem Agenten ein Element zeigen",
  pointing: "Klicke auf das, was du ändern willst. Esc zum Abbrechen.",
  pointedAt: (where: string) => `das Element \`${where}\`:`,
  pageFailed: "Die Seite hat einen Fehler:",
  fixWithAgent: "Mit dem Agenten beheben",
  fixPage: "die Seite hat einen Fehler, behebe ihn.",
  draftKept: "Du hast Änderungen von Hand.",
  fullScreen: "Vollbild",
  openElsewhere: "Außerhalb von Semper öffnen",
  copyContent: "Inhalt kopieren",
  olderVersion: "Ältere Version",
  newerVersion: "Neuere Version",
  whatChanged: "Was sich geändert hat",
  pageWidth: "Breite der Seite",
  pageWidths: { fit: "Angepasst", phone: "Telefon", tablet: "Tablet", computer: "Computer" },
  keepVisual: "Behalten",
  keepVisualHint: "Zu den Artifacts des Projekts legen und daneben öffnen",
  noVisual: "Diese Darstellung kann nicht angezeigt werden.",
  artifactTalkAbout: (title, id) => `Zum Artifact „${title}“ (${id}): `,
  when: (at) =>
    new Date(at).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
  diagram: "Diagramm",
  diagramOpen: "Öffnen",
  diagramLarger: "Vergrößern (Strg + Mausrad)",
  diagramSmaller: "Verkleinern (Strg + Mausrad)",
  diagramWhole: "Alles zeigen",
  diagramWholeNote: "Das ganze Diagramm zeigen. Zum Verschieben ziehen.",
  diagramHint: "Klick auf einen Block für seine Erklärung und seinen Code.",
  diagramDeepHint:
    "Klick auf einen Block für seine Erklärung und seinen Code. Ein Doppelklick auf einen gestapelten Block führt hinein.",
  diagramLost: "Diese Zeilen haben sich seit dem Diagramm geändert. Öffne die Datei, oder bitte um ein neues Diagramm.",
  diagramNoCode: "Dieser Block liegt außerhalb des Codes dieses Projekts.",
  diagramPlanned: "Noch nicht programmiert",
  diagramNoneYet: "Dieser Teil ist noch nicht programmiert oder liegt außerhalb des Codes dieses Projekts.",
  diagramLinks: { main: "Hauptweg", side: "Andere Verbindungen", wait: "Warten auf jemanden" },
  diagramTalk: "Darüber reden",
  diagramChanged: (count) => (count === 1 ? "1 Block geändert" : `${count} Blöcke geändert`),
  diagramStale: (count, steps) =>
    count === 1
      ? `1 ${steps ? "Schritt" : "Block"} zu prüfen: Der Code hat sich geändert`
      : `${count} ${steps ? "Schritte" : "Blöcke"} zu prüfen: Der Code hat sich geändert`,
  tablesHint: "Klicke auf eine Tabelle, um ihren Zweck und ihren Code zu sehen. Eine Verbindung geht von ∞ zu 1: mehrere Zeilen auf einer Seite, nur eine auf der anderen.",
  statesHint: "Klicke auf einen Zustand, um seine Bedeutung und seinen Code zu sehen. Voller Punkt: der Anfang. Punkt im Ring: das Ende.",
  tableMore: (count) => (count === 1 ? "1 weitere Spalte" : `${count} weitere Spalten`),
  exchangeStep: (number, title, from, to) =>
    from === to ? `${number}. ${title}, ${from}` : `${number}. ${title}, ${from} an ${to}`,
  exchangeHint: "Klick auf einen Schritt für seine Erklärung und seinen Code.",
  exchangeNoCode: "Dieser Schritt liegt außerhalb des Codes dieses Projekts.",
  exchangeAnswer: "Antwort",
  exchangeAlways: "In jedem Fall",
  diagramTalkAbout: (block, diagram, source, steps) =>
    `${steps ? "Zum Schritt" : "Zum Block"} „${block}“ des Diagramms „${diagram}“${source ? ` (${source.path}:${source.line})` : ""}: `,
  andMore: (count) => `und ${count} weitere`,

  changes: "Änderungen",
  changesNote:
    "Alles, was sich im Projekt geändert hat, durch den Agenten, seine Befehle oder dich. Von Git ignorierte Dateien und solche über 10 MB sind nicht dabei.",
  changedBlocks: (count) => `${count} ${count > 1 ? "Blöcke" : "Block"} im Diagramm betroffen`,
  reviewed: "Geprüft",
  reviewNote: "Markiert diese Datei als geprüft und öffnet die nächste. Ändert sie sich, ist sie wieder zu prüfen.",
  reviewedOf: (read, all) => `${read} von ${all} geprüft`,
  unchanged: (count) => `${count} unveränderte ${count > 1 ? "Zeilen" : "Zeile"}`,
  showLines: "Anzeigen",
  undoPart: "Diese Stelle zurücksetzen",
  undoneLines: "1 Stelle zurückgesetzt.",
  folderGone: "Der Ordner dieser Unterhaltung ist nicht mehr da.",
  noChanges: "Keine Datei hat sich geändert.",
  changesUnknown: "Der Zustand des Ordners ist noch nicht bekannt: Er wird bei jeder Nachricht festgehalten.",
  since: "Seit",
  sinceWhat: { start: "Seit Beginn", message: "Letzte Nachricht" },
  changeKind: { added: "neu", deleted: "gelöscht" },
  undo: { added: "Diese Datei löschen", modified: "Zurücksetzen", deleted: "Diese Datei wiederherstellen" },
  undoAll: "Alles zurücksetzen",
  undoAllConfirm: (files) => (files > 1 ? `${files} Dateien zurücksetzen` : "Diese Datei zurücksetzen"),
  undoLocked: "Möglich, sobald der Agent fertig ist",
  undone: (count) => `${files(count)} zurückgesetzt.`,
  redo: "Änderungen wiederherstellen",
  restoreProblem: (reason) =>
    ({
      busy: "Ein Agent arbeitet in diesem Ordner. Warte, bis er fertig ist.",
      changed: "Eine dieser Dateien hat sich gerade geändert. Die Liste ist aktuell: Prüf sie und versuch es noch einmal.",
    })[reason] ?? reason,
  binary: "Diese Datei ist kein Text.",
  tooLong: "Es haben sich zu viele Zeilen geändert, um sie hier anzuzeigen.",
  onlyLineEnds: "Nur die Zeilenenden haben sich geändert.",
  otherEdits: "Weitere Bearbeitungen des Agenten",
  otherEditsNote:
    "Außerhalb des Projekts oder von Git ignoriert: Semper kann sie nicht zurücksetzen. Auch solche, die schon wieder beim Ausgangspunkt sind, stehen hier.",

  terminal: "Terminal",
  newTerminal: "Neues Terminal",
  endTerminal: "Dieses Terminal beenden",
  findInTerminal: "Im Terminal suchen",
  hide: "Ausblenden",
  noTerminal: "In dieser Unterhaltung ist kein Terminal offen.",
  quote: "In der Nachricht zitieren",

  preview: "Vorschau",
  address: "Adresse",
  back: "Vorherige Seite",
  reload: "Neu laden",
  openOutside: "Im Browser öffnen",
  startServer: "Starten",
  startingServer: "Wird gestartet…",
  stopServer: "Stoppen",
  serverRuns: "Lokaler Server läuft",
  logs: "Protokoll",
  loading: "Wird geladen…",
  previewHint: "Starte einen Server, oder gib die Adresse einer Website ein.",
  previewEmpty: "Gib die Adresse einer Website ein, oder bitte den Agenten, das Projekt in der Vorschau zu starten.",
  blockedPage: (url) => `Hier nicht geöffnet: ${url}`,
  newTab: "Neuer Tab",
  closeTab: "Tab schließen",
  agentTab: "Der Agent arbeitet in diesem Tab",
  siteAccess: {
    none: "Der Agent sieht diese Website nicht",
    read: "Der Agent kann diese Website sehen",
    act: "Der Agent kann diese Website sehen und dort handeln",
  },
  takeBack: "Entziehen",
  clearCookies: "Überall abmelden",
  clearCookiesNote: "Löscht Cookies und Daten aller Websites, die in der Vorschau geöffnet wurden",
  previewProblem: (reason) =>
    reason === "changed"
      ? "Der Befehl dieses Servers hat sich gerade geändert. Lies ihn noch einmal, bevor du ihn startest."
      : reason.includes("only opens web pages") || reason.includes("invalid")
        ? "Das ist nicht die Adresse einer Website."
        : reason.includes("too many tabs")
          ? "Es sind zu viele Tabs offen. Schließ einen."
          : reason,

  files: "Dateien",
  openFile: "Öffnen",
  showTree: "Ordner anzeigen",
  treeRight: "Ordner rechts",
  showIgnored: "Von Git ignorierte Dateien",
  wrapLines: "Lange Zeilen umbrechen",
  foldAll: "Alle Ordner schließen",
  copyPath: "Pfad kopieren",
  seeLook: "Vorschau",
  searchFile: "Datei suchen",
  reveal: "Im Explorer anzeigen",
  openWith: (editor) => `In ${editor} öffnen`,
  edit: "Bearbeiten",
  save: "Speichern",
  discardEdit: "Verwerfen",
  discardTitle: "Deine Änderungen verwerfen?",
  discardText: (file) => `Was du in ${file} geschrieben hast, geht verloren.`,
  unsavedEdits: "Noch nicht gespeichert",
  locked: {
    outside: "Diese Datei liegt nicht im Ordner der Unterhaltung.",
    format:
      "Diese Datei ist nicht in UTF-8 oder mischt verschiedene Zeilenenden. Sie hier zu speichern würde sie beschädigen.",
  },
  fileChanged:
    "Diese Datei hat sich geändert, während du sie bearbeitet hast. Hier siehst du, was deine Version an der gespeicherten ändern würde.",
  fileGone: "Diese Datei gibt es auf dem Datenträger nicht mehr. Deine Version ist noch da.",
  keepMine: "Meine Version behalten",
  takeTheirs: "Gespeicherte Version nehmen",
  notSaved: (reason) => `Die Datei wurde nicht gespeichert: ${reason}`,
  editorPhrases: {
    Find: "Suchen",
    Replace: "Ersetzen",
    next: "weiter",
    previous: "zurück",
    all: "alle",
    "match case": "Groß-/Kleinschreibung",
    regexp: "Regex",
    "by word": "ganzes Wort",
    replace: "ersetzen",
    "replace all": "alle ersetzen",
    close: "schließen",
  },
  comment: "Dein Kommentar für den Agenten",
  commentLine: (line) => `Zeile ${line} kommentieren`,
  addComment: "Zur Nachricht hinzufügen",
  commented: (path, line, removed, code, comment) =>
    `In \`${path}\`, Zeile ${line}${removed ? " (gelöscht)" : ""}:\n${code}\n${comment}`,
  notText: "Diese Datei ist zu groß oder kein Text.",
  notPlayed: "Semper kann diese Datei nicht oder nicht ganz abspielen.",
  openPlayer: "Im eigenen Player öffnen",
  unreadable: (path) => `${path} kann nicht gelesen werden.`,
  newFile: "neu",
  close: "Schließen",
  copy: "Kopieren",
  copied: "Kopiert",
  fullDate: (at) => new Date(at).toLocaleString(locale, { dateStyle: "full", timeStyle: "short" }),
  seeCode: "Code anzeigen",
  seeDrawing: "Zeichnung anzeigen",
  footnotes: "Fußnoten",
  footnoteBack: "Zurück zum Text",
  framed: {
    note: "Hinweis",
    tip: "Tipp",
    important: "Wichtig",
    warning: "Warnung",
    caution: "Vorsicht",
  },

  handoverTitle: "Mit einem anderen Agenten weitermachen",
  handoverText:
    "Er bekommt den Text dieser Unterhaltung und die Liste der ausgeführten Aktionen und macht dann im selben Ordner weiter. All das geht an den Anbieter seines Modells. Er beginnt in seinem eigenen Modus, der unter dem Nachrichtenfeld steht.",
  handoverGo: "Weitermachen",
  handoverOffer: "Mit einem anderen Agenten weitermachen…",
  handoverProblem: (reason) =>
    reason === "busy" ? "Ein Agent oder ein Befehl arbeitet noch. Warte das Ende ab, oder stoppe ihn." : reason,
  goOn: "Mach da weiter, wo es aufgehört hat.",

  endedWhy: {
    max_tokens: "Die Antwort hat ihre maximale Länge erreicht. Schreib „weiter“, um den Rest zu bekommen.",
    max_turn_requests: "Der Agent hat seine maximale Anzahl an Schritten erreicht. Schreib „weiter“, damit er fortfährt.",
    refusal: "Das Modell hat sich geweigert, auf diese Nachricht zu antworten.",
    cancelled: "Der Agent hat vor dem Ende aufgehört.",
  },
  tooManyFiles: "er enthält zu viele Dateien.",
  /** The same. */
  noGit: "dafür braucht es Git, kostenlos auf git-scm.com. Starte Semper danach neu.",
  notice: (code, text) => {
    switch (code) {
      case "stopped":
        return "Gestoppt. Der Agent und alle seine Befehle sind beendet; deine nächste Nachricht setzt die Unterhaltung fort.";
      case "context_lost":
        return "Der Agent hat sein Gedächtnis dieser Unterhaltung nicht wiedergefunden: Er macht mit dem Text eurer Nachrichten weiter.";
      case "copy_again":
        return `Die Kopie dieser Unterhaltung und ihr Branch waren nicht mehr da. Semper hat sie ausgehend von ${text} neu erstellt. Was in keinem Commit war, konnte nicht wiederhergestellt werden.`;
      case "one_folder":
        return "Dieser Agent kann nur in einem Ordner arbeiten: Die anderen Ordner des Projekts bekommt er nicht.";
      case "servers_missing":
        return `Diese Server bekommt der Agent nicht, weil sie nicht funktionieren: ${text}. Teste sie unter Einstellungen → Tools.`;
      case "mode":
        return `Der Agent ist in den Modus „${text}“ gewechselt.`;
      case "work":
        return `Dieser Befehl konnte nicht gestoppt werden: ${text}`;
      case "setting":
        return `Diese Einstellung wurde nicht übernommen: ${text}`;
      case "untracked":
        return `Die Änderungen in diesem Ordner können weder verfolgt noch zurückgesetzt werden: ${text}`;
      case "restored_lines":
        return `Eine Stelle zurückgesetzt: ${text}.`;
      case "restored":
      case "redone": {
        const names = text.split("\n");
        const what = names.length <= 3 ? names.join(", ") : `${names.length} Dateien`;
        return code === "redone" ? `Änderungen wiederhergestellt: ${what}.` : `Zurückgesetzt: ${what}.`;
      }
      case "ended":
        return `Der Agent wurde unterbrochen (${text}).`;
      case "quota":
        return `Limit des Kontos erreicht: ${text}`;
      case "handover":
        return `${text} macht weiter. Der bisherige Text der Unterhaltung geht mit deiner nächsten Nachricht mit.`;
      case "signed_out":
        return `Melde dich beim Agenten an und sende deine Nachricht noch einmal.${text && `\n${text}`}`;
      case "compacted":
        return "Die Unterhaltung wurde zusammengefasst, um Platz zu schaffen.";
      case "not_compacted":
        return `Der Agent konnte die Unterhaltung nicht zusammenfassen.${text && `\n${text}`}`;
      case "failed":
        return `Der Agent konnte nicht weitermachen: ${text}`;
      default:
        return text;
    }
  },
};
