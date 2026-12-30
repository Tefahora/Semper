import { ago, region } from "./region";

const locale = region("fr");
const commits = (count: number) =>
  count === 1 ? "1 commit" : `${count.toLocaleString(locale)} commits`;
/** The day only when it is not today or tonight. */
const at = (date: Date) => {
  const near = date.getTime() - Date.now() < 20 * 60 * 60 * 1000;
  const time = date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const day = date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  return `${near ? "" : `${day} `}à ${time}`;
};

/** French puts a space before these signs. They must not go alone to the next line. */
const tie = (words: string) => words.replace(/ (?=[?!:;»])/g, "\u00a0").replaceAll("« ", "«\u00a0");
function tied<T>(value: T): T {
  if (typeof value === "string") return tie(value) as T;
  if (typeof value === "function") return ((...given: unknown[]) => tied(value(...given))) as T;
  if (Array.isArray(value)) return value.map(tied) as T;
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([name, inner]) => [name, tied(inner)])) as T;
}

export const fr = tied({
  newConversation: "Nouvelle conversation",
  newInFolder: (folder: string) => `Nouvelle conversation dans ${folder}`,
  newLoose: "Nouvelle conversation sans projet",
  noProject: "Sans projet",
  noProjectNote: "Pour discuter. Tu pourras en faire un projet après.",
  makeProject: "Transformer en projet",
  makeProjectNote: "Son dossier et la conversation restent tels quels.",
  projects: "Projets",
  showMore: (count: number) => `Voir ${count} de plus`,
  showLess: "Voir moins",
  asksQuestion: "Il te pose une question",
  seeChanges: "Voir les modifications",
  withValue: (name: string, value: string) => `${name} : ${value}`,
  archives: "Archives",
  archivesNote: "Les conversations que tu as rangées. Ouvre-les, remets-les dans la liste, ou supprime-les.",
  archivesEmpty: "Rien ici. Pour ranger une conversation, choisis « Archiver » dans son menu.",
  usage: "Consommation",
  usageTitle: "Consommation des agents",
  spentToday: "Aujourd’hui",
  usageNone: "Pas de chiffre pour l’instant. Il arrive quand l’agent travaille, s’il le communique.",
  usageAgain: "Une nouvelle période a commencé. Son chiffre arrivera quand l’agent travaillera.",
  usageTold: (name: string, ago: string) => `Selon ${name}, ${ago}`,
  usageCost: (name: string) => `Selon l’agent ${name}, pour ce que tu fais ici. La facture de ton compte fait foi.`,
  usageCosts: "Selon tes agents, pour ce que tu fais ici. La facture de ton compte fait foi.",
  usageOthers: (count: number) => (count === 1 ? "+ 1 autre" : `+ ${count} autres`),
  usageAccount: "Voir mon compte",
  usageShow: "Afficher",
  usageShown: { today: "S’il a servi aujourd’hui", always: "Toujours", never: "Jamais" },
  library: "Bibliothèque",
  libraryNote: "Les pages, documents et images que tes agents ont créés, dans tous tes projets.",
  libraryEmpty: "Rien pour l’instant. Demande à un agent une page, un document ou une image : tu les retrouveras ici.",
  everyKind: "Tout",
  panelButtons: "Panneaux",
  /** In a narrow list: the unit is enough. */
  short: (time: number) => {
    const minutes = Math.floor(time / 60_000);
    if (minutes < 1) return "maint.";
    if (minutes < 60) return `${minutes} min`;
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h`;
    return `${Math.floor(minutes / 60 / 24)} j`;
  },
  conversations: "Conversations",
  chooseFolder: "Choisir un dossier",
  home: "Accueil",
  homeTitle: "Que veux-tu faire ?",
  welcomeTitle: "Bienvenue dans Semper",
  welcomeNote: "Tes agents de code, au même endroit. Chacun est le programme de son éditeur, avec son propre compte.",
  welcomeStart: "Par où commence-t-on ?",
  welcomeAgent: "Quel agent veux-tu ajouter ?",
  welcomeInstall: "Maintenant, installe-le.",
  connectAgent: "Ajouter",
  everyAgent: "Voir tous les agents",
  welcomeNode: "D’abord, Node.js. Les agents en ont besoin.",
  install: "Installer",
  installNote: "« Installer » lance cette commande ici, dans un terminal. S’il pose une question, réponds-y là. Semper voit tout seul quand c’est fini.",
  signInOnce: "Installé. Connecte-toi une fois, dans le terminal.",
  installedElsewhere: "Déjà installé ailleurs ?",
  homeAsking: "T’attend",
  homeNow: "En ce moment",
  homeCalm: "Tout est lu. Rien ne t’attend.",
  homeWaits: (n: number) => (n > 1 ? `${n} agents t’attendent` : "1 agent t’attend"),
  homeWorks: (n: number) => (n > 1 ? `${n} agents travaillent` : "1 agent travaille"),
  homeToRead: (n: number) => (n > 1 ? `${n} réponses à lire` : "1 réponse à lire"),
  markAllRead: "Tout marquer comme lu",
  draftOf: (words: string) => `Brouillon : ${words}`,
  homeProjects: "Reprendre",
  compareWith: (name: string) => `Comparer avec ${name}`,
  compareSee: "Voir la comparaison",
  compareNote: "Un agent lit les deux projets, sans rien y changer. Compte dans ta consommation.",
  compareNamed: (mine: string, theirs: string) => `${mine} et ${theirs}`,
  compareRequest: (mine: string, theirs: string) =>
    `Compare « ${mine} », le projet de cette conversation, avec « ${theirs} ». Lis les deux sans rien lancer ni changer. Dis-moi ce qu’ils ont en commun, ce qui les distingue vraiment, et surtout ce qui vaut la peine d’être repris de « ${theirs} » dans « ${mine} », et où. Cite les fichiers et les lignes, chaque chemin commençant par le nom du projet. Si rien ne vaut la peine, dis-le.`,
  projectHere: "Le projet de cette conversation",
  filesOfOther: (name: string) => `Fichiers de ${name}, pas de cette conversation.`,
  filesBack: (name: string) => `Revenir à ${name}`,
  projectChoice: "Projet",
  starting: "Préparation…",
  ago: (at: number) => (Date.now() - at < 60_000 ? "à l’instant" : ago(locale, at)),
  lasting: (minutes: number) =>
    minutes < 1 ? "à l’instant" : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`,
  stepsDone: (done: number, all: number) => `${done} sur ${all}`,
  fileCount: (count: number) => `${count} ${count > 1 ? "fichiers" : "fichier"}`,
  addProject: "Ajouter un projet",
  fromFolder: "Ouvrir un projet",
  fromFolderNote: "Un dossier que tu as déjà sur ton PC.",
  fromAddress: "Télécharger un projet",
  fromAddressNote: "Depuis GitHub ou une autre adresse.",
  newProject: "Créer un projet",
  newProjectNote: "Un nouveau dossier, que l’agent remplit avec toi.",
  justTalk: "Juste discuter",
  justTalkNote: "Sans projet. Tu pourras en faire un après.",
  projectAddress: "Adresse du projet",
  projectName: "Nom du projet",
  createProject: "Créer le projet",
  putIn: "Ranger dans",
  change: "Changer",
  stepBack: "Retour",
  download: "Télécharger",
  downloading: "Téléchargement en cours…",
  stopDownload: "Arrêter",
  whereToWork: "Où travailler",
  inFolder: "Dans le dossier",
  inFolderNote: "Les modifications arrivent directement dans ton projet.",
  inCopy: "Dans une copie séparée",
  noGitNote: "Ce dossier n’a pas encore d’historique Git : pas de branche, ni de copie séparée.",
  branch: "Branche du projet",
  findBranch: "Rechercher ou créer une branche",
  copyBranch: "Copier le nom de la branche",
  newBranch: (name: string) => `Créer la branche ${name}`,
  branchElsewhere: "Cette branche est déjà ouverte dans un autre dossier, par exemple une copie séparée.",
  newBranchFrom: (from: string) => `À partir de ${from}, avec tes modifications en cours`,
  copyFrom: "La copie part de",
  folderWhere: (branch: string, folder: string) => `Dossier du projet, sur la branche ${branch}\n${folder}`,
  branchMoved: (was: string, now: string) =>
    `Cette conversation travaillait sur la branche ${was}. Le projet est maintenant sur ${now}.`,
  backToBranch: (was: string) => `Revenir sur ${was}`,
  switchProblem: (name: string, reason: string) => {
    if (reason === "busy") return "Un agent travaille dans ce projet. Tu pourras changer de branche quand il aura terminé.";
    if (reason === "changes")
      return `Des modifications en cours empêchent d’aller sur ${name}. Rien n’a changé. Fais-en un commit, puis recommence.`;
    if (reason === "exists") return `Il y a déjà une branche ${name}, ici ou en ligne.`;
    if (reason === "bad_name")
      return `Git n’accepte pas ${name} comme nom de branche. Essaie avec des lettres, des chiffres et des tirets.`;
    if (reason === "untrusted") return "Tu n’as pas encore donné ta confiance à ce dossier.";
    return `Impossible d’aller sur ${name} : ${reason}`;
  },
  projectProblem: (reason: string) => {
    if (reason === "bad_address")
      return "Cette adresse n’est pas celle d’un dépôt. Exemple : https://github.com/auteur/projet";
    if (reason === "in_use")
      return "Un programme utilise encore ce dépôt. Ferme-le, puis recommence.";
    if (reason === "exists") return "Il y a déjà un dossier de ce nom à cet endroit.";
    if (reason === "bad_name") return "Windows n’accepte pas ce nom de dossier.";
    if (reason === "too_long") return "Le téléchargement a pris trop de temps. Il est arrêté.";
    if (/not found|could not read Username|terminal prompts disabled|Authentication|Could not read from remote/i.test(reason))
      return "Ce dépôt n’existe pas, ou tu n’y as pas accès.";
    if (/Could not resolve host|Failed to connect|timed out/i.test(reason))
      return "Le site ne répond pas. Vérifie ta connexion.";
    return `Le projet n’a pas pu être ajouté : ${reason}`;
  },
  noAgent: "Ajoute d’abord un agent.",

  search: "Rechercher",
  find: "Rechercher",
  findHint: "Conversation, fichier, commande…",
  findGroups: {
    conversations: "Conversations",
    files: "Fichiers",
    commands: "Commandes",
    projects: "Nouvelle conversation dans",
    said: "Dans les messages",
  },
  showPanel: (panel: string) => `Afficher : ${panel}`,
  hidePanel: (panel: string) => `Masquer : ${panel}`,
  settingsPage: (page: string) => `Réglages : ${page}`,
  shrinkWindow: "Réduire",
  enlargeWindow: "Agrandir",
  restoreWindow: "Restaurer",
  closeWindow: "Fermer la fenêtre",
  nothingFound: "Rien ne correspond.",
  actions: "Actions",
  rename: "Renommer",
  pin: "Épingler",
  unpin: "Désépingler",
  pinned: "Épinglées",
  dropToPin: "Déposer ici pour épingler",
  arrangeList: "Organiser la liste",
  listBy: "Grouper",
  listGroupings: { project: "Par projet", date: "Par date", none: "Sans groupe" },
  listSort: "Trier",
  projectOptions: "Options du projet",
  elsewhere: "Reprendre une conversation d’un agent…",
  elsewhereIn: (project: string) => `Conversations hors de Semper, ${project}`,
  elsewhereNote: "Celles que tu as eues dans ce projet avec tes agents, en dehors de Semper. Clique pour continuer ici.",
  elsewhereTaking: "Reprise de la conversation…",
  elsewhereLooking: "Tes agents cherchent…",
  /** Agents that do not tell. */
  elsewhereSilent: (names: string[]) =>
    names.length === 1 ? `${new Intl.ListFormat(locale).format(names)} ne donne pas la liste de ses conversations.` : `${new Intl.ListFormat(locale).format(names)} ne donnent pas la liste de leurs conversations.`,
  projectColour: "Couleur du projet",
  projectColours: ["Bleu", "Orange", "Vert", "Rose", "Jaune", "Turquoise", "Rouge", "Citron vert", "Indigo", "Bleu ciel"],
  listSorts: { recent: "Plus récent d’abord", name: "Par nom" },
  ages: {
    today: "Aujourd’hui",
    yesterday: "Hier",
    week: "7 derniers jours",
    month: "30 derniers jours",
    older: "Plus ancien",
  },
  group: "Grouper…",
  groupTitle: "Mettre dans un groupe",
  newGroup: "Nom du nouveau groupe",
  createGroup: "Créer le groupe",
  ungroup: "Retirer du groupe",
  archive: "Archiver",
  unarchive: "Désarchiver",
  archiveChildren: "Archiver les conversations ouvertes d’ici…",
  archiveTitle: "Archiver ces conversations ?",
  archiveText: "Tu les retrouveras dans les Archives.",
  archiveWorking: "Travaille encore : l’archiver l’arrête.",
  archiveFate: {
    none: "Sans copie séparée : les fichiers ne changent pas.",
    over: "Tout est déjà dans le projet : la copie séparée est supprimée.",
    branch: "Des commits ne sont pas dans le projet : sa copie est supprimée, sa branche reste.",
    kept: "Du travail n’est pas enregistré dans Git : sa copie reste sur le disque.",
    unknown: "L’état de sa copie n’a pas pu être vérifié : elle reste si du travail n’est pas enregistré dans Git.",
  },
  delete: "Supprimer",
  apartMaking: "Copie en cours…",
  apartNote: (starts: { name: string; branch: string | null }[]) => {
    const copied = starts.filter(({ branch }) => branch);
    const real = starts.filter(({ branch }) => !branch).map(({ name }) => name);
    const from =
      starts.length === 1
        ? `Elle part du dernier commit de ${copied[0]?.branch} :`
        : `Chaque dossier part de son dernier commit, ${copied.map(({ name, branch }) => `${name} (${branch})`).join(", ")} :`;
    return [
      `Travailler dans une copie du projet, sur sa propre branche Git, sans toucher ${starts.length === 1 ? "au dossier" : "aux dossiers"}.`,
      from,
      "les modifications non enregistrées n’y sont pas.",
      real.length > 0 && `Sans commit Git, pas de copie : l’agent travaille directement dans ${real.join(", ")}.`,
    ]
      .filter(Boolean)
      .join(" ");
  },
  notCopied: (folder: string) => `Pas une copie : l’agent travaille directement dans ce dossier\n${folder}`,
  apartWhere: (branch: string, folder: string) => `Copie séparée, branche ${branch}\n${folder}`,
  unsavedWork: ({ files, commits }: { files: number; commits: boolean }) =>
    [
      files === 1 && "1 fichier modifié n’est pas enregistré dans Git.",
      files > 1 && `${files} fichiers modifiés ne sont pas enregistrés dans Git.`,
      commits && "Des commits ne sont peut-être sur aucune branche.",
    ]
      .filter(Boolean)
      .join(" ") + " Ce travail sera perdu avec la copie séparée.",
  copyUnknown: "L’état de la copie séparée n’a pas pu être vérifié. Son travail peut être perdu.",
  merge: "Ramener dans le projet",
  merging: "En cours…",
  mergeReading: "Comparaison avec le projet…",
  mergeText: (commits: number, files: number, into: string) =>
    `${commits} commit${commits > 1 ? "s" : ""} à ajouter à la branche ${into} du projet. ${
      files > 1 ? `${files} fichiers vont` : files === 1 ? "1 fichier va" : "Aucun fichier ne va"
    } changer.`,
  mergeStarted: (from: string, into: string) =>
    `La copie est partie de ${from}, et le projet est sur ${into} : les commits de ${from} viendront aussi.`,
  mergeNothing: (into: string) => `Aucun nouveau commit à ajouter à la branche ${into} du projet.`,
  mergeNothingAnywhere: "Aucun nouveau commit à ajouter au projet.",
  mergeTogether: "Tout est ramené ensemble : si un dossier échoue, les autres reviennent comme avant.",
  mergeStuck: "Tout est ramené ensemble : règle d’abord ce qui bloque.",
  mergeUncommitted: (files: number) =>
    files > 1
      ? `${files} fichiers modifiés ne sont pas dans un commit : ils ne seront pas ramenés.`
      : "1 fichier modifié n’est pas dans un commit : il ne sera pas ramené.",
  mergeConflicts: (into: string) =>
    `Ces fichiers ont changé des deux côtés, dans la copie et dans ${into}. Rien n’a été modifié. L’agent peut régler ce conflit dans sa copie.`,
  mergeBlocked:
    "Dans ton projet, ces fichiers ont des modifications qui ne sont pas dans un commit. Enregistre-les ou annule-les d’abord, pour ne pas les perdre.",
  mergeMoved: "Le projet ou la copie vient de changer. Voici la nouvelle comparaison.",
  merged: (into: string) => `C’est fait : le travail est dans la branche ${into} du projet.`,
  mergeOver: "Tout est dans le projet. Archiver range cette conversation et supprime sa copie. Tu la retrouveras dans les Archives.",
  askAgent: "Préparer la demande à l’agent",
  askCommit: "Enregistre ton travail dans un commit.",
  askCommits: "Enregistre ton travail dans un commit, dans chaque dossier que tu as modifié.",
  askConflicts: (into: string, folder: string | null) =>
    `${folder ? `Dans ${folder}, fusionne` : "Fusionne"} la branche ${into} dans la tienne, ici dans ta copie, et règle les conflits en gardant le travail des deux côtés. Puis fais le commit.`,
  deleteAll: "Supprimer avec ce travail",
  deleteTitle: "Supprimer cette conversation ?",
  deleteText: (title: string, both: boolean) =>
    both
      ? `« ${title} » sera effacée pour toujours, de Semper et de l’agent. Tes fichiers ne changent pas.`
      : `« ${title} » sera effacée de Semper pour toujours. Tes fichiers ne changent pas. Cet agent ne sait pas effacer : il garde sa copie de l’échange.`,
  deleteLoose: (folder: string) => `Si l’agent y a fait des fichiers, ils restent dans ${folder}.`,
  deleteAsides: (count: number) =>
    count > 1 ? `Ses ${count} questions à part seront effacées aussi.` : "Sa question à part sera effacée aussi.",
  askApart: "Question à part",
  quoteWords: "Citer",
  newAside: "Nouvelle question",
  asideNote:
    "Pose une question sans déranger la conversation. L’agent sait ce qui s’y est dit.",
  asideHint: "Pose ta question",
  takeAside: "Ajouter à la conversation",
  fromAside: (question: string, answer: string) =>
    `Voici ce que j’ai appris dans une question à part.\n\nQuestion : ${question}\n\nRéponse : ${answer}`,
  family: (asides: number, copies: number) =>
    [
      asides > 0 && (asides > 1 ? `${asides} questions` : "1 question"),
      copies > 0 && (copies > 1 ? `${copies} copies` : "1 copie"),
    ]
      .filter(Boolean)
      .join(", "),
  signal: {
    asking: "L’agent attend ta décision",
    running: "L’agent travaille",
    unread: "Terminé, pas encore lu",
  },
  news: {
    asking: "L’agent attend ta décision.",
    finished: "L’agent a terminé.",
    failed: "L’agent s’est arrêté.",
  },

  panels: {
    conversations: "Conversations",
    project: "Comprendre",
    files: "Fichiers",
    changes: "Modifications",
    preview: "Aperçu",
    artifacts: "Artifacts",
    diagram: "Schéma",
    aside: "Question à part",
    terminal: "Terminal",
    beside: "Conversation à côté",
  },
  conversation: "Conversation",
  moveTo: {
    left: "À gauche",
    right: "À droite",
    bottom: "Sous la conversation",
    float: "Par-dessus",
    window: "Dans une fenêtre séparée",
  },
  panelHint: "clic droit : choisir la place",
  /** Read aloud by screen readers. */
  said: {
    open: (panel: string) => `${panel} : ouvert`,
    close: (panel: string) => `${panel} : fermé`,
    maximize: (panel: string) => `${panel} : agrandi`,
    restore: (panel: string) => `${panel} : remis à sa taille`,
    float: (panel: string) => `${panel} : par-dessus`,
    dock: (panel: string) => `${panel} : remis en place`,
    popout: (panel: string) => `${panel} : dans une fenêtre séparée`,
  },
  nothingHere: "Rien à montrer pour l’instant.",
  zoom: "Taille de l’affichage",
  zoomLabel: "Tout l’affichage",
  zoomNote: "Agrandit ou réduit tout Semper, pas seulement les textes. Aussi avec Ctrl et la molette.",
  widthLabel: "Largeur de la conversation",
  widthNote: "La largeur maximale de son texte. Dans une petite fenêtre, les trois se valent.",
  widths: { narrow: "Étroite", medium: "Moyenne", wide: "Large" },
  zoomIn: "Agrandir l’affichage",
  zoomOut: "Réduire l’affichage",
  zoomUsual: "Taille normale de l’affichage",
  zoomReset: "Réinitialiser",
  panelPlaces: "Panneaux",
  panelPlacesLabel: "Leur place",
  panelPlacesNote: "Glisse un panneau par son nom pour le mettre où tu veux. Il y reste.",
  resetLayout: "Remettre comme au départ",
  waiting: (count: number) => (count > 1 ? `${count} agents t’attendent` : "Un agent t’attend"),
  shortcuts: "Raccourcis clavier",
  escape: "Échap",
  /** The key left of "1". */
  backquote: "²",
  control: "Ctrl",
  shift: "Maj",
  keyGroups: { talks: "Conversations", agent: "Agent", panels: "Panneaux", display: "Affichage et réglages" },
  keysNote: "Clique sur un raccourci, puis appuie sur les touches que tu veux. Retour arrière l’enlève, Échap annule.",
  keysPress: "Appuie sur les touches…",
  keysNone: "Aucun",
  keysUsual: "Remettre celui d’origine",
  keysReset: "Remettre tous ceux d’origine",
  keysTaken: (label: string) => `« ${label} » avait déjà ces touches : il n’a plus de raccourci.`,
  keysKept: (keys: string) => `${keys} sert déjà à Windows ou à écrire. Choisis d’autres touches.`,
  findHere: "Chercher dans la conversation",
  foundAt: (at: number, all: number) => (all === 0 ? "Aucun résultat" : `${at} sur ${all}`),
  foundBefore: "Résultat précédent",
  foundAfter: "Résultat suivant",
  nextWaiting: "Conversation suivante qui t’attend",
  nextConversation: "Conversation suivante",
  previousConversation: "Conversation précédente",
  chooseMode: "Choisir le mode",
  chooseModel: "Choisir le modèle",
  chooseEffort: "Choisir l’effort",

  plan: "Plan",
  planDone: "Terminé",
  context: (used: number, size: number) =>
    `${used.toLocaleString(locale)} tokens sur ${size.toLocaleString(locale)}`,
  contextTitle: "Place dans la conversation, et limites",
  memory: "Place dans la conversation",
  cost: "Coût de la conversation",
  price: ({ amount, currency }: { amount: number; currency: string }) =>
    amount < 0.01
      ? `< ${(0.01).toLocaleString(locale, { style: "currency", currency })}`
      : amount.toLocaleString(locale, { style: "currency", currency }),
  limits: "Limites de l’abonnement",
  tight: (percent: number | null) =>
    percent === null || percent >= 100 ? "Limite atteinte" : `Limite à ${Math.round(percent)} %`,
  period: { PT5H: "Sur 5 heures", P7D: "Sur 7 jours" } as Record<string, string>,
  resets: (date: Date) => `Repart de zéro ${at(date)}`,

  settings: "Réglages",
  settingsPages: {
    general: "Général",
    appearance: "Apparence",
    keys: "Raccourcis",
    memory: "Mémoire",
    skills: "Skills",
    tools: "Outils",
    agents: "Agents",
    security: "Autorisations",
  },
  forAgents: "Tes agents",
  interfaceLanguage: "Langue de l’interface",
  interfaceLanguageNote: "Pour Semper seulement. Les agents gardent la leur.",
  talks: "Conversations",
  viewShown: "Vue du travail de l’agent",
  sendWith: "Envoyer un message avec",
  sendKeys: { enter: "Entrée", ctrl: "Ctrl+Entrée" },
  sendNotes: { enter: "Maj+Entrée va à la ligne.", ctrl: "Entrée va à la ligne." },
  computer: "Ordinateur",
  shell: "Programme des terminaux",
  shellNote: "Pour les terminaux que tu ouvres. Les agents ont les leurs.",
  shellAuto: (name: string) => (name ? `Automatique (${name})` : "Automatique"),
  commandPrompt: "Invite de commandes",
  systemLanguage: "Celle de Windows",
  memoryNote:
    "Ce que tes agents retiennent d’une conversation à l’autre : ils proposent, tu décides. Les notes utiles partent chez le fournisseur du modèle : n’y mets ni mot de passe ni clé.",
  searchNotes: "Chercher dans la mémoire",
  newNote: "Nouvelle note",
  noNotes: "Rien pour l’instant. Écris une note, ou dis « retiens que… » à un agent.",
  noNoteFound: "Aucune note ne contient ces mots.",
  noteTitle: "L’essentiel en une ligne",
  noteText: "Le détail, et pourquoi",
  noteScope: "Pour",
  everyProject: "Tous les projets",
  deleteNote: "Supprimer",
  deleteNoteConfirm: "Supprimer pour de bon",
  whoRemembers: "Agents qui utilisent la mémoire",
  childTitle: "L’agent veut ouvrir une autre conversation",
  childName: "Titre",
  childBrief: "Sa consigne",
  childNote: (apart: boolean) =>
    `Elle avance de son côté, et son résultat revient ici. ${apart ? "La copie part du dernier commit : ce qui n’y est pas encore n’y sera pas." : "Les deux agents travailleront dans les mêmes fichiers."}`,
  byAgent: "Écrit par l’agent d’une autre conversation",
  byAgentOf: (title: string) => `Écrit par l’agent de « ${title} »`,
  childOpen: "Ouvrir",
  childHere: "Faire ici",
  childOpened: "Conversation ouverte d’ici",
  childReport: "Sa réponse",
  childCut: "Interrompue avant la fin",
  childSilent: "L’agent n’a rien dit.",
  childGone: "Conversation supprimée",
  childFrom: (title: string) => `Ouverte depuis « ${title} »`,
  childrenOf: (title: string) => `Ouvertes depuis « ${title} »`,
  letterTitle: "L’agent veut écrire à une autre conversation",
  letterTo: "À",
  letterChoose: "Choisis une conversation",
  letterText: "Message",
  letterNamed: (name: string) => `L’agent a demandé « ${name} ».`,
  letterNote: (agent: string) =>
    `${agent} recevra ce message, et sa réponse reviendra ici. Ils pourront ensuite s’écrire sans te redemander, 3 messages au plus avant que tu reparles ici.`,
  letterSent: "Message envoyé",
  keepTitle: "L’agent veut retenir ceci",
  keepNote: "Tu peux corriger avant de garder. Tous tes agents pourront ensuite s’en servir.",
  keep: "Garder",
  replaces: "Remplace :",
  noteProblem: (reason: string): string => {
    switch (reason) {
      case "note_exists":
        return "Une autre note porte déjà ce titre. Change le titre, ou modifie l’autre note.";
      case "note_empty":
        return "Il faut un titre et un texte.";
      case "note_long":
        return "C’est trop long pour une note. Garde un seul fait, ou fais-en plusieurs.";
      default:
        return reason;
    }
  },
  skillsNote:
    "Un skill est un mode d’emploi pour un genre de tâche. Ajouté ici, il sert à tous tes agents dès leur prochaine ouverture.",
  addSkill: "Ajouter depuis un dossier",
  noSkills:
    "Rien pour l’instant. Trouve un skill sur Internet, ou choisis un dossier qui contient un fichier SKILL.md.",
  skillsFound: "Trouvés",
  rowsOn: "Actifs",
  rowsOff: "Non actifs",
  searchSkill: "Chercher un skill",
  readSkill: "Lire",
  readAgain: "Déjà ajouté, relire",
  acceptSkill: "Ajouter",
  replaceSkill: "Remplacer le mien",
  deleteSkill: "Supprimer",
  deleteSkillConfirm: "Supprimer pour de bon",
  backToList: "Retour",
  skillFiles: (count: number) =>
    count === 1 ? "1 autre fichier" : `${count.toLocaleString(locale)} autres fichiers`,
  skillAsks: "En plus de son texte, ce skill règle ceci. L’agent peut y obéir sans demander :",
  findSkill: "Trouver un skill",
  findSkillNote: "Choisis un skill sur skills.sh, puis colle son lien ici. Un lien GitHub marche aussi. Lis-le avant de l’ajouter : tout le monde peut y publier.",
  openSkillSite: "Ouvrir skills.sh",
  skillLink: "Lien du skill",
  skillProblem: (reason: string): string => {
    if (reason.startsWith("no_skill"))
      return "Pas de skill ici. Il faut un fichier SKILL.md qui commence par son nom et sa description.";
    if (reason.startsWith("skill_big"))
      return "Ce skill est trop gros : 2 000 fichiers et 100 Mo au plus.";
    if (reason.startsWith("skill_busy"))
      return "Un programme utilise ce skill. Ferme l’agent qui s’en sert, puis recommence.";
    return reason;
  },
  inAgents: "Déjà dans tes agents",
  inAgentsNote:
    "Tu les as installés dans un seul agent. Ajoute-les ici pour les donner à tous : l’agent garde les siens.",
  addAll: "Tout ajouter",
  connectorsNote:
    "Un serveur MCP donne des outils à tes agents : chercher dans tes notes, lire une base… Ajouté ici, il sert à tous dès leur prochaine ouverture. Un serveur local tourne avec tes droits : n’ajoute que ceux que tu connais.",
  addConnector: "Ajouter un serveur",
  offersTitle: "Catalogue",
  offersNote:
    "Ils viennent du catalogue public de GitHub, les plus étoilés d’abord. Semper ne les a pas vérifiés : regarde qui l’a fait avant d’ajouter.",
  offersSearch: "Nom d’un service, ou un mot en anglais : calendar, database…",
  offersNone:
    "Rien ne correspond. Le catalogue est en anglais : essaie un mot comme « calendar », ou le nom du service.",
  offersPlace: "Où il tourne",
  offersPlaces: { all: "Tous", online: "En ligne", local: "Sur ce PC" },
  offersOwn: "Par le service lui-même",
  offersOwnHint: "Celui qui le publie porte le même nom que le service. C’est un indice, pas une garantie.",
  offerPage: "Voir sa page sur GitHub",
  offerAdded: "Déjà ajouté",
  offersMore: "Voir la suite",
  stars: (count: number) => `${count.toLocaleString(locale)} ${count === 1 ? "étoile" : "étoiles"}`,
  noConnectors: "Aucun serveur pour l’instant.",
  connectorReach: "Commande ou adresse",
  connectorReachExample: "npx -y nom-du-serveur",
  connectorReachNote:
    "Tu peux aussi coller la configuration JSON donnée par la page du serveur : le reste se remplit.",
  connectorName: "Nom",
  account: "Compte",
  signIn: "Se connecter",
  signOut: "Se déconnecter",
  agentLogin: {
    looking: "Vérification du compte…",
    signed_in: "Connecté",
    signed_out: "Pas connecté",
    not_needed: "Aucun compte à connecter",
    unknown: "L’agent ne dit pas si tu es connecté",
  },
  signOutEverywhere: "Se déconnecter partout",
  signOutNote: "L’agent oublie ce compte, aussi en dehors de Semper.",
  signedIn: "connecté",
  signInNote: "Si le service a des comptes, connecte-toi dans ton navigateur : aucune clé à copier.",
  stopSignIn: "Abandonner",
  signingIn: "Termine dans ton navigateur, puis reviens ici.",
  signedInNote: "Tu es connecté. L’accès reste dans le coffre de Windows : les agents passent par Semper et ne le voient jamais.",
  /** Shown by the browser. */
  signInDone: "C’est fait. Tu peux fermer cette page et revenir dans Semper.",
  signInFailed: "La connexion n’a pas marché. Reviens dans Semper pour savoir pourquoi.",
  connectorVariables: "Variables",
  connectorHeaders: "En-têtes",
  secretName: "Nom",
  secretValue: "Valeur",
  secretKept: "Gardée, inchangée",
  addSecret: "Ajouter une clé",
  secretsNote:
    "Les valeurs restent dans le coffre de Windows et ne vont qu’au serveur, par l’agent. Ne mets pas de clé dans la commande.",
  tryConnector: "Essayer",
  trying: "Connexion… La première fois, un programme peut se télécharger.",
  savedOff: (problem: string) => `Gardé, mais éteint, car l’essai a échoué. ${problem}`,
  toolsFound: (count: number) =>
    count === 0
      ? "Le serveur répond, mais n’offre aucun outil."
      : count === 1
        ? "Le serveur répond : 1 outil"
        : `Le serveur répond : ${count} outils`,
  oneAtATime: (names: string[]) =>
    `Cette configuration contient ${names.length} serveurs (${names.join(", ")}). Voici le premier : ajoute les autres un par un.`,
  connectorProblem: (reason: string): string => {
    const [code = "", ...rest] = reason.split("\n");
    const more = rest.join("\n").trim();
    const known: Record<string, string> = {
      bad_name: "Il faut un nom court, en lettres minuscules, chiffres et tirets.",
      name_taken: "Ce nom est déjà pris. Choisis-en un autre.",
      program_missing:
        "Programme introuvable. Donne le nom d’un programme installé, ou son chemin complet.",
      bad_command: "Cette commande ne peut pas être lancée.",
      bad_address: "Il faut une adresse en https://, ou en http:// si elle est sur ce PC.",
      bad_secret: "Une clé a un nom vide, ou un nom ou une valeur avec un signe interdit.",
      secret_missing: "Une clé n’est plus dans le coffre de Windows. Écris-la de nouveau.",
      secret_long: "Une valeur est trop longue pour le coffre de Windows.",
      server_ended: "Le programme s’est arrêté sans répondre.",
      server_unreachable: "Impossible de joindre cette adresse.",
      catalog_away: "Le catalogue de GitHub ne répond pas. Tu peux toujours ajouter un serveur à la main.",
      server_silent: "Le serveur ne répond pas comme un serveur MCP.",
      server_refuses: "Le serveur refuse l’accès. Il faut te connecter à ton compte, ou donner une clé.",
      account_missing: "La connexion à ce service n’est plus valable. Connecte-toi de nouveau.",
      sign_in_none: "Ce service ne propose pas de connexion à un compte. Il lui faut peut-être une clé.",
      sign_in_closed: "Ce service n’accepte que les apps qu’il connaît déjà. Crée une clé sur son site, et ajoute-la ici.",
      sign_in_refused: "Tu as refusé l’accès dans le navigateur.",
      sign_in_late: "La connexion a pris trop de temps. Recommence.",
      sign_in_failed: "La connexion n’a pas marché.",
    };
    const found = Object.keys(known).find((key) => code.startsWith(key));
    const text = found ? known[found]! : code.replace(/^server_status /, "Réponse du serveur : ");
    return more ? `${text}\n${more}` : text;
  },
  agentsNote:
    "Un agent est un programme de ton PC, avec son propre compte. Semper le lance et te montre ce qu’il fait. Clique sur un agent pour le régler.",
  commonFile: "Commun à tous les agents",
  commonFileNote:
    "Tes règles pour tous les projets, vide au départ. Celles d’un projet l’emportent.",
  addAgent: "Ajouter un agent",
  addAgentNote:
    "Choisis un agent de la liste officielle. S’il n’est pas encore sur ce PC, Semper t’aide à l’installer. Tu te connectes ensuite une fois.",
  searchAgent: "Chercher un agent",
  otherAgent: "Autre agent",
  agentFound: "Installé",
  agentHalf: "Installé, sauf ce qui le relie à Semper",
  agentReady: "Prêt",
  withVersion: (name: string, version: string) => `${name} ${version}`,
  update: "Mettre à jour",
  updateReady: "Nouvelle version",
  updateWaits: "Attend que l’agent ait fini…",
  updating: "Mise à jour…",
  updateSkip: "Pas cette version",
  agentOff: "Désactivé",
  agentMissing: "Programme introuvable",
  agentToInstall: "À installer depuis son site. Semper le voit dès que Windows connaît sa commande.",
  tryAgain: "Réessayer",
  agentName: "Nom",
  agentProgram: "Programme",
  agentProgramNote: "Vide pour le programme habituel. Sinon le nom d’un programme installé, ou son chemin complet.",
  agentCommand: "Commande",
  agentCommandNote: "Le programme et ses options. Il doit parler ACP, le langage commun des agents.",
  myAccount: "Mon compte",
  myProviders: "Mes fournisseurs",
  provider: "Fournisseur",
  sellerOf: (name: string) => `via ${name}`,
  otherMakers: "Autres",
  providers: "Fournisseurs",
  recentModels: "Récents",
  searchModel: "Chercher un modèle",
  noProvider: "Aucun pour l’instant. Ajoutes-en un pour avoir des modèles.",
  addProvider: "Ajouter un fournisseur",
  addProviderThere: (agent: string) => `${agent} le demande dans sa propre fenêtre.`,
  searchProvider: "Chercher un fournisseur",
  otherProvider: "Autre service",
  otherProviderNote: "N’importe quel service qui parle comme OpenAI, sur Internet ou sur ce PC.",
  modelsCount: (count: number) => (count === 1 ? "1 modèle" : `${count} modèles`),
  keyInVariable: (name: string) => `clé de la variable ${name}`,
  onThisComputer: "sur ce PC",
  providerFields: { key: "Clé", address: "Adresse", name: "Nom", models: "Modèles" } as Record<string, string>,
  optional: "(facultatif)",
  providerModelsNote: "Séparés par des virgules. Seulement si le service n’en donne pas la liste.",
  providerKeyNote: (agent: string) => `Semper donne la clé à ${agent}, qui l’essaie et la garde. Semper ne la garde pas.`,
  keyTried: "Essai en cours…",
  keyNotChecked: (reason: string) => `La clé est gardée, mais elle n’a pas pu être essayée. ${reason}`,
  providerSaid: {
    refused: "La clé est refusée.",
    needs_key: "Ce service demande une clé.",
    no_models: "Ce service ne donne pas la liste de ses modèles. Écris leurs noms.",
    unprotected: "Cette adresse n’est pas chiffrée : la clé pourrait être lue en chemin.",
  } as Record<string, string>,
  keepAnyway: "Continuer quand même",
  removeProvider: "Oublier ce fournisseur",
  moreSettings: "Plus de réglages",
  modeNote: "Ce que l’agent fait sans te demander",
  ownSettingsNote:
    "Ce que tu règles dans cet agent hors de Semper marche ici aussi, autorisations comprises, et inversement. Pris en compte dans les nouvelles conversations.",
  ownFiles: { settings: "Réglages", rules: "Consignes personnelles" },
  notJson: (reason: string) => `Ce fichier n’est pas enregistré : ce n’est pas du JSON valide, l’agent ne pourrait pas le lire. (${reason})`,
  agentStart: "Au début d’une conversation",
  agentStartUnknown: "Les choix apparaissent ici après une première conversation avec cet agent.",
  startSame: "Comme la dernière fois",
  startUsual: "Celui de l’agent",
  settingName: { mode: "Mode", model: "Modèle", thought_level: "Effort" } as Record<string, string>,
  agentLaunch: "Lancement",
  addVariable: "Ajouter une variable",
  agentVariablesNote:
    "Données à cet agent à chaque démarrage, si son éditeur le demande : une clé, un autre compte. Windows garde les valeurs.",
  otherAccount: "Ajouter un autre compte",
  otherAccountNote: "Le même agent une deuxième fois, avec ses propres réglages",
  agentInstall: "Ce programme n’est pas installé sur ce PC, ou Semper ne le trouve pas.",
  agentSite: "Ouvrir son site",
  agentProblem: (reason: string): string => {
    const known: Record<string, string> = {
      sign_in_none: "L’agent ne propose plus cette façon de se connecter.",
      sign_in_late: "La connexion a pris trop de temps. Recommence.",
      elsewhere_empty: "L’agent n’a rien donné de cette conversation.",
      elsewhere_known: "Cette conversation est déjà dans Semper.",
      untrusted: "Tu n’as pas encore donné ta confiance à ce dossier.",
      agent_off: "Cet agent est désactivé. Tu peux le réactiver dans Réglages → Agents, ou donner la conversation à un autre.",
      agent_absent: "programme introuvable. Réglages → Agents montre comment l’installer.",
      update_failed: "la mise à jour n’a pas abouti. Ferme les autres fenêtres où cet agent est ouvert, puis réessaie.",
      link_failed: "impossible de télécharger ce qui relie Semper à cet agent. Il faut Node.js et Internet, une seule fois. Réessaie ensuite.",
      no_agent: "Cet agent n’est plus là. Donne la conversation à un autre, ou remets-le dans Réglages → Agents.",
      bad_name: "Il faut un nom, de 40 caractères au plus, avec au moins une lettre sans accent ou un chiffre.",
      program_missing: "Programme introuvable. Donne le nom d’un programme installé, ou son chemin complet.",
      bad_command: "Cette commande ne peut pas être lancée.",
      bad_variable: "Une variable a un nom ou une valeur avec un signe interdit.",
      variable_taken: "Semper règle déjà cette variable.",
      secret_missing: "Une valeur n’est plus dans le coffre de Windows. Écris-la de nouveau.",
      secret_long: "Une valeur est trop longue pour le coffre de Windows.",
    };
    const code = Object.keys(known).find((key) => reason === key || reason.endsWith(`: ${key}`));
    return code ? reason.slice(0, -code.length) + known[code] : reason;
  },
  openFolder: "Ouvrir le dossier",
  theme: "Thème",
  themeMode: "Clair ou sombre",
  themes: { system: "Comme Windows", light: "Clair", dark: "Sombre" },
  themeNotes: {
    system: "Semper change avec Windows : choisis un thème pour chaque cas.",
    light: "Toujours clair.",
    dark: "Toujours sombre.",
  },
  whenWindows: { light: "Quand Windows est en clair", dark: "Quand Windows est en sombre" },
  fonts: "Polices",
  font: "police",
  fontSize: "taille",
  zones: {
    interface: "Interface",
    mine: "Tes messages",
    replies: "Réponses des agents",
    code: "Code",
    terminal: "Terminal",
  },
  zoneNotes: {
    interface: "Menus, listes et boutons",
    mine: "Ce que tu écris",
    replies: "Ce que les agents te répondent",
    code: "Fichiers, modifications, commandes",
    terminal: "Les terminaux que tu ouvres",
  },
  usualFont: "Celle d’origine",
  asZone: (zone: string) => `Comme « ${zone} »`,
  sameSize: (size: number) => `Idem (${size} px)`,
  monoFonts: "À largeur fixe",
  otherFonts: "Les autres",
  sample: {
    title: "Exemple : une conversation avec ces polices",
    mine: "Ajoute le total du panier.",
    replies: "C’est fait : le total suit chaque changement de quantité.",
  },
  motion: "Mouvement",
  still: "Réduire les animations",
  stillNote: "Rien ne glisse ni ne tourne. Sans cela, Semper suit le réglage de Windows.",
  resetLook: "Remettre l’apparence d’origine",
  notifications: "Notifications",
  notifyDone: "Me prévenir quand un agent a fini",
  notifyAsking: "Me prévenir quand un agent attend ma décision",
  notifySound: "Avec un son",
  awake: "Empêcher la mise en veille pendant le travail",
  awakeNote:
    "Tant qu’un agent travaille, l’ordinateur reste allumé. L’écran peut quand même s’éteindre.",
  trustedFolders: "Dossiers de confiance",
  searchAllowed: "Chercher un dossier ou un site",
  trustedFoldersNote:
    "Si tu en retires un, Semper te redemandera ton accord avant d’y faire travailler un agent.",
  readableSites: "Sites que l’agent peut toujours lire",
  readableSitesNote: "Si tu en retires un, l’agent devra te redemander.",
  none: "Aucun.",
  remove: "Retirer",

  trustTitle: "Fais-tu confiance à ce dossier ?",
  trustText:
    "L’agent lira son contenu et appliquera les réglages qu’il contient, y compris des commandes automatiques. Si tu ne connais pas son origine, ne continue pas.",
  trust: "Faire confiance à ce dossier",
  cancel: "Annuler",

  placeholder: "Décris ce que tu veux faire",
  takeNext: "Reprendre cette suggestion (→)",
  placeholderRunning: "Écris pour préciser ta demande pendant qu’il travaille",
  send: "Envoyer",
  dictate: "Dicter",
  dictateNow: "Je t’écoute…",
  dictateEnd: "Écrire ce que j’ai dit (Échap pour abandonner)",
  dictateWriting: "J’écris ce que tu as dit…",
  dictation: "Dictée",
  dictationNote: (bytes: number) =>
    `Ce qui comprend ta voix prend ${Math.round(bytes / 1e6)} Mo sur ce PC. Retiré, il sera proposé à nouveau la prochaine fois.`,
  dictationFirst: (bytes: number) =>
    `Pour dicter, Semper doit d’abord télécharger ce qui comprend ta voix : ${Math.round(bytes / 1e6)} Mo, une seule fois. Ensuite tout se passe sur ce PC : ta voix n’est ni envoyée ni gardée.`,
  dictationGet: "Télécharger",
  dictationFailed: (why: string) => `Le téléchargement n’a pas abouti : ${why}`,
  nothingHeard: "Je n’ai rien entendu. Vérifie que le bon micro est choisi dans Windows.",
  noMicrophone: "Aucun micro sur ce PC.",
  microphoneRefused:
    "Windows ne laisse pas Semper écouter. Dans les paramètres de Windows : Confidentialité et sécurité, puis Microphone.",
  sendLater: "Envoyer quand il aura fini",
  later: "Messages à envoyer plus tard",
  laterAt: (date: Date) => `Reprend tout seul ${at(date)}`,
  laterNow: "Envoyer maintenant",
  laterChange: "Reprendre ce message pour le changer",
  laterRemove: "Ne plus l’envoyer",
  laterFiles: "Fichiers joints",
  resumeOffer: (date: Date) => `Reprendre tout seul ${at(date)}`,
  resumeText: "La limite de mon compte est levée. Reprends là où tu t’es arrêté.",
  add: "Ajouter",
  foldersWith: (name: string) => `Autres dossiers de « ${name} »`,
  folderCount: (count: number) => `${count} dossiers dans ce projet`,
  addFolder: "Ajouter un dossier",
  addFolderTo: (name: string) => `Ajouter un dossier à ${name}`,
  removeFolder: (name: string) =>
    `Retirer « ${name} » du projet. Ses fichiers restent où ils sont.`,
  folderOverlap: "Ce dossier contient déjà un dossier du projet, ou s’y trouve déjà.",
  addImage: "Ajouter un fichier",
  removeImage: "Retirer ce fichier",
  badImage: "Ce fichier n’a pas pu être lu.",
  pastedText: (lines: number) => `Texte collé, ${lines} ligne${lines > 1 ? "s" : ""}`,
  removePasted: "Retirer du message",
  insertPasted: "Mettre dans le texte",
  toEnd: "Aller en bas",
  newBelow: "La suite est en bas",
  background: "En arrière-plan",
  backgroundDone: "Terminé",
  backgroundMore: (count: number) => `et ${count} de plus`,
  model: "Modèle",
  usualModel: "Son modèle habituel",
  workKind: { agent: "Sous-agent", command: "Commande" },
  workState: { ended: "terminé", failed: "échec", stopped: "arrêté" },
  look: "Voir",
  noOutput: "Rien pour le moment.",
  duration: (time: number) => {
    const seconds = Math.max(0, Math.round(time / 1000));
    if (seconds < 60) return `${seconds} s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min ${seconds % 60} s`;
    return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  },
  agent: "Agent",
  stop: "Arrêter",
  stopping: "Arrêt…",
  working: "L’agent travaille",
  seeWork: "Voir ce qu’il fait",
  /** Said by the agent, when it does not say it itself. */
  doing: {
    think: "Je réfléchis",
    sums: "Je résume la conversation pour faire de la place",
    answer: "J’écris ma réponse",
    wait: "J’ai besoin de toi",
    read: (file?: string) => (file ? `Je lis ${file}` : "Je lis"),
    write: (file?: string) => (file ? `J’écris dans ${file}` : "J’écris"),
    remove: (file?: string) => (file ? `Je supprime ${file}` : "Je supprime un fichier"),
    move: (file?: string) => (file ? `Je déplace ${file}` : "Je déplace un fichier"),
    search: (words?: string) => (words ? `Je cherche « ${words} »` : "Je cherche dans les fichiers"),
    fetch: (words?: string) => (words ? `Je consulte ${words}` : "Je consulte le web"),
    run: "Je lance une commande",
    use: (name: string) => `J’utilise ${name}`,
  },
  closeAgent: "Fermer l’agent",
  emptyConversation: "Écris ton premier message pour lancer l’agent dans ce dossier.",

  thought: "Réflexion",
  nextView: "Changer de vue",
  views: { normal: "Résumée", thinking: "Réflexion", detailed: "Détaillée" },
  viewNotes: {
    normal: "Le travail de l’agent tient en une ligne entre deux messages.",
    thinking: "Comme la vue résumée, avec les réflexions de l’agent.",
    detailed: "Chaque action avec son résultat, et les réflexions.",
  },
  beside: "Ouvrir à côté",
  besideHint: "Alt + clic dans la liste, ou glisse-la à côté",
  leave: "Fermer ce côté",
  duplicate: "Dupliquer",
  duplicating: "Duplication en cours…",
  copyOf: (title: string) => `${title} (copie)`,
  goBack: "Revenir ici",
  goBackTitle: "Revenir avant ce message ?",
  goBackText:
    "Ce message et tout ce qui le suit quitteront la conversation, et l’agent les oubliera. Le message revient dans la zone de saisie.",
  goBackNoFiles: "L’état des fichiers à ce moment n’est pas connu : ils ne bougeront pas.",
  goBackFiles: (count: number) =>
    count > 1 ? `Remettre aussi ${count} fichiers comme avant` : "Remettre aussi 1 fichier comme avant",
  goBackFilesNote:
    "Tout ce qui a changé dans le projet depuis ce message y est, même si ce n’est pas l’agent.",
  goBackConfirm: "Revenir",
  duplicateHere: "Garder et dupliquer",
  duplicateHereNote:
    "« Garder et dupliquer » laisse cette conversation comme elle est et en ouvre une autre qui s’arrête avant ce message.",
  oneMoment: "Un instant…",
  branchProblem: (reason: string): string => {
    switch (reason) {
      case "busy":
        return "Possible quand l’agent aura terminé.";
      case "no_point":
        return "L’agent ne retrouve pas ce message avec certitude dans sa mémoire. Rien n’a changé. Essaie avec un autre message.";
      case "untrusted":
        return "Tu as retiré ta confiance à ce dossier. Envoie un message pour la redonner.";
      case "no_rewind":
        return "Cet agent ne sait pas encore revenir à un message précis. Tu peux dupliquer toute la conversation depuis son menu, dans la liste.";
      case "no_branch":
        return "Cet agent ne sait pas revenir en arrière ni dupliquer.";
      case "apart":
        return "Une conversation qui travaille dans sa propre copie du projet ne peut pas encore être dupliquée.";
      case "changed":
        return "Un fichier a changé entre-temps. Rien n’a été modifié. Recommence.";
      default:
        return reason;
    }
  },
  activity: ([first = "", ...rest]: string[]) =>
    rest.length === 0
      ? first
      : `${first}, et ${rest.length} ${rest.length === 1 ? "autre action" : "autres actions"}`,
  missed: (count: number) => (count === 1 ? "1 non aboutie" : `${count} non abouties`),
  toolStatus: {
    pending: "en attente",
    in_progress: "en cours",
    completed: "fait",
    failed: "non abouti",
    interrupted: "interrompu",
  } as Record<string, string>,

  permissionFrom: (agent: string) => `Le sous-agent « ${agent} » attend ta décision`,
  permissionMore: (count: number) =>
    count === 1 ? "1 autre demande suit" : `${count} autres demandes suivent`,
  asks: {
    run: "Lancer cette commande ?",
    change: (file: string) => `Modifier ${file} ?`,
    changeMany: (count: number) => `Modifier ${count} fichiers ?`,
    create: (file: string) => `Créer ${file} ?`,
    remove: (file?: string) => (file ? `Supprimer ${file} ?` : "Supprimer un fichier ?"),
    move: (file?: string) => (file ? `Déplacer ${file} ?` : "Déplacer un fichier ?"),
    read: (file?: string) => (file ? `Lire ${file} ?` : "Lire ces fichiers ?"),
    web: "Consulter le web ?",
    use: (name: string) => `Utiliser ${name} ?`,
    other: "Autoriser cette action ?",
  },
  showAll: (lines: number) => `Tout afficher (${lines} lignes)`,
  approvePlan: "Approuver ce plan ?",
  siteTitle: (site: string, access: "read" | "act") =>
    access === "read" ? `Laisser l’agent voir ${site} ?` : `Laisser l’agent agir sur ${site} ?`,
  siteNote: {
    read: "Il verra les pages de ce site comme toi, y compris tes comptes si tu y es connecté dans l’aperçu.",
    act: "Il pourra cliquer et écrire à ta place sur ce site. Les mots de passe et les cartes restent à toi.",
  },
  siteOnce: "Dans cette conversation, 24 h",
  siteAlways: "Toujours laisser voir ce site",
  allow: "Autoriser",
  reject: "Refuser",

  replies: "Réponses proposées",
  advised: "Recommandée",
  repliesKeys: "Prendre la première, quand rien n’est écrit",
  questionStep: (step: number, all: number) => `${step} sur ${all}`,
  questionNext: "Suivant",
  questionBack: "Question précédente",
  questionTitle: "L’agent te pose une question",
  openPage: "Ouvrir la page",
  on: "Activé",
  off: "Désactivé",
  /** How many choices the agent wants. */
  howMany: (least: number, most: number | null) =>
    most === null ? `Au moins ${least}` : least === 0 ? `Au plus ${most}` : `De ${least} à ${most}`,
  compacted: "La conversation a été résumée, pour faire de la place.",
  reply: "Répondre",
  skip: "Passer",

  project: "Projet",
  projectReading: "Lecture du projet…",
  understand: "Comprendre ce projet",
  understandNamed: (name: string) => `Comprendre ${name}`,
  understandAgain: "Refaire cette page",
  projectWhy: "Tu obtiens ici, en une page :",
  projectGets: [
    "à quoi il sert, en quelques phrases",
    "un schéma de ses parties et de leurs liens, à explorer jusqu’au code",
    "un exemple, étape par étape, de ce qui se passe quand on l’utilise",
    "ses commandes, pour l’installer, le lancer et le tester",
  ],
  projectEmpty: "Ce projet est encore vide. Il y aura quelque chose à comprendre dès les premiers fichiers.",
  projectExplaining: "Cette page se remplira toute seule.",
  projectStopped: "L’analyse s’est arrêtée avant la fin.",
  runIt: "Ouvrir dans le terminal",
  runNote: "Écrit cette commande dans le terminal de Semper. Entrée la lance.",
  projectOutdated: "Les dossiers du projet ont changé depuis cette analyse.",
  projectFollow: "Voir la conversation",
  projectNoStart: "Le projet ne donne pas de commande.",
  projectExplainNote: (agent: string) => `Avec ${agent}. Compte dans ta consommation.`,
  /** The message sent to the agent. It names the tools of `project.rs`. */
  projectRequest:
    "Analyse ce projet pour remplir sa page « Comprendre » : à quoi il sert, un schéma de son architecture, un exemple étape par étape de ce qui se passe quand on l’utilise, un schéma de ses données s’il en garde dans des tables, et ses commandes. Commence par project_parts, lis le code sans rien lancer ni modifier, puis utilise project_explain. Si tu n’as pas ces outils, dis-moi d’ouvrir une nouvelle conversation.",
  enterBlock: "Entrer dans ce bloc",
  enterBlockNote: "Ou double-clique dessus. Échap pour ressortir.",
  explainBlock: "Montrer ce qu’il y a dedans",
  explainBlockAgain: "Refaire ce schéma",
  blockExplaining: "Son schéma arrive tout seul.",
  blockRequest: (title: string, block: string) =>
    `Montre l’intérieur du bloc « ${title} » de la page « Comprendre ». Commence par project_parts avec block: "${block}", lis ses fichiers sans rien lancer ni modifier, puis utilise project_detail avec le même block. Si tu n’as pas ces outils, dis-moi d’ouvrir une nouvelle conversation.`,
  projectBy: (agent: string, at: number) =>
    `Analysé par ${agent} le ${new Date(at).toLocaleDateString(locale, { day: "numeric", month: "long" })}`,
  stale: "à revoir",
  staleNote: "Ces lignes ont changé depuis l’explication",
  projectFiles: (count: number, more: boolean) =>
    `${more ? "Plus de " : ""}${count.toLocaleString(locale)} ${count > 1 ? "fichiers" : "fichier"}`,
  languagesOther: "Autres",
  pulse: (count: number, last: string) => (count === 0 ? `Dernier commit : ${last}` : `${commits(count)} en 30 jours, dernier : ${last}`),
  languageShare: (name: string, share: number) =>
    `${name} ${share < 1 ? "< 1" : Math.round(share)} %`,
  licence: "Licence",
  licenceNone: "Sans licence",
  licenceNoneNote: "Aucune licence trouvée. Si ce code n’est pas de toi, demande avant de le réutiliser.",
  licenceRead: "Licence à lire avant de réutiliser ce code.",
  /** By the start of its short name. In brief, never complete. */
  licenceWhat: {
    MIT: "En bref : réutilisable, même modifié ou vendu, en gardant la mention d’origine.",
    ISC: "En bref : réutilisable, même modifié ou vendu, en gardant la mention d’origine.",
    BSD: "En bref : réutilisable, même modifié ou vendu, en gardant la mention d’origine.",
    Apache:
      "En bref : réutilisable, même modifié ou vendu, en gardant les mentions et en signalant tes changements.",
    MPL: "En bref : réutilisable, mais les fichiers d’origine que tu modifies restent ouverts si tu distribues.",
    AGPL: "En bref : si tu distribues ta version ou la proposes en ligne, son code doit être ouvert sous la même licence.",
    LGPL: "En bref : utilisable comme bibliothèque ; si tu la modifies et la distribues, tes changements restent ouverts.",
    GPL: "En bref : si tu distribues ta version, son code doit être ouvert sous la même licence.",
    Unlicense: "En bref : sans condition.",
  } as Record<string, string>,
  projectMade: "Comment c’est fait",
  projectExport: "Enregistrer cette page dans un fichier, pour quelqu’un qui n’a pas Semper",
  projectWorks: "Comment ça marche",
  projectKeeps: "Ce qu’il garde",
  projectStart: "Commandes du projet",
  startIn: (folder: string) => `Dans ${folder} :`,
  widen: "Agrandir",
  narrow: "Réduire",
  filesChanged: (count: number) => (count === 1 ? "1 fichier changé" : `${count} fichiers changés`),
  blockUses: "Utilise :",
  blockUsedBy: "Utilisé par :",
  blockFiles: "Fichiers :",
  /** A link that SEMPER did not find in the code. */
  linkTold: "d’après l’agent",
  artifacts: "Artifacts",
  allArtifacts: "Tous les artifacts du projet",
  noArtifacts: "Rien pour l’instant. Demande à l’agent une page, un document ou une image.",
  artifactKinds: { page: "Page", text: "Document", image: "Image" },
  versions: "Versions",
  version: (number: number) => `Version ${number}`,
  backToVersion: "Revenir à cette version",
  exportAs: "Exporter",
  exportPdf: "PDF",
  exportPicture: "Image (PNG)",
  exportFile: (format: string) => `Fichier ${format}`,
  exporting: "Export en cours…",
  exported: (name: string) => `Enregistré : ${name}`,
  pointAt: "Montrer un élément à l’agent",
  pointing: "Clique sur ce que tu veux changer. Échap pour annuler.",
  pointedAt: (where: string) => `l’élément \`${where}\` :`,
  pageFailed: "La page a une erreur :",
  fixWithAgent: "Corriger avec l’agent",
  fixPage: "la page a une erreur, corrige-la.",
  draftKept: "Tu as des modifications à la main.",
  fullScreen: "Plein écran",
  openElsewhere: "Ouvrir hors de Semper",
  copyContent: "Copier le contenu",
  olderVersion: "Version précédente",
  newerVersion: "Version suivante",
  whatChanged: "Ce qui a changé",
  pageWidth: "Largeur de la page",
  pageWidths: { fit: "Ajusté", phone: "Téléphone", tablet: "Tablette", computer: "Ordinateur" },
  keepVisual: "Garder",
  keepVisualHint: "Le ranger dans les artifacts du projet et l’ouvrir à côté",
  noVisual: "Ce visuel ne s’affiche pas.",
  artifactTalkAbout: (title: string, id: number) => `À propos de l’artifact « ${title} » (${id}) : `,
  when: (at: number) =>
    new Date(at).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
  diagram: "Schéma",
  diagramOpen: "Ouvrir",
  diagramLarger: "Agrandir (Ctrl + molette)",
  diagramSmaller: "Réduire (Ctrl + molette)",
  diagramWhole: "Tout voir",
  diagramWholeNote: "Voir tout le schéma. Glisse pour te déplacer.",
  diagramHint: "Clique sur un bloc pour voir ce qu’il fait et son code.",
  diagramDeepHint:
    "Clique sur un bloc pour voir ce qu’il fait et son code. Double-clique sur un bloc empilé pour entrer dedans.",
  diagramLost: "Ces lignes ont changé depuis le schéma. Ouvre le fichier, ou demande un nouveau schéma.",
  diagramNoCode: "Ce bloc est hors du code de ce projet.",
  diagramPlanned: "Pas encore codé",
  diagramNoneYet: "Cette partie n’est pas encore codée, ou elle est hors du code de ce projet.",
  diagramLinks: { main: "Trajet principal", side: "Autres liens", wait: "On attend quelqu’un" },
  diagramTalk: "En parler",
  diagramChanged: (count: number) => (count === 1 ? "1 bloc changé" : `${count} blocs changés`),
  diagramStale: (count: number, steps: boolean) =>
    count === 1
      ? `1 ${steps ? "étape" : "bloc"} à revoir : son code a changé`
      : `${count} ${steps ? "étapes" : "blocs"} à revoir : leur code a changé`,
  /** Who tells what to whom. */
  tablesHint: "Clique sur une table pour voir à quoi elle sert et son code. Un lien va de ∞ à 1 : plusieurs lignes d’un côté, une seule de l’autre.",
  statesHint: "Clique sur un état pour voir ce qu’il veut dire et son code. Point plein : le début. Point entouré : la fin.",
  tableMore: (count: number) => (count === 1 ? "1 autre colonne" : `${count} autres colonnes`),
  exchangeStep: (number: number, title: string, from: string, to: string) =>
    from === to ? `${number}. ${title}, ${from}` : `${number}. ${title}, ${from} vers ${to}`,
  exchangeHint: "Clique sur une étape pour voir ce qui s’y passe et son code.",
  exchangeNoCode: "Cette étape est hors du code de ce projet.",
  exchangeAnswer: "Réponse",
  exchangeAlways: "Dans tous les cas",
  /** Begins a message, to be continued by the user. */
  diagramTalkAbout: (block: string, diagram: string, source: { path: string; line: number } | undefined, steps: boolean) =>
    `À propos ${steps ? "de l’étape" : "du bloc"} « ${block} » du schéma « ${diagram} »${source ? ` (${source.path}:${source.line})` : ""} : `,
  andMore: (count: number) => `et ${count} de plus`,

  changes: "Modifications",
  changesNote:
    "Tout ce qui a changé dans le projet, par l’agent, ses commandes ou toi. Les fichiers ignorés par Git et ceux de plus de 10 Mo n’y sont pas.",
  changedBlocks: (count: number) => (count > 1 ? `${count} blocs touchés sur le schéma` : "1 bloc touché sur le schéma"),
  reviewed: "Relu",
  reviewNote: "Marque ce fichier comme relu et ouvre le suivant. S’il change, il sera à relire.",
  reviewedOf: (read: number, all: number) => `${read} sur ${all} ${read > 1 ? "relus" : "relu"}`,
  unchanged: (count: number) => (count > 1 ? `${count} lignes non modifiées` : "1 ligne non modifiée"),
  showLines: "Les afficher",
  undoPart: "Annuler ce morceau",
  undoneLines: "1 morceau remis comme avant.",
  folderGone: "Le dossier de cette conversation n’existe plus.",
  noChanges: "Aucun fichier n’a changé.",
  changesUnknown: "L’état du dossier n’est pas encore connu : il est noté à chaque message.",
  since: "Depuis",
  sinceWhat: { start: "Depuis le début", message: "Dernier message" },
  changeKind: { added: "nouveau", deleted: "supprimé" },
  undo: { added: "Supprimer ce fichier", modified: "Annuler", deleted: "Rétablir ce fichier" },
  undoAll: "Tout annuler",
  undoAllConfirm: (files: number) => `Annuler ${files > 1 ? `les ${files} fichiers` : "ce fichier"}`,
  undoLocked: "Possible quand l’agent aura terminé",
  undone: (count: number) =>
    count === 1 ? "1 fichier remis comme avant." : `${count} fichiers remis comme avant.`,
  redo: "Remettre les modifications",
  restoreProblem: (reason: string) =>
    ({
      busy: "Un agent travaille dans ce dossier. Attends qu’il ait terminé.",
      changed: "Un de ces fichiers vient de changer. La liste est à jour : vérifie et recommence.",
    })[reason] ?? reason,
  binary: "Ce fichier n’est pas du texte.",
  tooLong: "Trop de lignes ont changé pour les afficher ici.",
  onlyLineEnds: "Seules les fins de ligne ont changé.",
  otherEdits: "Autres éditions de l’agent",
  otherEditsNote:
    "Hors du projet ou ignorées par Git : Semper ne peut pas les annuler. Celles déjà revenues au point de départ sont aussi listées ici.",

  terminal: "Terminal",
  newTerminal: "Nouveau terminal",
  endTerminal: "Terminer ce terminal",
  findInTerminal: "Chercher dans le terminal",
  hide: "Masquer",
  noTerminal: "Aucun terminal ouvert dans cette conversation.",
  quote: "Citer dans le message",

  preview: "Aperçu",
  address: "Adresse",
  back: "Page précédente",
  reload: "Recharger",
  openOutside: "Ouvrir dans le navigateur",
  startServer: "Lancer",
  startingServer: "Démarrage…",
  stopServer: "Arrêter",
  serverRuns: "Serveur local en marche",
  logs: "Journal",
  loading: "Chargement…",
  previewHint: "Lance un serveur, ou écris l’adresse d’un site.",
  previewEmpty:
    "Écris l’adresse d’un site, ou demande à l’agent de lancer le projet dans l’aperçu.",
  blockedPage: (url: string) => `Non ouvert ici : ${url}`,
  newTab: "Nouvel onglet",
  closeTab: "Fermer l’onglet",
  agentTab: "L’agent travaille dans cet onglet",
  siteAccess: {
    none: "L’agent ne voit pas ce site",
    read: "L’agent peut voir ce site",
    act: "L’agent peut voir ce site et y agir",
  },
  takeBack: "Retirer",
  clearCookies: "Tout déconnecter",
  clearCookiesNote: "Efface les cookies et données de tous les sites ouverts dans l’aperçu",
  previewProblem: (reason: string) =>
    reason === "changed"
      ? "La commande de ce serveur vient de changer. Relis-la avant de le lancer."
      : reason.includes("only opens web pages") || reason.includes("invalid")
        ? "Ce n’est pas une adresse de site."
        : reason.includes("too many tabs")
          ? "Trop d’onglets ouverts. Ferme-en un."
          : reason,

  files: "Fichiers",
  openFile: "Ouvrir",
  showTree: "Afficher l’arborescence",
  treeRight: "Arborescence à droite",
  showIgnored: "Fichiers ignorés par Git",
  wrapLines: "Retour à la ligne",
  foldAll: "Tout replier",
  copyPath: "Copier le chemin",
  seeLook: "Aperçu",
  searchFile: "Chercher un fichier",
  reveal: "Voir dans l’explorateur",
  openWith: (editor: string) => `Ouvrir dans ${editor}`,
  edit: "Modifier",
  save: "Enregistrer",
  discardEdit: "Abandonner",
  discardTitle: "Abandonner tes modifications ?",
  discardText: (file: string) => `Ce que tu as écrit dans ${file} sera perdu.`,
  unsavedEdits: "Pas encore enregistrés",
  locked: {
    outside: "Ce fichier n’est pas dans le dossier de la conversation.",
    format:
      "Ce fichier n’est pas en UTF-8, ou mélange plusieurs fins de ligne. L’enregistrer ici l’abîmerait.",
  },
  fileChanged:
    "Ce fichier a changé pendant que tu le modifiais. Voici ce que ta version changerait à celle du disque.",
  fileGone: "Ce fichier n’existe plus sur le disque. Ta version est toujours là.",
  keepMine: "Garder ma version",
  takeTheirs: "Prendre celle du disque",
  notSaved: (reason: string) => `Le fichier n’a pas été enregistré : ${reason}`,
  editorPhrases: {
    Find: "Chercher",
    Replace: "Remplacer",
    next: "suivant",
    previous: "précédent",
    all: "tout",
    "match case": "casse",
    regexp: "expression",
    "by word": "mot entier",
    replace: "remplacer",
    "replace all": "tout remplacer",
    close: "fermer",
  } as Record<string, string>,
  comment: "Ton commentaire pour l’agent",
  commentLine: (line: number) => `Commenter la ligne ${line}`,
  addComment: "Ajouter au message",
  commented: (path: string, line: number, removed: boolean, code: string, comment: string) =>
    `Dans \`${path}\`, ligne ${line}${removed ? " (supprimée)" : ""} :\n${code}\n${comment}`,
  notText: "Ce fichier est trop gros, ou n’est pas du texte.",
  notPlayed: "Semper ne peut pas lire ce fichier, ou pas en entier.",
  openPlayer: "Ouvrir dans ton lecteur",
  unreadable: (path: string) => `Impossible de lire ${path}.`,
  newFile: "nouveau",
  close: "Fermer",
  copy: "Copier",
  copied: "Copié",
  fullDate: (at: number) => new Date(at).toLocaleString(locale, { dateStyle: "full", timeStyle: "short" }),
  seeCode: "Voir le code",
  seeDrawing: "Voir le dessin",
  footnotes: "Notes",
  footnoteBack: "Retour au texte",
  /** The title of what an agent sets apart in its answer. */
  framed: {
    note: "À savoir",
    tip: "Conseil",
    important: "Important",
    warning: "Attention",
    caution: "Danger",
  },

  handoverTitle: "Continuer avec un autre agent",
  handoverText:
    "Il reçoit le texte de cette conversation et la liste des actions faites, puis continue dans le même dossier. Tout cela est envoyé au fournisseur de son modèle. Il démarre dans son propre mode, affiché sous le champ de message.",
  handoverGo: "Continuer",
  handoverOffer: "Continuer avec un autre agent…",
  handoverProblem: (reason: string) =>
    reason === "busy" ? "Un agent ou une commande travaille encore. Attends la fin, ou arrête-le." : reason,
  goOn: "Reprends là où ça s’est arrêté.",

  /** Why an answer ended early, by the word of the protocol. */
  endedWhy: {
    max_tokens: "La réponse a atteint sa longueur maximale. Écris « continue » pour avoir la suite.",
    max_turn_requests: "L’agent a atteint son nombre maximal d’étapes. Écris « continue » pour qu’il reprenne.",
    refusal: "Le modèle a refusé de répondre à ce message.",
    cancelled: "L’agent s’est arrêté avant la fin.",
  } as Record<string, string>,
  /** Ends the sentence of `untracked`. */
  tooManyFiles: "il contient trop de fichiers.",
  /** The same. */
  noGit: "il faut Git, gratuit, sur git-scm.com. Relance Semper ensuite.",
  notice: (code: string | undefined, text: string): string => {
    switch (code) {
      case "stopped":
        return "Arrêté. L’agent et toutes ses commandes sont fermés ; ton prochain message reprendra la conversation.";
      case "context_lost":
        return "L’agent n’a pas retrouvé sa mémoire de cette conversation : il repart avec le texte de vos échanges.";
      case "copy_again":
        return `La copie de cette conversation et sa branche n’existaient plus. Semper les a refaites à partir de ${text}. Ce qui n’était dans aucun commit n’a pas pu revenir.`;
      case "one_folder":
        return "Cet agent ne sait travailler que dans un dossier : il ne reçoit pas les autres dossiers du projet.";
      case "servers_missing":
        return `Serveurs non donnés à l’agent, car ils ne marchent pas : ${text}. Essaie-les dans Réglages, page Outils.`;
      case "mode":
        return `L’agent est passé en mode « ${text} ».`;
      case "work":
        return `Cette commande n’a pas pu être arrêtée : ${text}`;
      case "setting":
        return `Ce réglage n’a pas été appliqué : ${text}`;
      case "untracked":
        return `Les changements de ce dossier ne peuvent pas être suivis ni annulés : ${text}`;
      case "restored_lines":
        return `Un morceau remis comme avant : ${text}.`;
      case "restored":
      case "redone": {
        const files = text.split("\n");
        const what = files.length <= 3 ? files.join(", ") : `${files.length} fichiers`;
        return code === "redone" ? `Modifications rétablies : ${what}.` : `Remis comme avant : ${what}.`;
      }
      case "ended":
        return `L’agent s’est interrompu (${text}).`;
      case "quota":
        return `Limite du compte atteinte : ${text}`;
      case "handover":
        return `La suite se fait avec ${text}. Il reçoit le texte des échanges avec ton prochain message.`;
      case "signed_out":
        return `Connecte-toi à l’agent, puis renvoie ton message.${text && `\n${text}`}`;
      case "compacted":
        return "La conversation a été résumée, pour faire de la place.";
      case "not_compacted":
        return `L’agent n’a pas pu résumer la conversation.${text && `\n${text}`}`;
      case "failed":
        return `L’agent n’a pas pu continuer : ${text}`;
      default:
        return text;
    }
  },
});
