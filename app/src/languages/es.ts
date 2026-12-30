import type { Texts } from "../strings";
import { ago, region } from "./region";

const locale = region("es");
const commits = (count: number) =>
  count === 1 ? "1 commit" : `${count.toLocaleString(locale)} commits`;
/** The day only when it is not today or tonight. */
const at = (date: Date) => {
  const near = date.getTime() - Date.now() < 20 * 60 * 60 * 1000;
  const time = date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const day = date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  // One o'clock is singular.
  return `${near ? "" : `el ${day}, `}${/^0?1\D/.test(time) ? "a la" : "a las"} ${time}`;
};
const files = (count: number) => `${count.toLocaleString(locale)} ${count === 1 ? "archivo" : "archivos"}`;

export const es: Texts = {
  newConversation: "Nueva conversación",
  newInFolder: (folder) => `Nueva conversación en ${folder}`,
  newLoose: "Nueva conversación sin proyecto",
  noProject: "Sin proyecto",
  noProjectNote: "Para charlar. Después puedes convertirla en un proyecto.",
  makeProject: "Convertir en proyecto",
  makeProjectNote: "Su carpeta y la conversación se quedan como están.",
  projects: "Proyectos",
  showMore: (count) => `Ver ${count} más`,
  showLess: "Ver menos",
  asksQuestion: "Te hace una pregunta",
  seeChanges: "Ver los cambios",
  withValue: (name, value) => `${name}: ${value}`,
  archives: "Archivadas",
  archivesNote: "Las conversaciones que has archivado. Ábrelas, devuélvelas a la lista o elimínalas.",
  archivesEmpty: "No hay nada aquí. Para archivar una conversación, elige “Archivar” en su menú.",
  usage: "Uso",
  usageTitle: "Uso de los agentes",
  spentToday: "Hoy",
  usageNone: "Aún no hay datos. Llegan cuando el agente trabaja, si los comunica.",
  usageAgain: "Ha empezado un nuevo período. Los datos llegarán cuando el agente trabaje.",
  usageTold: (name, ago) => `Según ${name}, ${ago}`,
  usageCost: (name) => `Según el agente ${name}, por lo que haces aquí. La referencia es la factura de tu cuenta.`,
  usageCosts: "Según tus agentes, por lo que haces aquí. La referencia es la factura de tu cuenta.",
  usageOthers: (count) => (count === 1 ? "+ 1 más" : `+ ${count} más`),
  usageAccount: "Ver mi cuenta",
  usageShow: "Mostrar",
  usageShown: { today: "Si se ha usado hoy", always: "Siempre", never: "Nunca" },
  library: "Biblioteca",
  libraryNote: "Las páginas, los documentos y las imágenes que han creado tus agentes, en todos tus proyectos.",
  libraryEmpty: "Nada por ahora. Pide a un agente una página, un documento o una imagen: los encontrarás aquí.",
  everyKind: "Todo",
  panelButtons: "Paneles",
  /** In a narrow list: the unit is enough. */
  short: (time) => {
    const minutes = Math.floor(time / 60_000);
    if (minutes < 1) return "ahora";
    if (minutes < 60) return `${minutes} min`;
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h`;
    return `${Math.floor(minutes / 60 / 24)} d`;
  },
  conversations: "Conversaciones",
  chooseFolder: "Elegir una carpeta",
  home: "Inicio",
  homeTitle: "¿Qué quieres hacer?",
  welcomeTitle: "Te damos la bienvenida a Semper",
  welcomeNote: "Tus agentes de código, en un mismo lugar. Cada uno es el programa de su propio fabricante, con su propia cuenta.",
  welcomeStart: "¿Por dónde empezamos?",
  welcomeAgent: "¿Qué agente quieres conectar?",
  welcomeInstall: "Ahora, instálalo.",
  connectAgent: "Conectar",
  everyAgent: "Ver todos los agentes",
  welcomeNode: "Primero, Node.js. Los agentes lo necesitan.",
  install: "Instalar",
  installNote: "«Instalar» ejecuta este comando aquí, en un terminal. Si pregunta algo, responde allí. Semper ve por sí solo cuándo ha terminado.",
  signInOnce: "Instalado. Inicia sesión una vez, en el terminal.",
  installedElsewhere: "¿Ya está instalado en otro sitio?",
  homeAsking: "Esperándote",
  homeNow: "Ahora mismo",
  homeCalm: "Todo leído. Nada te espera.",
  homeWaits: (n) => (n === 1 ? "1 agente te espera" : `${n} agentes te esperan`),
  homeWorks: (n) => (n === 1 ? "1 agente trabaja" : `${n} agentes trabajan`),
  homeToRead: (n) => (n === 1 ? "1 respuesta por leer" : `${n} respuestas por leer`),
  markAllRead: "Marcar todo como leído",
  draftOf: (words) => `Borrador: ${words}`,
  homeProjects: "Retomar",
  compareWith: (name) => `Comparar con ${name}`,
  compareSee: "Ver la comparación",
  compareNote: "Un agente lee los dos proyectos sin cambiar nada. Cuenta en tu uso.",
  compareNamed: (mine, theirs) => `${mine} y ${theirs}`,
  compareRequest: (mine, theirs) =>
    `Compara «${mine}», el proyecto de esta conversación, con «${theirs}». Lee los dos sin ejecutar ni cambiar nada. Dime qué tienen en común, qué los distingue de verdad y, sobre todo, qué vale la pena tomar de «${theirs}» para «${mine}», y dónde. Cita los archivos y las líneas, con el nombre del proyecto al principio de cada ruta. Si nada vale la pena, dilo.`,
  projectHere: "El proyecto de esta conversación",
  filesOfOther: (name) => `Archivos de ${name}, no de esta conversación.`,
  filesBack: (name) => `Volver a ${name}`,
  projectChoice: "Proyecto",
  starting: "Preparando…",
  ago: (at) => (Date.now() - at < 60_000 ? "ahora mismo" : ago(locale, at)),
  lasting: (minutes) =>
    minutes < 1 ? "ahora mismo" : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`,
  stepsDone: (done, all) => `${done} de ${all}`,
  fileCount: files,
  addProject: "Añadir un proyecto",
  fromFolder: "Abrir un proyecto",
  fromFolderNote: "Una carpeta que ya tienes en tu PC.",
  fromAddress: "Descargar un proyecto",
  fromAddressNote: "Desde GitHub u otra dirección.",
  newProject: "Crear un proyecto",
  newProjectNote: "Una carpeta nueva que el agente llena contigo.",
  justTalk: "Solo charlar",
  justTalkNote: "Sin proyecto. Después puedes crear uno.",
  projectAddress: "Dirección del proyecto",
  projectName: "Nombre del proyecto",
  createProject: "Crear el proyecto",
  putIn: "Guardar en",
  change: "Cambiar",
  stepBack: "Atrás",
  download: "Descargar",
  downloading: "Descargando…",
  stopDownload: "Detener",
  whereToWork: "Dónde trabajar",
  inFolder: "En la carpeta",
  inFolderNote: "Los cambios van directamente a tu proyecto.",
  inCopy: "En una copia separada",
  noGitNote: "Esta carpeta aún no tiene historial de Git: no hay ramas ni copia separada.",
  branch: "Rama del proyecto",
  findBranch: "Buscar o crear una rama",
  copyBranch: "Copiar el nombre de la rama",
  newBranch: (name) => `Crear la rama ${name}`,
  branchElsewhere: "Esta rama ya está abierta en otra carpeta, por ejemplo en una copia separada.",
  newBranchFrom: (from) => `A partir de ${from}, con tus cambios pendientes`,
  copyFrom: "La copia parte de",
  folderWhere: (branch, folder) => `Carpeta del proyecto, en la rama ${branch}\n${folder}`,
  branchMoved: (was, now) => `Esta conversación trabajaba en la rama ${was}. El proyecto está ahora en ${now}.`,
  backToBranch: (was) => `Volver a ${was}`,
  switchProblem: (name, reason) => {
    if (reason === "busy") return "Hay un agente trabajando en este proyecto. Podrás cambiar de rama cuando termine.";
    if (reason === "changes")
      return `Hay cambios pendientes que impiden pasar a ${name}. No se ha cambiado nada. Haz un commit y vuelve a intentarlo.`;
    if (reason === "exists") return `Ya hay una rama ${name}, aquí o en línea.`;
    if (reason === "bad_name")
      return `Git no acepta ${name} como nombre de rama. Prueba con letras, números y guiones.`;
    if (reason === "untrusted") return "Aún no has indicado que confías en esta carpeta.";
    return `No se pudo pasar a ${name}: ${reason}`;
  },
  projectProblem: (reason) => {
    if (reason === "bad_address")
      return "Esta dirección no es la de un repositorio. Ejemplo: https://github.com/autor/proyecto";
    if (reason === "in_use") return "Un programa sigue usando este repositorio. Ciérralo y vuelve a intentarlo.";
    if (reason === "exists") return "Ya hay una carpeta con ese nombre en ese lugar.";
    if (reason === "bad_name") return "Windows no acepta este nombre de carpeta.";
    if (reason === "too_long") return "La descarga tardaba demasiado y se ha detenido.";
    if (/not found|could not read Username|terminal prompts disabled|Authentication|Could not read from remote/i.test(reason))
      return "Este repositorio no existe, o no tienes acceso a él.";
    if (/Could not resolve host|Failed to connect|timed out/i.test(reason))
      return "El sitio no responde. Comprueba tu conexión.";
    return `No se pudo añadir el proyecto: ${reason}`;
  },
  noAgent: "Primero conecta un agente.",

  search: "Buscar",
  find: "Buscar",
  findHint: "Conversación, archivo, comando…",
  findGroups: {
    conversations: "Conversaciones",
    files: "Archivos",
    commands: "Comandos",
    projects: "Nueva conversación en",
    said: "En los mensajes",
  },
  showPanel: (panel: string) => `Mostrar: ${panel}`,
  hidePanel: (panel: string) => `Ocultar: ${panel}`,
  settingsPage: (page: string) => `Configuración: ${page}`,
  shrinkWindow: "Minimizar",
  enlargeWindow: "Maximizar",
  restoreWindow: "Restaurar",
  closeWindow: "Cerrar la ventana",
  nothingFound: "No hay coincidencias.",
  actions: "Acciones",
  rename: "Cambiar nombre",
  pin: "Fijar",
  unpin: "Desfijar",
  pinned: "Fijadas",
  dropToPin: "Suelta aquí para fijar",
  arrangeList: "Organizar la lista",
  listBy: "Agrupar",
  listGroupings: { project: "Por proyecto", date: "Por fecha", none: "Sin grupos" },
  listSort: "Ordenar",
  projectOptions: "Opciones del proyecto",
  elsewhere: "Retomar una conversación de un agente…",
  elsewhereIn: (project: string) => `Conversaciones fuera de Semper, ${project}`,
  elsewhereNote: "Las que has tenido en este proyecto con tus agentes, fuera de Semper. Haz clic en una para seguir aquí.",
  elsewhereTaking: "Trayendo la conversación…",
  elsewhereLooking: "Tus agentes están buscando…",
  /** Agents that do not tell. */
  elsewhereSilent: (names: string[]) =>
    names.length === 1 ? `${new Intl.ListFormat(locale).format(names)} no da la lista de sus conversaciones.` : `${new Intl.ListFormat(locale).format(names)} no dan la lista de sus conversaciones.`,
  projectColour: "Color del proyecto",
  projectColours: ["Azul", "Naranja", "Verde", "Rosa", "Amarillo", "Turquesa", "Rojo", "Lima", "Índigo", "Celeste"],
  listSorts: { recent: "Más recientes primero", name: "Por nombre" },
  ages: {
    today: "Hoy",
    yesterday: "Ayer",
    week: "Últimos 7 días",
    month: "Últimos 30 días",
    older: "Más antiguas",
  },
  group: "Agrupar…",
  groupTitle: "Poner en un grupo",
  newGroup: "Nombre del nuevo grupo",
  createGroup: "Crear el grupo",
  ungroup: "Quitar del grupo",
  archive: "Archivar",
  unarchive: "Desarchivar",
  archiveChildren: "Archivar las conversaciones abiertas desde aquí…",
  archiveTitle: "¿Archivar estas conversaciones?",
  archiveText: "Las encontrarás en «Archivadas».",
  archiveWorking: "Sigue trabajando: al archivarla se detiene.",
  archiveFate: {
    none: "Sin copia separada: los archivos no cambian.",
    over: "Todo está ya en el proyecto: se elimina la copia separada.",
    branch: "Hay commits que no están en el proyecto: se elimina su copia y se conserva su rama.",
    kept: "Hay trabajo sin guardar en Git: su copia se queda en el disco.",
    unknown: "No se pudo comprobar el estado de su copia: se conserva si hay trabajo sin guardar en Git.",
  },
  delete: "Eliminar",
  apartMaking: "Copiando…",
  apartNote: (starts) => {
    const copied = starts.filter(({ branch }) => branch);
    const real = starts.filter(({ branch }) => !branch).map(({ name }) => name);
    const from =
      starts.length === 1
        ? `Parte del último commit de ${copied[0]?.branch}:`
        : `Cada carpeta parte de su último commit, ${copied.map(({ name, branch }) => `${name} (${branch})`).join(", ")}:`;
    return [
      `Trabajar en una copia del proyecto, en su propia rama de Git, sin tocar ${starts.length === 1 ? "la carpeta" : "las carpetas"}.`,
      from,
      "no incluye los cambios sin commit.",
      real.length > 0 && `Sin un commit de Git no hay copia: el agente trabaja directamente en ${real.join(", ")}.`,
    ]
      .filter(Boolean)
      .join(" ");
  },
  notCopied: (folder) => `No es una copia: el agente trabaja directamente en esta carpeta\n${folder}`,
  apartWhere: (branch, folder) => `Copia separada, rama ${branch}\n${folder}`,
  unsavedWork: ({ files, commits }) =>
    [
      files === 1 && "Hay 1 archivo modificado sin commit en Git.",
      files > 1 && `Hay ${files} archivos modificados sin commit en Git.`,
      commits && "Puede que algunos commits no estén en ninguna rama.",
    ]
      .filter(Boolean)
      .join(" ") + " Este trabajo se perderá con la copia separada.",
  copyUnknown: "No se pudo comprobar el estado de la copia separada. Su trabajo podría perderse.",
  merge: "Integrar en el proyecto",
  merging: "En curso…",
  mergeReading: "Comparando con el proyecto…",
  mergeText: (commits, count, into) =>
    `${commits} ${commits === 1 ? "commit" : "commits"} para añadir a la rama ${into} del proyecto. ${
      count === 0 ? "No cambiará ningún archivo" : `${count === 1 ? "Cambiará" : "Cambiarán"} ${files(count)}`
    }.`,
  mergeStarted: (from, into) =>
    `La copia partió de ${from} y el proyecto está en ${into}: también se añadirán los commits de ${from}.`,
  mergeNothing: (into) => `No hay commits nuevos para añadir a la rama ${into} del proyecto.`,
  mergeNothingAnywhere: "No hay commits nuevos para añadir al proyecto.",
  mergeTogether: "Todo se integra a la vez: si falla una carpeta, las demás vuelven a como estaban.",
  mergeStuck: "Todo se integra a la vez: primero resuelve lo que lo impide.",
  mergeUncommitted: (files) =>
    files > 1
      ? `${files} archivos modificados no están en un commit: no se integrarán.`
      : "1 archivo modificado no está en un commit: no se integrará.",
  mergeConflicts: (into) =>
    `Estos archivos han cambiado en ambos lados, en la copia y en ${into}. No se ha modificado nada. El agente puede resolver este conflicto en su copia.`,
  mergeBlocked:
    "En tu proyecto, estos archivos tienen cambios que no están en un commit. Inclúyelos en un commit o deshazlos primero, para no perderlos.",
  mergeMoved: "El proyecto o la copia acaba de cambiar. Esta es la nueva comparación.",
  merged: (into) => `Listo: el trabajo está en la rama ${into} del proyecto.`,
  mergeOver: "Todo está en el proyecto. Al archivar, esta conversación se guarda y se elimina su copia. La encontrarás en «Archivadas».",
  askAgent: "Preparar la petición al agente",
  askCommit: "Guarda tu trabajo en un commit.",
  askCommits: "Guarda tu trabajo en un commit, en cada carpeta que hayas modificado.",
  askConflicts: (into, folder) =>
    `${folder ? `En ${folder}, fusiona` : "Fusiona"} la rama ${into} con la tuya, aquí en tu copia, y resuelve los conflictos conservando el trabajo de ambos lados. Después haz el commit.`,
  deleteAll: "Eliminar con este trabajo",
  deleteTitle: "¿Eliminar esta conversación?",
  deleteText: (title, both) =>
    both
      ? `“${title}” se borrará para siempre, de Semper y del agente. Tus archivos no cambian.`
      : `“${title}” se borrará de Semper para siempre. Tus archivos no cambian. Este agente no sabe borrar: conserva su copia de la conversación.`,
  deleteLoose: (folder) => `Si el agente ha creado archivos, se quedan en ${folder}.`,
  deleteAsides: (count) =>
    count > 1 ? `También se borrarán sus ${count} preguntas aparte.` : "También se borrará su pregunta aparte.",
  askApart: "Pregunta aparte",
  quoteWords: "Citar",
  newAside: "Nueva pregunta",
  asideNote:
    "Haz una pregunta sin interrumpir la conversación. El agente sabe lo que se ha dicho en ella.",
  asideHint: "Haz tu pregunta",
  takeAside: "Añadir a la conversación",
  fromAside: (question, answer) =>
    `Esto es lo que he aprendido en una pregunta aparte.\n\nPregunta: ${question}\n\nRespuesta: ${answer}`,
  family: (asides, copies) =>
    [
      asides > 0 && (asides > 1 ? `${asides} preguntas` : "1 pregunta"),
      copies > 0 && (copies > 1 ? `${copies} copias` : "1 copia"),
    ]
      .filter(Boolean)
      .join(", "),
  signal: {
    asking: "El agente espera tu decisión",
    running: "El agente está trabajando",
    unread: "Terminado, sin leer",
  },
  news: {
    asking: "El agente espera tu decisión.",
    finished: "El agente ha terminado.",
    failed: "El agente se ha detenido.",
  },

  panels: {
    conversations: "Conversaciones",
    project: "Entender",
    files: "Archivos",
    changes: "Cambios",
    preview: "Vista previa",
    artifacts: "Artifacts",
    diagram: "Diagrama",
    aside: "Pregunta aparte",
    terminal: "Terminal",
    beside: "Conversación al lado",
  },
  conversation: "Conversación",
  moveTo: {
    left: "A la izquierda",
    right: "A la derecha",
    bottom: "Debajo de la conversación",
    float: "Por encima",
    window: "En una ventana aparte",
  },
  panelHint: "clic derecho para elegir su lugar",
  /** Read aloud by screen readers. */
  said: {
    open: (panel: string) => `${panel}: panel abierto`,
    close: (panel: string) => `${panel}: panel cerrado`,
    maximize: (panel: string) => `${panel}: panel ampliado`,
    restore: (panel: string) => `${panel}: panel en su tamaño normal`,
    float: (panel: string) => `${panel}: panel por encima`,
    dock: (panel: string) => `${panel}: panel de nuevo en su lugar`,
    popout: (panel: string) => `${panel}: panel en una ventana aparte`,
  },
  nothingHere: "Nada que mostrar por ahora.",
  zoom: "Tamaño de la interfaz",
  zoomLabel: "Toda la interfaz",
  zoomNote: "Amplía o reduce todo Semper, no solo los textos. También con Ctrl y la rueda del ratón.",
  widthLabel: "Ancho de la conversación",
  widthNote: "El ancho máximo de su texto. En una ventana pequeña, los tres son iguales.",
  widths: { narrow: "Estrecho", medium: "Medio", wide: "Ancho" },
  zoomIn: "Ampliar la interfaz",
  zoomOut: "Reducir la interfaz",
  zoomUsual: "Tamaño normal de la interfaz",
  zoomReset: "Restablecer",
  panelPlaces: "Paneles",
  panelPlacesLabel: "Su lugar",
  panelPlacesNote: "Arrastra un panel por su nombre para ponerlo donde quieras. Ahí se queda.",
  resetLayout: "Restablecer la disposición original",
  waiting: (count) => (count > 1 ? `${count} agentes te esperan` : "Un agente te espera"),
  shortcuts: "Atajos de teclado",
  escape: "Esc",
  backquote: "º",
  control: "Ctrl",
  shift: "Mayús",
  keyGroups: { talks: "Conversaciones", agent: "Agente", panels: "Paneles", display: "Pantalla y configuración" },
  keysNote: "Haz clic en un atajo y pulsa las teclas que quieras. Retroceso lo quita, Esc cancela.",
  keysPress: "Pulsa las teclas…",
  keysNone: "Ninguno",
  keysUsual: "Restablecer el original",
  keysReset: "Restablecer todos los originales",
  keysTaken: (label) => `“${label}” usaba estas teclas: se ha quedado sin atajo.`,
  keysKept: (keys) => `${keys} ya sirve para Windows o para escribir. Elige otras teclas.`,
  findHere: "Buscar en la conversación",
  foundAt: (at, all) => (all === 0 ? "Sin resultados" : `${at} de ${all}`),
  foundBefore: "Resultado anterior",
  foundAfter: "Resultado siguiente",
  nextWaiting: "Siguiente conversación que te espera",
  nextConversation: "Conversación siguiente",
  previousConversation: "Conversación anterior",
  chooseMode: "Elegir el modo",
  chooseModel: "Elegir el modelo",
  chooseEffort: "Elegir el esfuerzo",

  plan: "Plan",
  planDone: "Terminado",
  context: (used, size) => `${used.toLocaleString(locale)} de ${size.toLocaleString(locale)} tokens`,
  contextTitle: "Espacio en la conversación y límites",
  memory: "Espacio en la conversación",
  cost: "Gasto de la conversación",
  price: ({ amount, currency }) =>
    amount < 0.01
      ? `< ${(0.01).toLocaleString(locale, { style: "currency", currency })}`
      : amount.toLocaleString(locale, { style: "currency", currency }),
  limits: "Límites de la suscripción",
  tight: (percent) =>
    percent === null || percent >= 100 ? "Límite alcanzado" : `${Math.round(percent)} % del límite`,
  period: { PT5H: "En 5 horas", P7D: "En 7 días" },
  resets: (date) => `Se reinicia ${at(date)}`,

  settings: "Configuración",
  settingsPages: {
    general: "General",
    appearance: "Apariencia",
    keys: "Atajos",
    memory: "Memoria",
    skills: "Skills",
    tools: "Herramientas",
    agents: "Agentes",
    security: "Permisos",
  },
  forAgents: "Tus agentes",
  interfaceLanguage: "Idioma de la interfaz",
  interfaceLanguageNote: "Solo para Semper. Los agentes conservan el suyo.",
  talks: "Conversaciones",
  viewShown: "Vista del trabajo del agente",
  sendWith: "Enviar un mensaje con",
  sendKeys: { enter: "Enter", ctrl: "Ctrl+Enter" },
  sendNotes: { enter: "Mayús+Enter inserta una línea nueva.", ctrl: "Enter inserta una línea nueva." },
  computer: "Equipo",
  shell: "Programa de los terminales",
  shellNote: "Para los terminales que abres tú. Los agentes tienen los suyos.",
  shellAuto: (name) => (name ? `Automático (${name})` : "Automático"),
  commandPrompt: "Símbolo del sistema",
  systemLanguage: "El de Windows",
  memoryNote:
    "Lo que tus agentes recuerdan de una conversación a otra: ellos proponen, tú decides. Las notas útiles se envían al proveedor del modelo: no escribas en ellas contraseñas ni claves.",
  searchNotes: "Buscar en la memoria",
  newNote: "Nueva nota",
  noNotes: "Nada por ahora. Escribe una nota o di “recuerda que…” a un agente.",
  noNoteFound: "Ninguna nota contiene estas palabras.",
  noteTitle: "Lo esencial en una línea",
  noteText: "Los detalles y el porqué",
  noteScope: "Para",
  everyProject: "Todos los proyectos",
  deleteNote: "Eliminar",
  deleteNoteConfirm: "Eliminar para siempre",
  whoRemembers: "Agentes que usan la memoria",
  childTitle: "El agente quiere abrir otra conversación",
  childName: "Título",
  childBrief: "Su encargo",
  childNote: (apart) =>
    `Avanza por su cuenta y su resultado vuelve aquí. ${apart ? "La copia parte del último commit: lo que aún no esté en él faltará." : "Los dos agentes trabajarán en los mismos archivos."}`,
  byAgent: "Escrito por el agente de otra conversación",
  byAgentOf: (title) => `Escrito por el agente de «${title}»`,
  childOpen: "Abrir",
  childHere: "Hacerlo aquí",
  childOpened: "Conversación abierta desde aquí",
  childReport: "Su respuesta",
  childCut: "Interrumpida antes del final",
  childSilent: "El agente no dijo nada.",
  childGone: "Conversación eliminada",
  childFrom: (title) => `Abierta desde «${title}»`,
  childrenOf: (title) => `Abiertas desde «${title}»`,
  letterTitle: "El agente quiere escribir a otra conversación",
  letterTo: "Para",
  letterChoose: "Elige una conversación",
  letterText: "Mensaje",
  letterNamed: (name) => `El agente pidió «${name}».`,
  letterNote: (agent) =>
    `${agent} recibirá este mensaje y su respuesta volverá aquí. Después podrán escribirse sin volver a preguntarte, 3 mensajes como máximo hasta que hables aquí.`,
  letterSent: "Mensaje enviado",
  keepTitle: "El agente quiere recordar esto",
  keepNote: "Puedes corregirlo antes de guardarlo. Después, todos tus agentes podrán usarlo.",
  keep: "Guardar",
  replaces: "Sustituye a:",
  noteProblem: (reason) => {
    switch (reason) {
      case "note_exists":
        return "Otra nota ya tiene este título. Cambia el título o edita la otra nota.";
      case "note_empty":
        return "Hacen falta un título y un texto.";
      case "note_long":
        return "Es demasiado largo para una nota. Deja un solo dato o haz varias notas.";
      default:
        return reason;
    }
  },
  skillsNote:
    "Una skill es un conjunto de instrucciones para un tipo de tarea. Si la añades aquí, sirve a todos tus agentes desde su próximo inicio.",
  addSkill: "Añadir desde una carpeta",
  noSkills:
    "Nada por ahora. Encuentra una skill en Internet, o elige una carpeta que contenga un archivo SKILL.md.",
  skillsFound: "Encontradas",
  rowsOn: "En uso",
  rowsOff: "Sin usar",
  searchSkill: "Buscar una skill",
  readSkill: "Leer",
  readAgain: "Ya añadida, releer",
  acceptSkill: "Añadir",
  replaceSkill: "Sustituir la mía",
  deleteSkill: "Eliminar",
  deleteSkillConfirm: "Eliminar para siempre",
  backToList: "Atrás",
  skillFiles: (count) =>
    count === 1 ? "1 archivo más" : `${count.toLocaleString(locale)} archivos más`,
  skillAsks: "Además de su texto, esta skill establece lo siguiente. El agente puede obedecerlo sin preguntar:",
  findSkill: "Buscar una skill",
  findSkillNote: "Elige una skill en skills.sh y pega aquí su enlace. Los enlaces de GitHub también sirven. Léela antes de añadirla: allí puede publicar cualquiera.",
  openSkillSite: "Abrir skills.sh",
  skillLink: "Enlace de la skill",
  skillProblem: (reason) => {
    if (reason.startsWith("no_skill"))
      return "Aquí no hay ninguna skill. Hace falta un archivo SKILL.md que empiece por su nombre y su descripción.";
    if (reason.startsWith("skill_big"))
      return "Esta skill es demasiado grande: 2000 archivos y 100 MB como máximo.";
    if (reason.startsWith("skill_busy"))
      return "Un programa está usando esta skill. Cierra el agente que la usa y vuelve a intentarlo.";
    return reason;
  },
  inAgents: "Ya en tus agentes",
  inAgentsNote:
    "Los instalaste en un solo agente. Añádelos aquí para dárselos a todos: el agente conserva los suyos.",
  addAll: "Añadir todo",
  connectorsNote:
    "Un servidor MCP da herramientas a tus agentes: buscar en tus notas, leer una base de datos… Si lo añades aquí, sirve a todos desde su próximo inicio. Un servidor local se ejecuta con tus permisos: añade solo los que conozcas.",
  addConnector: "Añadir un servidor",
  offersTitle: "Catálogo",
  offersNote:
    "Vienen del catálogo público de GitHub, primero los que tienen más estrellas. Semper no los ha comprobado: mira quién lo hizo antes de añadirlo.",
  offersSearch: "Nombre de un servicio o una palabra en inglés: calendar, database…",
  offersNone:
    "Nada coincide. El catálogo está en inglés: prueba una palabra como «calendar» o el nombre del servicio.",
  offersPlace: "Dónde funciona",
  offersPlaces: { all: "Todos", online: "En línea", local: "En este PC" },
  offersOwn: "Del propio servicio",
  offersOwnHint: "Quien lo publica se llama igual que el servicio. Es un indicio, no una garantía.",
  offerPage: "Ver su página en GitHub",
  offerAdded: "Ya añadido",
  offersMore: "Ver más",
  stars: (count: number) => `${count.toLocaleString(locale)} ${count === 1 ? "estrella" : "estrellas"}`,
  noConnectors: "Aún no hay servidores.",
  connectorReach: "Comando o dirección",
  connectorReachExample: "npx -y nombre-del-servidor",
  connectorReachNote:
    "También puedes pegar la configuración JSON que aparece en la página del servidor: el resto se rellena solo.",
  connectorName: "Nombre",
  account: "Cuenta",
  signIn: "Iniciar sesión",
  signOut: "Cerrar sesión",
  agentLogin: {
    looking: "Comprobando la cuenta…",
    signed_in: "Sesión iniciada",
    signed_out: "Sesión no iniciada",
    not_needed: "No hace falta ninguna cuenta",
    unknown: "El agente no dice si has iniciado sesión",
  },
  signOutEverywhere: "Cerrar sesión en todas partes",
  signOutNote: "El agente olvida esta cuenta, también fuera de Semper.",
  signedIn: "sesión iniciada",
  signInNote: "Si el servicio tiene cuentas, inicia sesión en tu navegador: no hay que copiar ninguna clave.",
  stopSignIn: "Cancelar",
  signingIn: "Termina en tu navegador y vuelve aquí.",
  signedInNote:
    "Has iniciado sesión. El acceso se queda en el almacén de credenciales de Windows: los agentes pasan por Semper y nunca lo ven.",
  signInDone: "Listo. Puedes cerrar esta página y volver a Semper.",
  signInFailed: "No se pudo iniciar sesión. Vuelve a Semper para saber por qué.",
  connectorVariables: "Variables",
  connectorHeaders: "Encabezados",
  secretName: "Nombre",
  secretValue: "Valor",
  secretKept: "Guardado, sin cambios",
  addSecret: "Añadir una clave",
  secretsNote:
    "Los valores se quedan en el almacén de credenciales de Windows y solo van al servidor, a través del agente. No pongas claves en el comando.",
  tryConnector: "Probar",
  trying: "Conectando… La primera vez, puede que se descargue un programa.",
  savedOff: (problem) => `Guardado, pero desactivado, porque la prueba ha fallado. ${problem}`,
  toolsFound: (count) =>
    count === 0
      ? "El servidor responde, pero no ofrece ninguna herramienta."
      : count === 1
        ? "El servidor responde: 1 herramienta"
        : `El servidor responde: ${count} herramientas`,
  oneAtATime: (names) =>
    `Esta configuración contiene ${names.length} servidores (${names.join(", ")}). Este es el primero: añade los demás uno por uno.`,
  connectorProblem: (reason) => {
    const [code = "", ...rest] = reason.split("\n");
    const more = rest.join("\n").trim();
    const known: Record<string, string> = {
      bad_name: "Hace falta un nombre corto, con minúsculas sin acento, números y guiones.",
      name_taken: "Este nombre ya está en uso. Elige otro.",
      program_missing: "No se encuentra el programa. Indica el nombre de un programa instalado o su ruta completa.",
      bad_command: "Este comando no se puede ejecutar.",
      bad_address: "Hace falta una dirección https://, o http:// si está en este PC.",
      bad_secret: "Una clave tiene el nombre vacío, o un nombre o un valor con un carácter no permitido.",
      secret_missing: "Una clave ya no está en el almacén de credenciales de Windows. Vuelve a escribirla.",
      secret_long: "Un valor es demasiado largo para el almacén de credenciales de Windows.",
      server_ended: "El programa se ha detenido sin responder.",
      server_unreachable: "No se puede acceder a esta dirección.",
      catalog_away: "El catálogo de GitHub no responde. Aún puedes añadir un servidor a mano.",
      server_silent: "El servidor no responde como un servidor MCP.",
      server_refuses: "El servidor deniega el acceso. Inicia sesión en tu cuenta o añade una clave.",
      account_missing: "Tu sesión en este servicio ya no es válida. Vuelve a iniciarla.",
      sign_in_none: "Este servicio no permite iniciar sesión con una cuenta. Puede que necesite una clave.",
      sign_in_closed: "Este servicio solo acepta las apps que ya conoce. Crea una clave en su sitio y añádela aquí.",
      sign_in_refused: "Has denegado el acceso en el navegador.",
      sign_in_late: "El inicio de sesión ha tardado demasiado. Vuelve a intentarlo.",
      sign_in_failed: "No se pudo iniciar sesión.",
    };
    const found = Object.keys(known).find((key) => code.startsWith(key));
    const text = found ? known[found]! : code.replace(/^server_status /, "Respuesta del servidor: ");
    return more ? `${text}\n${more}` : text;
  },
  agentsNote:
    "Un agente es un programa de tu equipo, con su propia cuenta. Semper lo inicia y te muestra lo que hace. Haz clic en un agente para configurarlo.",
  commonFile: "Común a todos los agentes",
  commonFileNote:
    "Tus reglas para todos los proyectos; al principio no hay ninguna. Las de un proyecto tienen prioridad.",
  addAgent: "Añadir un agente",
  addAgentNote:
    "Elige un agente de la lista oficial. Si aún no está en este PC, Semper te ayuda a instalarlo. Después inicias sesión una vez.",
  searchAgent: "Buscar un agente",
  otherAgent: "Otro agente",
  agentFound: "Instalado",
  agentHalf: "Instalado, salvo lo que lo une a Semper",
  agentReady: "Listo",
  withVersion: (name: string, version: string) => `${name} ${version}`,
  update: "Actualizar",
  updateReady: "Nueva versión",
  updateWaits: "Espera a que el agente termine…",
  updating: "Actualizando…",
  updateSkip: "Esta versión no",
  agentOff: "Desactivado",
  agentMissing: "Programa no encontrado",
  agentToInstall: "Se instala desde su sitio. Semper lo ve en cuanto Windows conoce su comando.",
  tryAgain: "Reintentar",
  agentName: "Nombre",
  agentProgram: "Programa",
  agentProgramNote: "Vacío para el habitual. Si no, el nombre de un programa instalado o su ruta completa.",
  agentCommand: "Comando",
  agentCommandNote: "El programa y sus opciones. Debe hablar ACP, el lenguaje común de los agentes.",
  myAccount: "Mi cuenta",
  myProviders: "Mis proveedores",
  provider: "Proveedor",
  sellerOf: (name: string) => `mediante ${name}`,
  otherMakers: "Otros",
  providers: "Proveedores",
  recentModels: "Recientes",
  searchModel: "Buscar un modelo",
  noProvider: "Ninguno por ahora. Añade uno para tener modelos.",
  addProvider: "Añadir un proveedor",
  addProviderThere: (agent: string) => `${agent} lo pide en su propia ventana.`,
  searchProvider: "Buscar un proveedor",
  otherProvider: "Otro servicio",
  otherProviderNote: "Cualquier servicio que hable como OpenAI, en Internet o en este PC.",
  modelsCount: (count: number) => (count === 1 ? "1 modelo" : `${count} modelos`),
  keyInVariable: (name: string) => `clave de la variable ${name}`,
  onThisComputer: "en este PC",
  providerFields: { key: "Clave", address: "Dirección", name: "Nombre", models: "Modelos" } as Record<string, string>,
  optional: "(opcional)",
  providerModelsNote: "Separados por comas. Solo si el servicio no da la lista.",
  providerKeyNote: (agent: string) => `Semper entrega la clave a ${agent}, que la prueba y la guarda. Semper no la guarda.`,
  keyTried: "Probando…",
  keyNotChecked: (reason: string) => `La clave está guardada, pero no se ha podido probar. ${reason}`,
  providerSaid: {
    refused: "La clave ha sido rechazada.",
    needs_key: "Este servicio pide una clave.",
    no_models: "Este servicio no da la lista de sus modelos. Escribe sus nombres.",
    unprotected: "Esta dirección no está cifrada: la clave podría leerse por el camino.",
  } as Record<string, string>,
  keepAnyway: "Continuar de todos modos",
  removeProvider: "Olvidar este proveedor",
  moreSettings: "Más ajustes",
  modeNote: "Lo que el agente hace sin preguntarte",
  ownSettingsNote:
    "Lo que configuras en este agente fuera de Semper también funciona aquí, permisos incluidos, y viceversa. Se aplica a las conversaciones nuevas.",
  ownFiles: { settings: "Ajustes", rules: "Instrucciones personales" },
  notJson: (reason: string) => `Este archivo no se ha guardado: no es un JSON válido y el agente no podría leerlo. (${reason})`,
  agentStart: "Al empezar una conversación",
  agentStartUnknown: "Las opciones aparecen aquí tras una primera conversación con este agente.",
  startSame: "Como la última vez",
  startUsual: "El del agente",
  settingName: { mode: "Modo", model: "Modelo", thought_level: "Esfuerzo" },
  agentLaunch: "Inicio",
  addVariable: "Añadir una variable",
  agentVariablesNote:
    "Este agente las recibe cada vez que arranca, si su creador lo pide: una clave, otra cuenta. Windows guarda los valores.",
  otherAccount: "Añadir otra cuenta",
  otherAccountNote: "El mismo agente por segunda vez, con su propia configuración",
  agentInstall: "Este programa no está instalado en este equipo, o Semper no lo encuentra.",
  agentSite: "Abrir su sitio",
  agentProblem: (reason) => {
    const known: Record<string, string> = {
      sign_in_none: "El agente ya no ofrece esta forma de iniciar sesión.",
      sign_in_late: "El inicio de sesión ha tardado demasiado. Vuelve a intentarlo.",
      elsewhere_empty: "El agente no ha dado nada de esta conversación.",
      elsewhere_known: "Esta conversación ya está en Semper.",
      untrusted: "Aún no has indicado que confías en esta carpeta.",
      agent_off: "Este agente está desactivado. Puedes activarlo en Configuración → Agentes, o pasar la conversación a otro.",
      agent_absent: "no se encuentra el programa. En Configuración → Agentes verás cómo instalarlo.",
      update_failed: "no se pudo actualizar. Cierra las otras ventanas donde este agente esté abierto y vuelve a intentarlo.",
      link_failed: "no se pudo descargar lo que conecta Semper con este agente. Hacen falta Node.js e Internet, una sola vez. Después, inténtalo de nuevo.",
      no_agent: "Este agente ya no está. Pasa la conversación a otro, o vuelve a añadirlo en Configuración → Agentes.",
      bad_name: "Hace falta un nombre de 40 caracteres como máximo, con al menos una letra sin acento o un número.",
      program_missing: "No se encuentra el programa. Indica el nombre de un programa instalado o su ruta completa.",
      bad_command: "Este comando no se puede ejecutar.",
      bad_variable: "Una variable tiene un nombre o un valor con un carácter no permitido.",
      variable_taken: "Semper ya define esta variable.",
      secret_missing: "Un valor ya no está en el almacén de credenciales de Windows. Vuelve a escribirlo.",
      secret_long: "Un valor es demasiado largo para el almacén de credenciales de Windows.",
    };
    const code = Object.keys(known).find((key) => reason === key || reason.endsWith(`: ${key}`));
    return code ? reason.slice(0, -code.length) + known[code] : reason;
  },
  openFolder: "Abrir la carpeta",
  theme: "Tema",
  themeMode: "Claro u oscuro",
  themes: { system: "Como Windows", light: "Claro", dark: "Oscuro" },
  themeNotes: {
    system: "Semper cambia con Windows: elige un tema para cada caso.",
    light: "Siempre claro.",
    dark: "Siempre oscuro.",
  },
  whenWindows: { light: "Cuando Windows está en claro", dark: "Cuando Windows está en oscuro" },
  fonts: "Fuentes",
  font: "fuente",
  fontSize: "tamaño",
  zones: {
    interface: "Interfaz",
    mine: "Tus mensajes",
    replies: "Respuestas de los agentes",
    code: "Código",
    terminal: "Terminal",
  },
  zoneNotes: {
    interface: "Menús, listas y botones",
    mine: "Lo que escribes",
    replies: "Lo que responden los agentes",
    code: "Archivos, cambios, comandos",
    terminal: "Los terminales que abres",
  },
  usualFont: "La original",
  asZone: (zone) => `Como “${zone}”`,
  sameSize: (size) => `Igual (${size} px)`,
  monoFonts: "De ancho fijo",
  otherFonts: "Las demás",
  sample: {
    title: "Ejemplo: una conversación con estas fuentes",
    mine: "Añade el total del carrito.",
    replies: "Listo: el total se actualiza con cada cambio de cantidad.",
  },
  motion: "Movimiento",
  still: "Reducir las animaciones",
  stillNote: "Nada se desliza ni gira. Si no, Semper sigue la configuración de Windows.",
  resetLook: "Restablecer la apariencia original",
  notifications: "Notificaciones",
  notifyDone: "Avisarme cuando un agente termine",
  notifyAsking: "Avisarme cuando un agente espere mi decisión",
  notifySound: "Con un sonido",
  awake: "Evitar la suspensión durante el trabajo",
  awakeNote: "Mientras un agente trabaja, el equipo sigue encendido. La pantalla sí puede apagarse.",
  trustedFolders: "Carpetas de confianza",
  searchAllowed: "Buscar una carpeta o un sitio",
  trustedFoldersNote:
    "Si quitas una, Semper volverá a pedirte tu aprobación antes de que un agente trabaje en ella.",
  readableSites: "Sitios que el agente siempre puede leer",
  readableSitesNote: "Si quitas uno, el agente tendrá que volver a preguntarte.",
  none: "Nada por ahora.",
  remove: "Quitar",

  trustTitle: "¿Confías en esta carpeta?",
  trustText:
    "El agente leerá su contenido y aplicará la configuración que contiene, incluidos los comandos automáticos. Si no sabes de dónde viene, no continúes.",
  trust: "Confiar en esta carpeta",
  cancel: "Cancelar",

  placeholder: "Describe lo que quieres hacer",
  takeNext: "Usar esta sugerencia (→)",
  placeholderRunning: "Escribe para precisar tu petición mientras trabaja",
  send: "Enviar",
  dictate: "Dictar",
  dictateNow: "Te escucho…",
  dictateEnd: "Escribir lo que he dicho (Esc para cancelar)",
  dictateWriting: "Escribiendo lo que has dicho…",
  dictation: "Dictado",
  dictationNote: (bytes) =>
    `Lo que entiende tu voz ocupa ${Math.round(bytes / 1e6)} MB en este PC. Si lo quitas, se te volverá a ofrecer la próxima vez.`,
  dictationFirst: (bytes) =>
    `Para dictar, Semper primero debe descargar lo que entiende tu voz: ${Math.round(bytes / 1e6)} MB, una sola vez. Después todo ocurre en este PC: tu voz no se envía ni se guarda.`,
  dictationGet: "Descargar",
  dictationFailed: (why) => `No se pudo completar la descarga: ${why}`,
  nothingHeard: "No he oído nada. Comprueba que has elegido el micrófono correcto en Windows.",
  noMicrophone: "No hay ningún micrófono en este PC.",
  microphoneRefused:
    "Windows no deja que Semper escuche. En la Configuración de Windows: Privacidad y seguridad, y luego Micrófono.",
  sendLater: "Enviar cuando termine",
  later: "Mensajes para enviar más tarde",
  laterAt: (date) => `Se reanuda solo ${at(date)}`,
  laterNow: "Enviar ahora",
  laterChange: "Recuperar este mensaje para cambiarlo",
  laterRemove: "No enviarlo",
  laterFiles: "Archivos adjuntos",
  resumeOffer: (date) => `Reanudar automáticamente ${at(date)}`,
  resumeText: "El límite de mi cuenta ya se ha reiniciado. Sigue donde lo dejaste.",
  add: "Añadir",
  foldersWith: (name: string) => `Otras carpetas de “${name}”`,
  folderCount: (count) => `${count} carpetas en este proyecto`,
  addFolder: "Añadir una carpeta",
  addFolderTo: (name: string) => `Añadir una carpeta a ${name}`,
  removeFolder: (name) =>
    `Quitar “${name}” del proyecto. Sus archivos se quedan donde están.`,
  folderOverlap: "Esta carpeta ya contiene una carpeta del proyecto, o está dentro de una.",
  addImage: "Añadir un archivo",
  removeImage: "Quitar este archivo",
  badImage: "No se pudo leer este archivo.",
  pastedText: (lines) => `Texto pegado, ${lines} ${lines === 1 ? "línea" : "líneas"}`,
  removePasted: "Quitar del mensaje",
  insertPasted: "Poner en el texto",
  toEnd: "Ir al final",
  newBelow: "Hay más abajo",
  background: "En segundo plano",
  backgroundDone: "Terminado",
  backgroundMore: (count) => `y ${count} más`,
  model: "Modelo",
  usualModel: "Su modelo habitual",
  workKind: { agent: "Subagente", command: "Comando" },
  workState: { ended: "terminado", failed: "con error", stopped: "detenido" },
  look: "Ver",
  noOutput: "Nada por ahora.",
  duration: (time) => {
    const seconds = Math.max(0, Math.round(time / 1000));
    if (seconds < 60) return `${seconds} s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min ${seconds % 60} s`;
    return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  },
  agent: "Agente",
  stop: "Detener",
  stopping: "Deteniendo…",
  working: "El agente está trabajando",
  seeWork: "Ver lo que hace",
  /** Said by the agent, when it does not say it itself. */
  doing: {
    think: "Estoy pensando",
    sums: "Resumo la conversación para hacer sitio",
    answer: "Escribo mi respuesta",
    wait: "Te necesito",
    read: (file?: string) => (file ? `Leo ${file}` : "Estoy leyendo"),
    write: (file?: string) => (file ? `Escribo en ${file}` : "Estoy escribiendo"),
    remove: (file?: string) => (file ? `Elimino ${file}` : "Elimino un archivo"),
    move: (file?: string) => (file ? `Muevo ${file}` : "Muevo un archivo"),
    search: (words?: string) => (words ? `Busco «${words}»` : "Busco en los archivos"),
    fetch: (words?: string) => (words ? `Consulto ${words}` : "Consulto la web"),
    run: "Ejecuto un comando",
    use: (name: string) => `Uso ${name}`,
  },
  closeAgent: "Cerrar el agente",
  emptyConversation: "Escribe tu primer mensaje para iniciar el agente en esta carpeta.",

  thought: "Razonamiento",
  nextView: "Cambiar la vista",
  views: { normal: "Resumida", thinking: "Razonamiento", detailed: "Detallada" },
  viewNotes: {
    normal: "El trabajo del agente ocupa una línea entre dos mensajes.",
    thinking: "Como la resumida, con el razonamiento del agente.",
    detailed: "Cada acción con su resultado, y el razonamiento.",
  },
  beside: "Abrir al lado",
  besideHint: "Alt + clic en la lista, o arrástrala al lado",
  leave: "Cerrar este lado",
  duplicate: "Duplicar",
  duplicating: "Duplicando…",
  copyOf: (title) => `${title} (copia)`,
  goBack: "Volver aquí",
  goBackTitle: "¿Volver a antes de este mensaje?",
  goBackText:
    "Este mensaje y todo lo que le sigue saldrán de la conversación, y el agente los olvidará. El mensaje vuelve al campo de texto.",
  goBackNoFiles: "No se conoce el estado de los archivos en ese momento: no cambiarán.",
  goBackFiles: (count) => `Restaurar también ${files(count)}`,
  goBackFilesNote:
    "Incluye todo lo que ha cambiado en el proyecto desde este mensaje, aunque no lo haya hecho el agente.",
  goBackConfirm: "Volver",
  duplicateHere: "Conservar y duplicar",
  duplicateHereNote:
    "“Conservar y duplicar” deja esta conversación como está y abre otra que se detiene antes de este mensaje.",
  oneMoment: "Un momento…",
  branchProblem: (reason) => {
    switch (reason) {
      case "busy":
        return "Podrás hacerlo cuando el agente termine.";
      case "no_point":
        return "El agente no encuentra este mensaje con certeza en su memoria. No se ha cambiado nada. Prueba con otro mensaje.";
      case "untrusted":
        return "Ya no confías en esta carpeta. Envía un mensaje para volver a confiar en ella.";
      case "no_rewind":
        return "Este agente aún no puede volver a un mensaje concreto. Puedes duplicar toda la conversación desde su menú, en la lista.";
      case "no_branch":
        return "Este agente no puede volver atrás ni duplicar.";
      case "apart":
        return "Una conversación que trabaja en su propia copia del proyecto aún no se puede duplicar.";
      case "changed":
        return "Un archivo ha cambiado mientras tanto. No se ha modificado nada. Vuelve a intentarlo.";
      default:
        return reason;
    }
  },
  activity: ([first = "", ...rest]) =>
    rest.length === 0
      ? first
      : `${first}, y ${rest.length} ${rest.length === 1 ? "acción más" : "acciones más"}`,
  missed: (count) => `${count} sin completar`,
  toolStatus: {
    pending: "en espera",
    in_progress: "en curso",
    completed: "hecho",
    failed: "sin completar",
    interrupted: "interrumpido",
  },

  permissionFrom: (agent) => `El subagente “${agent}” espera tu decisión`,
  permissionMore: (count) =>
    count === 1 ? "Queda 1 petición más" : `Quedan ${count} peticiones más`,
  asks: {
    run: "¿Ejecutar este comando?",
    change: (file: string) => `¿Modificar ${file}?`,
    changeMany: (count: number) => `¿Modificar ${files(count)}?`,
    create: (file: string) => `¿Crear ${file}?`,
    remove: (file?: string) => (file ? `¿Eliminar ${file}?` : "¿Eliminar un archivo?"),
    move: (file?: string) => (file ? `¿Mover ${file}?` : "¿Mover un archivo?"),
    read: (file?: string) => (file ? `¿Leer ${file}?` : "¿Leer estos archivos?"),
    web: "¿Consultar la web?",
    use: (name: string) => `¿Usar ${name}?`,
    other: "¿Permitir esta acción?",
  },
  showAll: (lines: number) => `Mostrar todo (${lines} líneas)`,
  approvePlan: "¿Aprobar este plan?",
  siteTitle: (site, access) =>
    access === "read" ? `¿Permitir que el agente vea ${site}?` : `¿Permitir que el agente actúe en ${site}?`,
  siteNote: {
    read: "Verá las páginas de este sitio como tú, incluidas tus cuentas si has iniciado sesión en la vista previa.",
    act: "Podrá hacer clic y escribir por ti en este sitio. Las contraseñas y las tarjetas siguen siendo cosa tuya.",
  },
  siteOnce: "En esta conversación, 24 h",
  siteAlways: "Permitir siempre que vea este sitio",
  allow: "Permitir",
  reject: "Rechazar",

  replies: "Respuestas propuestas",
  advised: "Recomendada",
  repliesKeys: "Elegir la primera, si no hay nada escrito",
  questionStep: (step, all) => `${step} de ${all}`,
  questionNext: "Siguiente",
  questionBack: "Pregunta anterior",
  questionTitle: "El agente tiene una pregunta para ti",
  openPage: "Abrir la página",
  on: "Activado",
  off: "Desactivado",
  /** How many choices the agent wants. */
  howMany: (least: number, most: number | null) =>
    most === null ? `Al menos ${least}` : least === 0 ? `Como máximo ${most}` : `De ${least} a ${most}`,
  compacted: "La conversación se ha resumido para hacer sitio.",
  reply: "Responder",
  skip: "Omitir",

  project: "Proyecto",
  projectReading: "Leyendo el proyecto…",
  understand: "Entender este proyecto",
  understandNamed: (name) => `Entender ${name}`,
  understandAgain: "Rehacer esta página",
  projectWhy: "Aquí obtienes, en una página:",
  projectGets: [
    "para qué sirve, en unas frases",
    "un diagrama de sus partes y sus vínculos, para explorar hasta el código",
    "un ejemplo, paso a paso, de lo que ocurre cuando se usa",
    "sus comandos, para instalarlo, iniciarlo y probarlo",
  ],
  projectEmpty: "Este proyecto aún está vacío. Habrá algo que entender en cuanto tenga los primeros archivos.",
  projectExplaining: "Esta página se completará sola.",
  projectStopped: "El análisis se detuvo antes de terminar.",
  runIt: "Abrir en el terminal",
  runNote: "Escribe este comando en el terminal de Semper. Intro lo ejecuta.",
  projectOutdated: "Las carpetas del proyecto han cambiado desde este análisis.",
  projectFollow: "Ver la conversación",
  projectNoStart: "El proyecto no indica ningún comando.",
  projectExplainNote: (agent) => `Con ${agent}. Cuenta en tu uso.`,
  projectRequest:
    "Analiza este proyecto para completar su página “Entender”: para qué sirve, un diagrama de su arquitectura, un ejemplo paso a paso de lo que ocurre cuando se usa, un diagrama de sus datos si los guarda en tablas, y sus comandos. Empieza con project_parts, lee el código sin ejecutar ni cambiar nada y después usa project_explain. Si no tienes estas herramientas, dime que abra una conversación nueva.",
  enterBlock: "Entrar en este bloque",
  enterBlockNote: "O haz doble clic en él. Esc para salir.",
  explainBlock: "Mostrar lo que hay dentro",
  explainBlockAgain: "Rehacer este diagrama",
  blockExplaining: "Su diagrama aparecerá solo.",
  blockRequest: (title: string, block: string) =>
    `Muestra el interior del bloque “${title}” de la página “Entender”. Empieza con project_parts con block: "${block}", lee sus archivos sin ejecutar ni cambiar nada y después usa project_detail con el mismo block. Si no tienes estas herramientas, dime que abra una conversación nueva.`,
  projectBy: (agent, at) =>
    `Analizado por ${agent} el ${new Date(at).toLocaleDateString(locale, { day: "numeric", month: "long" })}`,
  stale: "por revisar",
  staleNote: "Estas líneas han cambiado desde la explicación",
  projectFiles: (count, more) => `${more ? "Más de " : ""}${files(count)}`,
  languagesOther: "Otros",
  pulse: (count, last) => (count === 0 ? `Último commit: ${last}` : `${commits(count)} en 30 días, último: ${last}`),
  languageShare: (name, share) => `${name} ${share < 1 ? "< 1" : Math.round(share)} %`,
  licence: "Licencia",
  licenceNone: "Sin licencia",
  licenceNoneNote: "No se ha encontrado ninguna licencia. Si este código no es tuyo, pregunta antes de reutilizarlo.",
  licenceRead: "Lee la licencia antes de reutilizar este código.",
  licenceWhat: {
    MIT: "En resumen: reutilizable, incluso modificado o vendido, si conservas el aviso original.",
    ISC: "En resumen: reutilizable, incluso modificado o vendido, si conservas el aviso original.",
    BSD: "En resumen: reutilizable, incluso modificado o vendido, si conservas el aviso original.",
    Apache:
      "En resumen: reutilizable, incluso modificado o vendido, si conservas los avisos e indicas tus cambios.",
    MPL: "En resumen: reutilizable, pero los archivos originales que modifiques siguen abiertos si distribuyes.",
    AGPL: "En resumen: si distribuyes tu versión o la ofreces en línea, su código debe ser abierto con la misma licencia.",
    LGPL: "En resumen: se puede usar como biblioteca; si la modificas y la distribuyes, tus cambios siguen abiertos.",
    GPL: "En resumen: si distribuyes tu versión, su código debe ser abierto con la misma licencia.",
    Unlicense: "En resumen: sin condiciones.",
  },
  projectMade: "Cómo está hecho",
  projectExport: "Guardar esta página en un archivo, para alguien sin Semper",
  projectWorks: "Cómo funciona",
  projectKeeps: "Lo que guarda",
  projectStart: "Comandos del proyecto",
  startIn: (folder) => `En ${folder}:`,
  widen: "Ampliar",
  narrow: "Reducir",
  filesChanged: (count) => `${files(count)} ${count === 1 ? "modificado" : "modificados"}`,
  blockUses: "Usa:",
  blockUsedBy: "Usado por:",
  blockFiles: "Archivos:",
  linkTold: "según el agente",
  artifacts: "Artifacts",
  allArtifacts: "Todos los artifacts del proyecto",
  noArtifacts: "Nada por ahora. Pide al agente una página, un documento o una imagen.",
  artifactKinds: { page: "Página", text: "Documento", image: "Imagen" },
  versions: "Versiones",
  version: (number) => `Versión ${number}`,
  backToVersion: "Volver a esta versión",
  exportAs: "Exportar",
  exportPdf: "PDF",
  exportPicture: "Imagen (PNG)",
  exportFile: (format: string) => `Archivo ${format}`,
  exporting: "Exportando…",
  exported: (name: string) => `Guardado: ${name}`,
  pointAt: "Mostrar un elemento al agente",
  pointing: "Haz clic en lo que quieres cambiar. Esc para cancelar.",
  pointedAt: (where: string) => `el elemento \`${where}\`:`,
  pageFailed: "La página tiene un error:",
  fixWithAgent: "Corregir con el agente",
  fixPage: "la página tiene un error, corrígelo.",
  draftKept: "Tienes cambios hechos a mano.",
  fullScreen: "Pantalla completa",
  openElsewhere: "Abrir fuera de Semper",
  copyContent: "Copiar el contenido",
  olderVersion: "Versión anterior",
  newerVersion: "Versión siguiente",
  whatChanged: "Qué ha cambiado",
  pageWidth: "Ancho de la página",
  pageWidths: { fit: "Ajustado", phone: "Teléfono", tablet: "Tableta", computer: "Ordenador" },
  keepVisual: "Conservar",
  keepVisualHint: "Ponerlo con los artifacts del proyecto y abrirlo al lado de la conversación",
  noVisual: "Este elemento visual no se puede mostrar.",
  artifactTalkAbout: (title, id) => `Sobre el artifact “${title}” (${id}): `,
  when: (at) =>
    new Date(at).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
  diagram: "Diagrama",
  diagramOpen: "Abrir",
  diagramLarger: "Acercar (Ctrl + rueda)",
  diagramSmaller: "Alejar (Ctrl + rueda)",
  diagramWhole: "Ver todo",
  diagramWholeNote: "Ver todo el diagrama. Arrastra para moverte.",
  diagramHint: "Haz clic en un bloque para ver qué hace y su código.",
  diagramDeepHint:
    "Haz clic en un bloque para ver qué hace y su código. Haz doble clic en un bloque apilado para entrar en él.",
  diagramLost: "Estas líneas han cambiado desde el diagrama. Abre el archivo o pide un diagrama nuevo.",
  diagramNoCode: "Este bloque está fuera del código de este proyecto.",
  diagramPlanned: "Aún sin programar",
  diagramNoneYet: "Esta parte aún no está programada, o está fuera del código de este proyecto.",
  diagramLinks: { main: "Camino principal", side: "Otros vínculos", wait: "Se espera a alguien" },
  diagramTalk: "Hablar de esto",
  diagramChanged: (count) => (count === 1 ? "1 bloque modificado" : `${count} bloques modificados`),
  diagramStale: (count, steps) =>
    count === 1
      ? `1 ${steps ? "paso" : "bloque"} por revisar: su código ha cambiado`
      : `${count} ${steps ? "pasos" : "bloques"} por revisar: su código ha cambiado`,
  tablesHint: "Haz clic en una tabla para ver para qué sirve y su código. Un vínculo va de ∞ a 1: varias filas a un lado, una sola al otro.",
  statesHint: "Haz clic en un estado para ver qué significa y su código. Punto lleno: el inicio. Punto en un círculo: el final.",
  tableMore: (count) => (count === 1 ? "1 columna más" : `${count} columnas más`),
  exchangeStep: (number, title, from, to) =>
    from === to ? `${number}. ${title}, ${from}` : `${number}. ${title}, de ${from} a ${to}`,
  exchangeHint: "Haz clic en un paso para ver qué ocurre en él y su código.",
  exchangeNoCode: "Este paso está fuera del código de este proyecto.",
  exchangeAnswer: "Respuesta",
  exchangeAlways: "En todos los casos",
  diagramTalkAbout: (block, diagram, source, steps) =>
    `Sobre el ${steps ? "paso" : "bloque"} “${block}” del diagrama “${diagram}”${source ? ` (${source.path}:${source.line})` : ""}: `,
  andMore: (count) => `y ${count} más`,

  changes: "Cambios",
  changesNote:
    "Todo lo que ha cambiado en el proyecto, por el agente, sus comandos o tú. No incluye los archivos que Git ignora ni los de más de 10 MB.",
  changedBlocks: (count) => `${count} ${count > 1 ? "bloques afectados" : "bloque afectado"} en el diagrama`,
  reviewed: "Revisado",
  reviewNote: "Marca este archivo como revisado y abre el siguiente. Si cambia, habrá que revisarlo de nuevo.",
  reviewedOf: (read, all) => `${read} de ${all} ${all === 1 ? "revisado" : "revisados"}`,
  unchanged: (count) => `${count} ${count > 1 ? "líneas sin cambios" : "línea sin cambios"}`,
  showLines: "Mostrarlas",
  undoPart: "Deshacer este fragmento",
  undoneLines: "1 fragmento restaurado.",
  folderGone: "La carpeta de esta conversación ya no existe.",
  noChanges: "No ha cambiado ningún archivo.",
  changesUnknown: "Aún no se conoce el estado de la carpeta: se registra con cada mensaje.",
  since: "Desde",
  sinceWhat: { start: "Desde el principio", message: "Último mensaje" },
  changeKind: { added: "nuevo", deleted: "eliminado" },
  undo: { added: "Eliminar este archivo", modified: "Deshacer", deleted: "Restaurar este archivo" },
  undoAll: "Deshacer todo",
  undoAllConfirm: (files) => `Deshacer ${files > 1 ? `los ${files} archivos` : "este archivo"}`,
  undoLocked: "Podrás hacerlo cuando el agente termine",
  undone: (count) => `${files(count)} ${count === 1 ? "restaurado" : "restaurados"}.`,
  redo: "Rehacer los cambios",
  restoreProblem: (reason) =>
    ({
      busy: "Hay un agente trabajando en esta carpeta. Espera a que termine.",
      changed: "Uno de estos archivos acaba de cambiar. La lista está al día: revísala y vuelve a intentarlo.",
    })[reason] ?? reason,
  binary: "Este archivo no es de texto.",
  tooLong: "Han cambiado demasiadas líneas para mostrarlas aquí.",
  onlyLineEnds: "Solo han cambiado los finales de línea.",
  otherEdits: "Otras ediciones del agente",
  otherEditsNote:
    "Fuera del proyecto o ignoradas por Git: Semper no puede deshacerlas. Aquí también aparecen las que ya han vuelto a su punto de partida.",

  terminal: "Terminal",
  newTerminal: "Nuevo terminal",
  endTerminal: "Finalizar este terminal",
  findInTerminal: "Buscar en el terminal",
  hide: "Ocultar",
  noTerminal: "No hay ningún terminal abierto en esta conversación.",
  quote: "Citar en el mensaje",

  preview: "Vista previa",
  address: "Dirección",
  back: "Página anterior",
  reload: "Recargar",
  openOutside: "Abrir en el navegador",
  startServer: "Iniciar",
  startingServer: "Iniciando…",
  stopServer: "Detener",
  serverRuns: "Servidor local en marcha",
  logs: "Registro",
  loading: "Cargando…",
  previewHint: "Inicia un servidor o escribe la dirección de un sitio.",
  previewEmpty: "Escribe la dirección de un sitio, o pide al agente que inicie el proyecto en la vista previa.",
  blockedPage: (url) => `No se ha abierto aquí: ${url}`,
  newTab: "Nueva pestaña",
  closeTab: "Cerrar la pestaña",
  agentTab: "El agente está trabajando en esta pestaña",
  siteAccess: {
    none: "El agente no ve este sitio",
    read: "El agente puede ver este sitio",
    act: "El agente puede ver este sitio y actuar en él",
  },
  takeBack: "Quitar",
  clearCookies: "Cerrar todas las sesiones",
  clearCookiesNote: "Borra las cookies y los datos de todos los sitios abiertos en la vista previa",
  previewProblem: (reason) =>
    reason === "changed"
      ? "El comando de este servidor acaba de cambiar. Vuelve a leerlo antes de iniciarlo."
      : reason.includes("only opens web pages") || reason.includes("invalid")
        ? "Esta no es la dirección de un sitio."
        : reason.includes("too many tabs")
          ? "Hay demasiadas pestañas abiertas. Cierra una."
          : reason,

  files: "Archivos",
  openFile: "Abrir",
  showTree: "Mostrar las carpetas",
  treeRight: "Carpetas a la derecha",
  showIgnored: "Archivos ignorados por Git",
  wrapLines: "Ajustar las líneas largas",
  foldAll: "Cerrar todas las carpetas",
  copyPath: "Copiar la ruta",
  seeLook: "Vista previa",
  searchFile: "Buscar un archivo",
  reveal: "Mostrar en el Explorador",
  openWith: (editor) => `Abrir en ${editor}`,
  edit: "Editar",
  save: "Guardar",
  discardEdit: "Descartar",
  discardTitle: "¿Descartar tus cambios?",
  discardText: (file) => `Se perderá lo que has escrito en ${file}.`,
  unsavedEdits: "Sin guardar",
  locked: {
    outside: "Este archivo no está en la carpeta de la conversación.",
    format: "Este archivo no está en UTF-8, o mezcla varios finales de línea. Guardarlo aquí lo dañaría.",
  },
  fileChanged:
    "Este archivo ha cambiado mientras lo editabas. Esto es lo que tu versión cambiaría en la del disco.",
  fileGone: "Este archivo ya no está en el disco. Tu versión sigue aquí.",
  keepMine: "Conservar mi versión",
  takeTheirs: "Usar la del disco",
  notSaved: (reason) => `No se ha guardado el archivo: ${reason}`,
  editorPhrases: {
    Find: "Buscar",
    Replace: "Reemplazar",
    next: "siguiente",
    previous: "anterior",
    all: "todo",
    "match case": "mayúsculas",
    regexp: "expresión",
    "by word": "palabra completa",
    replace: "reemplazar",
    "replace all": "reemplazar todo",
    close: "cerrar",
  },
  comment: "Tu comentario para el agente",
  commentLine: (line) => `Comentar la línea ${line}`,
  addComment: "Añadir al mensaje",
  commented: (path, line, removed, code, comment) =>
    `En \`${path}\`, línea ${line}${removed ? " (eliminada)" : ""}:\n${code}\n${comment}`,
  notText: "Este archivo es demasiado grande o no es de texto.",
  notPlayed: "Semper no puede reproducir este archivo, o no por completo.",
  openPlayer: "Abrir en tu reproductor",
  unreadable: (path) => `No se puede leer ${path}.`,
  newFile: "nuevo",
  close: "Cerrar",
  copy: "Copiar",
  copied: "Copiado",
  fullDate: (at) => new Date(at).toLocaleString(locale, { dateStyle: "full", timeStyle: "short" }),
  seeCode: "Ver el código",
  seeDrawing: "Ver el dibujo",
  footnotes: "Notas",
  footnoteBack: "Volver al texto",
  framed: {
    note: "Nota",
    tip: "Consejo",
    important: "Importante",
    warning: "Atención",
    caution: "Peligro",
  },

  handoverTitle: "Continuar con otro agente",
  handoverText:
    "Recibe el texto de esta conversación y la lista de las acciones realizadas, y continúa en la misma carpeta. Todo esto se envía al proveedor de su modelo. Empieza en su propio modo, que se ve bajo el campo de mensaje.",
  handoverGo: "Continuar",
  handoverOffer: "Continuar con otro agente…",
  handoverProblem: (reason) =>
    reason === "busy" ? "Un agente o un comando sigue trabajando. Espera a que termine o detenlo." : reason,
  goOn: "Sigue donde se quedó.",

  endedWhy: {
    max_tokens: "La respuesta ha alcanzado su longitud máxima. Escribe «continúa» para obtener el resto.",
    max_turn_requests: "El agente ha alcanzado su número máximo de pasos. Escribe «continúa» para que siga.",
    refusal: "El modelo se ha negado a responder a este mensaje.",
    cancelled: "El agente se ha detenido antes de terminar.",
  },
  tooManyFiles: "contiene demasiados archivos.",
  /** The same. */
  noGit: "hace falta Git, gratis en git-scm.com. Después, vuelve a abrir Semper.",
  notice: (code, text) => {
    switch (code) {
      case "stopped":
        return "Detenido. El agente y todos sus comandos están cerrados; tu próximo mensaje reanudará la conversación.";
      case "context_lost":
        return "El agente no ha encontrado su memoria de esta conversación: empieza de nuevo con el texto de los mensajes.";
      case "copy_again":
        return `La copia de esta conversación y su rama ya no existían. Semper las ha vuelto a crear a partir de ${text}. Lo que no estaba en ningún commit no se ha podido recuperar.`;
      case "one_folder":
        return "Este agente solo puede trabajar en una carpeta: no recibe las demás carpetas del proyecto.";
      case "servers_missing":
        return `Servidores no entregados al agente, porque no funcionan: ${text}. Pruébalos en Configuración, página Herramientas.`;
      case "mode":
        return `El agente ha pasado al modo “${text}”.`;
      case "work":
        return `No se pudo detener este comando: ${text}`;
      case "setting":
        return `No se ha aplicado este ajuste: ${text}`;
      case "untracked":
        return `Los cambios de esta carpeta no se pueden seguir ni deshacer: ${text}`;
      case "restored_lines":
        return `Un fragmento restaurado: ${text}.`;
      case "restored":
      case "redone": {
        const names = text.split("\n");
        const what = names.length <= 3 ? names.join(", ") : `${names.length} archivos`;
        return code === "redone" ? `Cambios rehechos: ${what}.` : `Restaurado: ${what}.`;
      }
      case "ended":
        return `El agente se ha interrumpido (${text}).`;
      case "quota":
        return `Límite de la cuenta alcanzado: ${text}`;
      case "handover":
        return `${text} toma el relevo. Recibirá el texto de la conversación con tu próximo mensaje.`;
      case "signed_out":
        return `Inicia sesión en el agente y vuelve a enviar tu mensaje.${text && `\n${text}`}`;
      case "compacted":
        return "La conversación se ha resumido para hacer sitio.";
      case "not_compacted":
        return `El agente no ha podido resumir la conversación.${text && `\n${text}`}`;
      case "failed":
        return `El agente no ha podido continuar: ${text}`;
      default:
        return text;
    }
  },
};
