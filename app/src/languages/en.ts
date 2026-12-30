import type { Texts } from "../strings";
import { ago, region } from "./region";

const locale = region("en");
const commits = (count: number) =>
  count === 1 ? "1 commit" : `${count.toLocaleString(locale)} commits`;
/** The day only when it is not today or tonight. */
const at = (date: Date) => {
  const near = date.getTime() - Date.now() < 20 * 60 * 60 * 1000;
  const time = date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const day = date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  return `${near ? "" : `on ${day} `}at ${time}`;
};
const files = (count: number) => `${count.toLocaleString(locale)} ${count === 1 ? "file" : "files"}`;

export const en: Texts = {
  newConversation: "New conversation",
  newInFolder: (folder) => `New conversation in ${folder}`,
  newLoose: "New conversation without a project",
  noProject: "No project",
  noProjectNote: "To talk. You can turn it into a project later.",
  makeProject: "Turn into a project",
  makeProjectNote: "Its folder and the conversation stay as they are.",
  projects: "Projects",
  showMore: (count) => `Show ${count} more`,
  showLess: "Show less",
  asksQuestion: "It asks you a question",
  seeChanges: "See the changes",
  withValue: (name, value) => `${name}: ${value}`,
  archives: "Archives",
  archivesNote: "The conversations you put away. Open them, put them back in the list, or delete them.",
  archivesEmpty: "Nothing here. To put a conversation away, choose “Archive” in its menu.",
  usage: "Usage",
  usageTitle: "Usage of the agents",
  spentToday: "Today",
  usageNone: "No figure yet. It comes when the agent works, if it tells one.",
  usageAgain: "A new period has begun. Its figure will come when the agent works.",
  usageTold: (name, ago) => `According to ${name}, ${ago}`,
  usageCost: (name) => `According to the agent ${name}, for what you do here. The bill of your account is the reference.`,
  usageCosts: "According to your agents, for what you do here. The bill of your account is the reference.",
  usageOthers: (count) => (count === 1 ? "+ 1 other" : `+ ${count} others`),
  usageAccount: "See my account",
  usageShow: "Show",
  usageShown: { today: "If it served today", always: "Always", never: "Never" },
  library: "Library",
  libraryNote: "The pages, documents and images that your agents made, in all your projects.",
  libraryEmpty: "Nothing for now. Ask an agent for a page, a document or an image: you will find them here.",
  everyKind: "All",
  panelButtons: "Panels",
  /** In a narrow list: the unit is enough. */
  short: (time) => {
    const minutes = Math.floor(time / 60_000);
    if (minutes < 1) return "now";
    if (minutes < 60) return `${minutes} min`;
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h`;
    return `${Math.floor(minutes / 60 / 24)} d`;
  },
  conversations: "Conversations",
  chooseFolder: "Choose a folder",
  home: "Home",
  homeTitle: "What do you want to do?",
  welcomeTitle: "Welcome to Semper",
  welcomeNote: "Your coding agents, in one place. Each is a program of its own maker, with its own account.",
  welcomeStart: "Where do we begin?",
  welcomeAgent: "Which agent do you want to connect?",
  welcomeInstall: "Now, install it.",
  connectAgent: "Connect",
  everyAgent: "See all agents",
  welcomeNode: "First, Node.js. The agents need it.",
  install: "Install",
  installNote: "“Install” runs this command here, in a terminal. If it asks something, answer there. Semper sees by itself when it is done.",
  signInOnce: "Installed. Sign in once, in the terminal.",
  installedElsewhere: "Already installed elsewhere?",
  homeAsking: "Waiting for you",
  homeNow: "Right now",
  homeCalm: "All read. Nothing is waiting for you.",
  homeWaits: (n) => (n === 1 ? "1 agent is waiting for you" : `${n} agents are waiting for you`),
  homeWorks: (n) => (n === 1 ? "1 agent is working" : `${n} agents are working`),
  homeToRead: (n) => (n === 1 ? "1 answer to read" : `${n} answers to read`),
  markAllRead: "Mark all as read",
  draftOf: (words) => `Draft: ${words}`,
  homeProjects: "Pick up again",
  compareWith: (name) => `Compare with ${name}`,
  compareSee: "See the comparison",
  compareNote: "An agent reads both projects, without changing anything. Counts toward your usage.",
  compareNamed: (mine, theirs) => `${mine} and ${theirs}`,
  compareRequest: (mine, theirs) =>
    `Compare “${mine}”, the project of this conversation, with “${theirs}”. Read both without running or changing anything. Tell me what they have in common, what really sets them apart, and above all what is worth taking from “${theirs}” into “${mine}”, and where. Quote the files and the lines, each path beginning with the name of the project. If nothing is worth it, say so.`,
  projectHere: "The project of this conversation",
  filesOfOther: (name) => `Files of ${name}, not of this conversation.`,
  filesBack: (name) => `Back to ${name}`,
  projectChoice: "Project",
  starting: "Getting ready…",
  ago: (at) => (Date.now() - at < 60_000 ? "just now" : ago(locale, at)),
  lasting: (minutes) =>
    minutes < 1 ? "just now" : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`,
  stepsDone: (done, all) => `${done} of ${all}`,
  fileCount: files,
  addProject: "Add a project",
  fromFolder: "Open a project",
  fromFolderNote: "A folder that you already have on your PC.",
  fromAddress: "Download a project",
  fromAddressNote: "From GitHub or another address.",
  newProject: "Create a project",
  newProjectNote: "A new folder, that the agent fills with you.",
  justTalk: "Just talk",
  justTalkNote: "Without a project. You can make one later.",
  projectAddress: "Address of the project",
  projectName: "Name of the project",
  createProject: "Create the project",
  putIn: "Put it in",
  change: "Change",
  stepBack: "Back",
  download: "Download",
  downloading: "Downloading…",
  stopDownload: "Stop",
  whereToWork: "Where to work",
  inFolder: "In the folder",
  inFolderNote: "Changes go straight into your project.",
  inCopy: "In a separate copy",
  noGitNote: "This folder has no Git history yet: no branch, and no separate copy.",
  branch: "Branch of the project",
  findBranch: "Search for a branch, or create one",
  copyBranch: "Copy the name of the branch",
  newBranch: (name) => `Create the branch ${name}`,
  branchElsewhere: "This branch is already open in another folder, such as a separate copy.",
  newBranchFrom: (from) => `From ${from}, with your changes in progress`,
  copyFrom: "The copy starts from",
  folderWhere: (branch, folder) => `Project folder, on the branch ${branch}\n${folder}`,
  branchMoved: (was, now) => `This conversation worked on the branch ${was}. The project is now on ${now}.`,
  backToBranch: (was) => `Go back to ${was}`,
  switchProblem: (name, reason) => {
    if (reason === "busy") return "An agent is working in this project. You can change branch once it has finished.";
    if (reason === "changes")
      return `Changes in progress prevent going to ${name}. Nothing has changed. Commit them, then try again.`;
    if (reason === "exists") return `There is already a branch ${name}, here or online.`;
    if (reason === "bad_name")
      return `Git does not accept ${name} as the name of a branch. Try letters, digits and hyphens.`;
    if (reason === "untrusted") return "You do not trust this folder yet.";
    return `Could not go to ${name}: ${reason}`;
  },
  projectProblem: (reason) => {
    if (reason === "bad_address")
      return "This is not the address of a repository. Example: https://github.com/author/project";
    if (reason === "in_use") return "A program is still using this repository. Close it, then try again.";
    if (reason === "exists") return "There is already a folder with this name there.";
    if (reason === "bad_name") return "Windows does not accept this folder name.";
    if (reason === "too_long") return "The download took too long, so it was stopped.";
    if (/not found|could not read Username|terminal prompts disabled|Authentication|Could not read from remote/i.test(reason))
      return "This repository does not exist, or you do not have access to it.";
    if (/Could not resolve host|Failed to connect|timed out/i.test(reason))
      return "The site does not answer. Check your connection.";
    return `The project could not be added: ${reason}`;
  },
  noAgent: "Connect an agent first.",

  search: "Search",
  find: "Search",
  findHint: "Conversation, file, command…",
  findGroups: {
    conversations: "Conversations",
    files: "Files",
    commands: "Commands",
    projects: "New conversation in",
    said: "In the messages",
  },
  showPanel: (panel: string) => `Show: ${panel}`,
  hidePanel: (panel: string) => `Hide: ${panel}`,
  settingsPage: (page: string) => `Settings: ${page}`,
  shrinkWindow: "Minimize",
  enlargeWindow: "Maximize",
  restoreWindow: "Restore",
  closeWindow: "Close the window",
  nothingFound: "Nothing matches.",
  actions: "Actions",
  rename: "Rename",
  pin: "Pin",
  unpin: "Unpin",
  pinned: "Pinned",
  dropToPin: "Drop here to pin",
  arrangeList: "Arrange the list",
  listBy: "Group",
  listGroupings: { project: "By project", date: "By date", none: "No groups" },
  listSort: "Sort",
  projectOptions: "Project options",
  elsewhere: "Resume a conversation from an agent…",
  elsewhereIn: (project: string) => `Conversations outside Semper, ${project}`,
  elsewhereNote: "Those you had in this project with your agents, outside Semper. Click one to go on here.",
  elsewhereTaking: "Bringing the conversation…",
  elsewhereLooking: "Your agents are looking…",
  /** Agents that do not tell. */
  elsewhereSilent: (names: string[]) =>
    names.length === 1 ? `${new Intl.ListFormat(locale).format(names)} does not list its conversations.` : `${new Intl.ListFormat(locale).format(names)} do not list their conversations.`,
  projectColour: "Colour of the project",
  projectColours: ["Blue", "Orange", "Green", "Pink", "Yellow", "Teal", "Red", "Lime", "Indigo", "Sky"],
  listSorts: { recent: "Most recent first", name: "By name" },
  ages: {
    today: "Today",
    yesterday: "Yesterday",
    week: "Last 7 days",
    month: "Last 30 days",
    older: "Older",
  },
  group: "Group…",
  groupTitle: "Put in a group",
  newGroup: "Name of the new group",
  createGroup: "Create the group",
  ungroup: "Remove from the group",
  archive: "Archive",
  unarchive: "Unarchive",
  archiveChildren: "Archive the conversations opened from here…",
  archiveTitle: "Archive these conversations?",
  archiveText: "You will find them in the Archives.",
  archiveWorking: "Still working: archiving stops it.",
  archiveFate: {
    none: "No separate copy: the files do not change.",
    over: "Everything is already in the project: the separate copy is removed.",
    branch: "Some commits are not in the project: its copy is removed, its branch stays.",
    kept: "Some work is not saved in Git: its copy stays on the disk.",
    unknown: "The state of its copy could not be checked: it stays if some work is not saved in Git.",
  },
  delete: "Delete",
  apartMaking: "Copying…",
  apartNote: (starts) => {
    const copied = starts.filter(({ branch }) => branch);
    const real = starts.filter(({ branch }) => !branch).map(({ name }) => name);
    const from =
      starts.length === 1
        ? `It starts from the last commit of ${copied[0]?.branch}:`
        : `Each folder starts from its last commit, ${copied.map(({ name, branch }) => `${name} (${branch})`).join(", ")}:`;
    return [
      `Work in a copy of the project, on its own Git branch, without touching the ${starts.length === 1 ? "folder" : "folders"}.`,
      from,
      "changes that are not committed are not in it.",
      real.length > 0 && `Without a Git commit there is no copy: the agent works directly in ${real.join(", ")}.`,
    ]
      .filter(Boolean)
      .join(" ");
  },
  notCopied: (folder) => `Not a copy: the agent works directly in this folder\n${folder}`,
  apartWhere: (branch, folder) => `Separate copy, branch ${branch}\n${folder}`,
  unsavedWork: ({ files, commits }) =>
    [
      files === 1 && "1 changed file is not committed in Git.",
      files > 1 && `${files} changed files are not committed in Git.`,
      commits && "Some commits may not be on any branch.",
    ]
      .filter(Boolean)
      .join(" ") + " This work will be lost with the separate copy.",
  copyUnknown: "The state of the separate copy could not be checked. Its work may be lost.",
  merge: "Bring back into the project",
  merging: "In progress…",
  mergeReading: "Comparing with the project…",
  mergeText: (commits, count, into) =>
    `${commits} ${commits === 1 ? "commit" : "commits"} to add to the branch ${into} of the project. ${
      count === 0 ? "No file" : files(count)
    } will change.`,
  mergeStarted: (from, into) =>
    `The copy started from ${from}, and the project is on ${into}: the commits of ${from} will come too.`,
  mergeNothing: (into) => `No new commit to add to the branch ${into} of the project.`,
  mergeNothingAnywhere: "No new commit to add to the project.",
  mergeTogether: "Everything is brought back together: if one folder fails, the others go back as they were.",
  mergeStuck: "Everything is brought back together: first solve what is in the way.",
  mergeUncommitted: (files) =>
    files > 1
      ? `${files} changed files are not in a commit: they will not be brought back.`
      : "1 changed file is not in a commit: it will not be brought back.",
  mergeConflicts: (into) =>
    `These files changed on both sides, in the copy and in ${into}. Nothing was modified. The agent can solve this conflict in its copy.`,
  mergeBlocked:
    "In your project, these files have changes that are not in a commit. Commit or undo them first, so that you do not lose them.",
  mergeMoved: "The project or the copy has just changed. Here is the new comparison.",
  merged: (into) => `Done: the work is in the branch ${into} of the project.`,
  mergeOver: "Everything is in the project. Archiving puts this conversation away and removes its copy. You will find it in the Archives.",
  askAgent: "Prepare the request to the agent",
  askCommit: "Save your work in a commit.",
  askCommits: "Save your work in a commit, in each folder that you changed.",
  askConflicts: (into, folder) =>
    `${folder ? `In ${folder}, merge` : "Merge"} the branch ${into} into yours, here in your copy, and solve the conflicts while keeping the work of both sides. Then make the commit.`,
  deleteAll: "Delete with this work",
  deleteTitle: "Delete this conversation?",
  deleteText: (title, both) =>
    both
      ? `“${title}” will be erased forever, from Semper and from the agent. Your files do not change.`
      : `“${title}” will be erased from Semper forever. Your files do not change. This agent cannot erase: it keeps its copy of the exchange.`,
  deleteLoose: (folder) => `If the agent made files, they stay in ${folder}.`,
  deleteAsides: (count) =>
    count > 1 ? `Its ${count} side questions will be erased too.` : "Its side question will be erased too.",
  askApart: "Side question",
  quoteWords: "Quote",
  newAside: "New question",
  asideNote:
    "Ask a question without disturbing the conversation. The agent knows what was said there.",
  asideHint: "Ask your question",
  takeAside: "Add to the conversation",
  fromAside: (question, answer) =>
    `Here is what I learned in a side question.\n\nQuestion: ${question}\n\nAnswer: ${answer}`,
  family: (asides, copies) =>
    [
      asides > 0 && (asides > 1 ? `${asides} questions` : "1 question"),
      copies > 0 && (copies > 1 ? `${copies} copies` : "1 copy"),
    ]
      .filter(Boolean)
      .join(", "),
  signal: {
    asking: "The agent is waiting for your decision",
    running: "The agent is working",
    unread: "Finished, not read yet",
  },
  news: {
    asking: "The agent is waiting for your decision.",
    finished: "The agent has finished.",
    failed: "The agent stopped.",
  },

  panels: {
    conversations: "Conversations",
    project: "Understand",
    files: "Files",
    changes: "Changes",
    preview: "Preview",
    artifacts: "Artifacts",
    diagram: "Diagram",
    aside: "Side question",
    terminal: "Terminal",
    beside: "Conversation beside",
  },
  conversation: "Conversation",
  moveTo: {
    left: "On the left",
    right: "On the right",
    bottom: "Under the conversation",
    float: "On top",
    window: "In a separate window",
  },
  panelHint: "right-click to choose its place",
  /** Read aloud by screen readers. */
  said: {
    open: (panel: string) => `${panel}: opened`,
    close: (panel: string) => `${panel}: closed`,
    maximize: (panel: string) => `${panel}: enlarged`,
    restore: (panel: string) => `${panel}: back to its size`,
    float: (panel: string) => `${panel}: on top`,
    dock: (panel: string) => `${panel}: back in place`,
    popout: (panel: string) => `${panel}: in a separate window`,
  },
  nothingHere: "Nothing to show for now.",
  zoom: "Display size",
  zoomLabel: "The whole display",
  zoomNote: "Makes all of Semper larger or smaller, not only the texts. Also with Ctrl and the mouse wheel.",
  widthLabel: "Width of the conversation",
  widthNote: "The widest that its text can be. In a small window, all three are the same.",
  widths: { narrow: "Narrow", medium: "Medium", wide: "Wide" },
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  zoomUsual: "Usual display size",
  zoomReset: "Reset",
  panelPlaces: "Panels",
  panelPlacesLabel: "Their place",
  panelPlacesNote: "Drag a panel by its name to put it where you want. It stays there.",
  resetLayout: "Put back as it was at first",
  waiting: (count) => (count > 1 ? `${count} agents wait for you` : "An agent waits for you"),
  shortcuts: "Keyboard shortcuts",
  escape: "Esc",
  backquote: "`",
  control: "Ctrl",
  shift: "Shift",
  keyGroups: { talks: "Conversations", agent: "Agent", panels: "Panels", display: "Display and settings" },
  keysNote: "Click a shortcut, then press the keys you want. Backspace removes it, Esc cancels.",
  keysPress: "Press the keys…",
  keysNone: "None",
  keysUsual: "Put back the original one",
  keysReset: "Put back all the original ones",
  keysTaken: (label) => `“${label}” had these keys: it has no shortcut any more.`,
  keysKept: (keys) => `${keys} already serves Windows, or to write. Choose other keys.`,
  findHere: "Find in the conversation",
  foundAt: (at, all) => (all === 0 ? "No result" : `${at} of ${all}`),
  foundBefore: "Previous result",
  foundAfter: "Next result",
  nextWaiting: "Next conversation that waits for you",
  nextConversation: "Next conversation",
  previousConversation: "Previous conversation",
  chooseMode: "Choose the mode",
  chooseModel: "Choose the model",
  chooseEffort: "Choose the effort",

  plan: "Plan",
  planDone: "Done",
  context: (used, size) => `${used.toLocaleString(locale)} of ${size.toLocaleString(locale)} tokens`,
  contextTitle: "Room in the conversation, and limits",
  memory: "Room in the conversation",
  cost: "Cost of the conversation",
  price: ({ amount, currency }) =>
    amount < 0.01
      ? `< ${(0.01).toLocaleString(locale, { style: "currency", currency })}`
      : amount.toLocaleString(locale, { style: "currency", currency }),
  limits: "Subscription limits",
  tight: (percent) =>
    percent === null || percent >= 100 ? "Limit reached" : `${Math.round(percent)}% of the limit`,
  period: { PT5H: "Over 5 hours", P7D: "Over 7 days" },
  resets: (date) => `Starts again ${at(date)}`,

  settings: "Settings",
  settingsPages: {
    general: "General",
    appearance: "Appearance",
    keys: "Shortcuts",
    memory: "Memory",
    skills: "Skills",
    tools: "Tools",
    agents: "Agents",
    security: "Permissions",
  },
  forAgents: "Your agents",
  interfaceLanguage: "Interface language",
  interfaceLanguageNote: "For Semper only. Agents keep their own.",
  talks: "Conversations",
  viewShown: "View of the agent’s work",
  sendWith: "Send a message with",
  sendKeys: { enter: "Enter", ctrl: "Ctrl+Enter" },
  sendNotes: { enter: "Shift+Enter starts a new line.", ctrl: "Enter starts a new line." },
  computer: "Computer",
  shell: "Program of the terminals",
  shellNote: "For the terminals that you open. Agents have their own.",
  shellAuto: (name) => (name ? `Automatic (${name})` : "Automatic"),
  commandPrompt: "Command Prompt",
  systemLanguage: "Same as Windows",
  memoryNote:
    "What your agents remember from one conversation to the next: they suggest, you decide. Useful notes go to the provider of the model: do not write passwords or keys in them.",
  searchNotes: "Search the memory",
  newNote: "New note",
  noNotes: "Nothing yet. Write a note, or say “remember that…” to an agent.",
  noNoteFound: "No note contains these words.",
  noteTitle: "The main point in one line",
  noteText: "The details, and why",
  noteScope: "For",
  everyProject: "All projects",
  deleteNote: "Delete",
  deleteNoteConfirm: "Delete for good",
  whoRemembers: "Agents that use the memory",
  childTitle: "The agent wants to open another conversation",
  childName: "Title",
  childBrief: "Its brief",
  childNote: (apart) =>
    `It goes on by itself, and its result comes back here. ${apart ? "The copy starts from the last commit: what is not in it yet will be missing." : "Both agents will work in the same files."}`,
  byAgent: "Written by the agent of another conversation",
  byAgentOf: (title) => `Written by the agent of “${title}”`,
  childOpen: "Open",
  childHere: "Do it here",
  childOpened: "Conversation opened from here",
  childReport: "Its answer",
  childCut: "Interrupted before the end",
  childSilent: "The agent said nothing.",
  childGone: "Conversation deleted",
  childFrom: (title) => `Opened from “${title}”`,
  childrenOf: (title) => `Opened from “${title}”`,
  letterTitle: "The agent wants to write to another conversation",
  letterTo: "To",
  letterChoose: "Choose a conversation",
  letterText: "Message",
  letterNamed: (name) => `The agent asked for “${name}”.`,
  letterNote: (agent) =>
    `${agent} will get this message, and its answer will come back here. They can then write to each other without asking you again, 3 messages at most before you speak here.`,
  letterSent: "Message sent",
  keepTitle: "The agent wants to remember this",
  keepNote: "You can correct it before you keep it. All your agents will then be able to use it.",
  keep: "Keep",
  replaces: "Replaces:",
  noteProblem: (reason) => {
    switch (reason) {
      case "note_exists":
        return "Another note already has this title. Change the title, or edit the other note.";
      case "note_empty":
        return "A title and a text are needed.";
      case "note_long":
        return "This is too long for a note. Keep a single fact, or make several notes.";
      default:
        return reason;
    }
  },
  skillsNote:
    "A skill is a set of instructions for a kind of task. Added here, it serves all your agents from their next start.",
  addSkill: "Add from a folder",
  noSkills:
    "Nothing yet. Find a skill on the Internet, or choose a folder that contains a SKILL.md file.",
  skillsFound: "Found",
  rowsOn: "Active",
  rowsOff: "Not active",
  searchSkill: "Search your skills",
  readSkill: "Read",
  readAgain: "Already added, read again",
  acceptSkill: "Add",
  replaceSkill: "Replace mine",
  deleteSkill: "Delete",
  deleteSkillConfirm: "Delete for good",
  backToList: "Back",
  skillFiles: (count) =>
    count === 1 ? "1 other file" : `${count.toLocaleString(locale)} other files`,
  skillAsks: "Besides its text, this skill sets the following. The agent may obey it without asking:",
  findSkill: "Find a skill",
  findSkillNote: "Choose a skill on skills.sh, then paste its link here. Links to GitHub work too. Read it before you add it: anyone can publish there.",
  openSkillSite: "Open skills.sh",
  skillLink: "Link of the skill",
  skillProblem: (reason) => {
    if (reason.startsWith("no_skill"))
      return "No skill here. A SKILL.md file that begins with its name and description is needed.";
    if (reason.startsWith("skill_big"))
      return "This skill is too big: 2,000 files and 100 MB at most.";
    if (reason.startsWith("skill_busy"))
      return "A program is using this skill. Close the agent that uses it, then try again.";
    return reason;
  },
  inAgents: "Already in your agents",
  inAgentsNote:
    "You installed these in one agent only. Add them here to give them to all: the agent keeps its own.",
  addAll: "Add all",
  connectorsNote:
    "An MCP server gives tools to your agents: search your notes, read a database… Added here, it serves them all from their next start. A local server runs with your rights: only add those you know.",
  addConnector: "Add a server",
  offersTitle: "Catalogue",
  offersNote:
    "They come from the public catalogue of GitHub, the most starred first. Semper has not checked them: see who made it before you add it.",
  offersSearch: "Name of a service, or a word: calendar, database…",
  offersNone:
    "Nothing matches. Try a single word, or the name of the service.",
  offersPlace: "Where it runs",
  offersPlaces: { all: "All", online: "Online", local: "On this PC" },
  offersOwn: "By the service itself",
  offersOwnHint: "Whoever publishes it has the same name as the service. It is a hint, not a guarantee.",
  offerPage: "See its page on GitHub",
  offerAdded: "Already added",
  offersMore: "Show more",
  stars: (count: number) => `${count.toLocaleString(locale)} ${count === 1 ? "star" : "stars"}`,
  noConnectors: "No server yet.",
  connectorReach: "Command or address",
  connectorReachExample: "npx -y name-of-the-server",
  connectorReachNote:
    "You can also paste the JSON configuration given on the page of the server: the rest fills itself in.",
  connectorName: "Name",
  account: "Account",
  signIn: "Sign in",
  signOut: "Sign out",
  agentLogin: {
    looking: "Checking the account…",
    signed_in: "Signed in",
    signed_out: "Not signed in",
    not_needed: "No account needed",
    unknown: "The agent does not say whether you are signed in",
  },
  signOutEverywhere: "Sign out everywhere",
  signOutNote: "The agent forgets this account, outside Semper too.",
  signedIn: "signed in",
  signInNote: "If the service has accounts, sign in with your browser: no key to copy.",
  stopSignIn: "Give up",
  signingIn: "Finish in your browser, then come back here.",
  signedInNote: "You are signed in. The access stays in the vault of Windows: agents go through Semper and never see it.",
  signInDone: "Done. You can close this page and go back to Semper.",
  signInFailed: "Signing in did not work. Go back to Semper to know why.",
  connectorVariables: "Variables",
  connectorHeaders: "Headers",
  secretName: "Name",
  secretValue: "Value",
  secretKept: "Kept, unchanged",
  addSecret: "Add a key",
  secretsNote:
    "The values stay in the Windows vault and only go to the server, through the agent. Do not put a key in the command.",
  tryConnector: "Try",
  trying: "Connecting… The first time, a program may be downloaded.",
  savedOff: (problem) => `Kept, but turned off, because the try failed. ${problem}`,
  toolsFound: (count) =>
    count === 0
      ? "The server answers, but offers no tool."
      : count === 1
        ? "The server answers: 1 tool"
        : `The server answers: ${count} tools`,
  oneAtATime: (names) =>
    `This configuration contains ${names.length} servers (${names.join(", ")}). Here is the first one: add the others one by one.`,
  connectorProblem: (reason) => {
    const [code = "", ...rest] = reason.split("\n");
    const more = rest.join("\n").trim();
    const known: Record<string, string> = {
      bad_name: "A short name is needed, in lowercase letters, digits and hyphens.",
      name_taken: "This name is already taken. Choose another one.",
      program_missing: "Program not found. Give the name of an installed program, or its full path.",
      bad_command: "This command cannot be run.",
      bad_address: "An address in https:// is needed, or in http:// if it is on this PC.",
      bad_secret: "A key has an empty name, or a name or a value with a forbidden character.",
      secret_missing: "A key is no longer in the Windows vault. Type it again.",
      secret_long: "A value is too long for the Windows vault.",
      server_ended: "The program stopped without answering.",
      server_unreachable: "This address cannot be reached.",
      catalog_away: "The catalogue of GitHub does not answer. You can still add a server by hand.",
      server_silent: "The server does not answer like an MCP server.",
      server_refuses: "The server refuses access. Sign in to your account, or give a key.",
      account_missing: "You are no longer signed in to this service. Sign in again.",
      sign_in_none: "This service has no accounts to sign in to. It may need a key.",
      sign_in_closed: "This service only takes the apps it already knows. Make a key on its site, and add it here.",
      sign_in_refused: "You refused the access in the browser.",
      sign_in_late: "Signing in took too long. Try again.",
      sign_in_failed: "Signing in did not work.",
    };
    const found = Object.keys(known).find((key) => code.startsWith(key));
    const text = found ? known[found]! : code.replace(/^server_status /, "Answer of the server: ");
    return more ? `${text}\n${more}` : text;
  },
  agentsNote:
    "An agent is a program on your computer, with its own account. Semper starts it and shows you what it does. Click an agent to set it up.",
  commonFile: "Common to all agents",
  commonFileNote:
    "Your rules for every project, empty at first. Those of a project win.",
  addAgent: "Add an agent",
  addAgentNote:
    "Choose an agent of the official list. If it is not on this computer yet, Semper helps you install it. You then sign in once.",
  searchAgent: "Search for an agent",
  otherAgent: "Other agent",
  agentFound: "Installed",
  agentHalf: "Installed, except what links it to Semper",
  agentReady: "Ready",
  withVersion: (name: string, version: string) => `${name} ${version}`,
  update: "Update",
  updateReady: "New version",
  updateWaits: "Waits for the agent to finish…",
  updating: "Updating…",
  updateSkip: "Not this version",
  agentOff: "Off",
  agentMissing: "Program not found",
  agentToInstall: "To install from its site. Semper sees it once Windows knows its command.",
  tryAgain: "Try again",
  agentName: "Name",
  agentProgram: "Program",
  agentProgramNote: "Empty for the usual one. Otherwise the name of an installed program, or its full path.",
  agentCommand: "Command",
  agentCommandNote: "The program and its options. It must speak ACP, the common language of agents.",
  myAccount: "My account",
  myProviders: "My providers",
  provider: "Provider",
  sellerOf: (name: string) => `via ${name}`,
  otherMakers: "Others",
  providers: "Providers",
  recentModels: "Recent",
  searchModel: "Search for a model",
  noProvider: "None yet. Add one to have models.",
  addProvider: "Add a provider",
  addProviderThere: (agent: string) => `${agent} asks for it in its own window.`,
  searchProvider: "Search for a provider",
  otherProvider: "Another service",
  otherProviderNote: "Any service that speaks as OpenAI does, on the Internet or on this computer.",
  modelsCount: (count: number) => (count === 1 ? "1 model" : `${count} models`),
  keyInVariable: (name: string) => `key of the variable ${name}`,
  onThisComputer: "on this computer",
  providerFields: { key: "Key", address: "Address", name: "Name", models: "Models" } as Record<string, string>,
  optional: "(optional)",
  providerModelsNote: "Separated by commas. Only if the service does not list them.",
  providerKeyNote: (agent: string) => `Semper hands the key to ${agent}, which tries it and keeps it. Semper does not keep it.`,
  keyTried: "Trying…",
  keyNotChecked: (reason: string) => `The key is kept, but it could not be tried. ${reason}`,
  providerSaid: {
    refused: "The key is refused.",
    needs_key: "This service wants a key.",
    no_models: "This service does not list its models. Write their names.",
    unprotected: "This address is not encrypted: the key could be read on its way.",
  } as Record<string, string>,
  keepAnyway: "Continue anyway",
  removeProvider: "Forget this provider",
  moreSettings: "More settings",
  modeNote: "What the agent does without asking you",
  ownSettingsNote:
    "What you set up in this agent outside Semper works here too, permissions included, and the other way round. New conversations take it into account.",
  ownFiles: { settings: "Settings", rules: "Personal instructions" },
  notJson: (reason: string) => `This file is not saved: it is not valid JSON, and the agent could not read it. (${reason})`,
  agentStart: "When a conversation begins",
  agentStartUnknown: "The choices show here after a first conversation with this agent.",
  startSame: "As the last time",
  startUsual: "The one of the agent",
  settingName: { mode: "Mode", model: "Model", thought_level: "Effort" },
  agentLaunch: "Launch",
  addVariable: "Add a variable",
  agentVariablesNote:
    "Given to this agent each time it starts, if its maker asks for it: a key, another account. Windows keeps the values.",
  otherAccount: "Add another account",
  otherAccountNote: "The same agent a second time, with its own settings",
  agentInstall: "This program is not installed on this computer, or Semper cannot find it.",
  agentSite: "Open its site",
  agentProblem: (reason) => {
    const known: Record<string, string> = {
      sign_in_none: "The agent no longer offers this way to sign in.",
      sign_in_late: "Signing in took too long. Try again.",
      elsewhere_empty: "The agent gave nothing of this conversation.",
      elsewhere_known: "This conversation is already in Semper.",
      untrusted: "You do not trust this folder yet.",
      agent_off: "This agent is off. You can turn it on in Settings → Agents, or give the conversation to another one.",
      agent_absent: "program not found. Settings → Agents shows how to install it.",
      update_failed: "the update did not succeed. Close the other windows where this agent is open, then try again.",
      link_failed: "what links Semper to this agent could not be downloaded. It takes Node.js and the Internet, only once. Then try again.",
      no_agent: "This agent is gone. Give the conversation to another one, or add it again in Settings → Agents.",
      bad_name: "It needs a name of 40 characters at most, with at least one plain letter or digit.",
      program_missing: "Program not found. Give the name of an installed program, or its full path.",
      bad_command: "This command cannot be started.",
      bad_variable: "A variable has a name or a value with a forbidden character.",
      variable_taken: "Semper already sets this variable.",
      secret_missing: "A value is no longer in the vault of Windows. Write it again.",
      secret_long: "A value is too long for the vault of Windows.",
    };
    const code = Object.keys(known).find((key) => reason === key || reason.endsWith(`: ${key}`));
    return code ? reason.slice(0, -code.length) + known[code] : reason;
  },
  openFolder: "Open the folder",
  theme: "Theme",
  themeMode: "Light or dark",
  themes: { system: "As Windows", light: "Light", dark: "Dark" },
  themeNotes: {
    system: "Semper changes with Windows: choose a theme for each case.",
    light: "Always light.",
    dark: "Always dark.",
  },
  whenWindows: { light: "When Windows is light", dark: "When Windows is dark" },
  fonts: "Fonts",
  font: "font",
  fontSize: "size",
  zones: {
    interface: "Interface",
    mine: "Your messages",
    replies: "Replies of agents",
    code: "Code",
    terminal: "Terminal",
  },
  zoneNotes: {
    interface: "Menus, lists and buttons",
    mine: "What you write",
    replies: "What agents answer",
    code: "Files, changes, commands",
    terminal: "The terminals that you open",
  },
  usualFont: "The original one",
  asZone: (zone) => `As “${zone}”`,
  sameSize: (size) => `Same (${size} px)`,
  monoFonts: "Fixed width",
  otherFonts: "The others",
  sample: {
    title: "Example: a conversation with these fonts",
    mine: "Add the total of the cart.",
    replies: "Done: the total follows each change of quantity.",
  },
  motion: "Motion",
  still: "Reduce animations",
  stillNote: "Nothing slides or turns. Without it, Semper follows the setting of Windows.",
  resetLook: "Put back the original appearance",
  notifications: "Notifications",
  notifyDone: "Tell me when an agent has finished",
  notifyAsking: "Tell me when an agent is waiting for my decision",
  notifySound: "With a sound",
  awake: "Prevent sleep during the work",
  awakeNote: "While an agent works, the computer stays on. The screen can still turn off.",
  trustedFolders: "Trusted folders",
  searchAllowed: "Search for a folder or a site",
  trustedFoldersNote:
    "If you remove one, Semper will ask for your approval again before an agent works in it.",
  readableSites: "Sites that the agent can always read",
  readableSitesNote: "If you remove one, the agent will have to ask you again.",
  none: "None.",
  remove: "Remove",

  trustTitle: "Do you trust this folder?",
  trustText:
    "The agent will read its content and apply the settings it contains, including automatic commands. If you do not know where it comes from, do not continue.",
  trust: "Trust this folder",
  cancel: "Cancel",

  placeholder: "Describe what you want to do",
  takeNext: "Use this suggestion (→)",
  placeholderRunning: "Write to clarify your request while it works",
  send: "Send",
  dictate: "Dictate",
  dictateNow: "Listening…",
  dictateEnd: "Write what I said (Esc to give up)",
  dictateWriting: "Writing what you said…",
  dictation: "Dictation",
  dictationNote: (bytes) =>
    `What understands your voice takes ${Math.round(bytes / 1e6)} MB on this PC. Once removed, it will be offered again next time.`,
  dictationFirst: (bytes) =>
    `To dictate, Semper must first download what understands your voice: ${Math.round(bytes / 1e6)} MB, only once. After that everything happens on this PC: your voice is neither sent nor kept.`,
  dictationGet: "Download",
  dictationFailed: (why) => `The download did not work: ${why}`,
  nothingHeard: "I heard nothing. Check that the right microphone is chosen in Windows.",
  noMicrophone: "No microphone on this PC.",
  microphoneRefused:
    "Windows does not let Semper listen. In the settings of Windows: Privacy & security, then Microphone.",
  sendLater: "Send once it has finished",
  later: "Messages to send later",
  laterAt: (date) => `Resumes by itself ${at(date)}`,
  laterNow: "Send now",
  laterChange: "Take this message back to change it",
  laterRemove: "Do not send it",
  laterFiles: "Attached files",
  resumeOffer: (date) => `Resume by itself ${at(date)}`,
  resumeText: "The limit of my account is over. Go on from where you stopped.",
  add: "Add",
  foldersWith: (name: string) => `Other folders of “${name}”`,
  folderCount: (count) => `${count} folders in this project`,
  addFolder: "Add a folder",
  addFolderTo: (name: string) => `Add a folder to ${name}`,
  removeFolder: (name) =>
    `Remove “${name}” from the project. Its files stay where they are.`,
  folderOverlap: "This folder already contains a folder of the project, or is inside one.",
  addImage: "Add a file",
  removeImage: "Remove this file",
  badImage: "This file could not be read.",
  pastedText: (lines) => `Pasted text, ${lines} line${lines === 1 ? "" : "s"}`,
  removePasted: "Remove from the message",
  insertPasted: "Put in the text",
  toEnd: "Go to the end",
  newBelow: "There is more below",
  background: "In the background",
  backgroundDone: "Done",
  backgroundMore: (count) => `and ${count} more`,
  model: "Model",
  usualModel: "Its usual model",
  workKind: { agent: "Subagent", command: "Command" },
  workState: { ended: "done", failed: "failed", stopped: "stopped" },
  look: "Look",
  noOutput: "Nothing for now.",
  duration: (time) => {
    const seconds = Math.max(0, Math.round(time / 1000));
    if (seconds < 60) return `${seconds} s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min ${seconds % 60} s`;
    return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  },
  agent: "Agent",
  stop: "Stop",
  stopping: "Stopping…",
  working: "The agent is working",
  seeWork: "See what it does",
  /** Said by the agent, when it does not say it itself. */
  doing: {
    think: "I’m thinking",
    sums: "I’m summing up the conversation to make room",
    answer: "I’m writing my answer",
    wait: "I need you",
    read: (file?: string) => (file ? `I’m reading ${file}` : "I’m reading"),
    write: (file?: string) => (file ? `I’m writing in ${file}` : "I’m writing"),
    remove: (file?: string) => (file ? `I’m deleting ${file}` : "I’m deleting a file"),
    move: (file?: string) => (file ? `I’m moving ${file}` : "I’m moving a file"),
    search: (words?: string) => (words ? `I’m looking for “${words}”` : "I’m searching the files"),
    fetch: (words?: string) => (words ? `I’m looking up ${words}` : "I’m looking on the web"),
    run: "I’m running a command",
    use: (name: string) => `I’m using ${name}`,
  },
  closeAgent: "Close the agent",
  emptyConversation: "Write your first message to start the agent in this folder.",

  thought: "Thinking",
  nextView: "Change the view",
  views: { normal: "Summary", thinking: "Thinking", detailed: "Detailed" },
  viewNotes: {
    normal: "The work of the agent takes one line between two messages.",
    thinking: "Like the summary, with the thinking of the agent.",
    detailed: "Each action with its result, and the thinking.",
  },
  beside: "Open beside",
  besideHint: "Alt + click in the list, or drag it beside",
  leave: "Close this side",
  duplicate: "Duplicate",
  duplicating: "Duplicating…",
  copyOf: (title) => `${title} (copy)`,
  goBack: "Go back here",
  goBackTitle: "Go back to before this message?",
  goBackText:
    "This message and everything after it will leave the conversation, and the agent will forget them. The message returns to the text field.",
  goBackNoFiles: "The state of the files at that moment is not known: they will not change.",
  goBackFiles: (count) => `Also put ${files(count)} back as before`,
  goBackFilesNote:
    "Everything that changed in the project since this message is included, even if the agent did not do it.",
  goBackConfirm: "Go back",
  duplicateHere: "Keep and duplicate",
  duplicateHereNote:
    "“Keep and duplicate” leaves this conversation as it is and opens another one that stops before this message.",
  oneMoment: "One moment…",
  branchProblem: (reason) => {
    switch (reason) {
      case "busy":
        return "Possible once the agent has finished.";
      case "no_point":
        return "The agent cannot find this message in its memory with certainty. Nothing has changed. Try with another message.";
      case "untrusted":
        return "You no longer trust this folder. Send a message to trust it again.";
      case "no_rewind":
        return "This agent cannot go back to a given message yet. You can duplicate the whole conversation from its menu, in the list.";
      case "no_branch":
        return "This agent can neither go back nor duplicate.";
      case "apart":
        return "A conversation that works in its own copy of the project cannot be duplicated yet.";
      case "changed":
        return "A file has changed in the meantime. Nothing was modified. Try again.";
      default:
        return reason;
    }
  },
  activity: ([first = "", ...rest]) =>
    rest.length === 0
      ? first
      : `${first}, and ${rest.length} ${rest.length === 1 ? "other action" : "other actions"}`,
  missed: (count) => `${count} not completed`,
  toolStatus: {
    pending: "waiting",
    in_progress: "in progress",
    completed: "done",
    failed: "not completed",
    interrupted: "interrupted",
  },

  permissionFrom: (agent) => `The subagent “${agent}” is waiting for your decision`,
  permissionMore: (count) =>
    count === 1 ? "1 other request follows" : `${count} other requests follow`,
  asks: {
    run: "Run this command?",
    change: (file: string) => `Change ${file}?`,
    changeMany: (count: number) => `Change ${files(count)}?`,
    create: (file: string) => `Create ${file}?`,
    remove: (file?: string) => (file ? `Delete ${file}?` : "Delete a file?"),
    move: (file?: string) => (file ? `Move ${file}?` : "Move a file?"),
    read: (file?: string) => (file ? `Read ${file}?` : "Read these files?"),
    web: "Look on the web?",
    use: (name: string) => `Use ${name}?`,
    other: "Allow this action?",
  },
  showAll: (lines: number) => `Show all (${lines} lines)`,
  approvePlan: "Approve this plan?",
  siteTitle: (site, access) =>
    access === "read" ? `Let the agent see ${site}?` : `Let the agent act on ${site}?`,
  siteNote: {
    read: "It will see the pages of this site as you do, including your accounts if you are signed in to them in the preview.",
    act: "It will be able to click and type for you on this site. Passwords and cards remain yours.",
  },
  siteOnce: "In this conversation, 24 h",
  siteAlways: "Always let it see this site",
  allow: "Allow",
  reject: "Refuse",

  replies: "Suggested replies",
  advised: "Recommended",
  repliesKeys: "Take the first one, when nothing is written",
  questionStep: (step, all) => `${step} of ${all}`,
  questionNext: "Next",
  questionBack: "Previous question",
  questionTitle: "The agent has a question for you",
  openPage: "Open the page",
  on: "On",
  off: "Off",
  /** How many choices the agent wants. */
  howMany: (least: number, most: number | null) =>
    most === null ? `At least ${least}` : least === 0 ? `At most ${most}` : `From ${least} to ${most}`,
  compacted: "The conversation was summed up, to make room.",
  reply: "Reply",
  skip: "Skip",

  project: "Project",
  projectReading: "Reading the project…",
  understand: "Understand this project",
  understandNamed: (name) => `Understand ${name}`,
  understandAgain: "Make this page again",
  projectWhy: "You get here, on one page:",
  projectGets: [
    "what it is for, in a few sentences",
    "a diagram of its parts and their links, to explore down to the code",
    "an example, step by step, of what happens when it is used",
    "its commands, to install, run and test it",
  ],
  projectEmpty: "This project is still empty. There will be something to understand from the first files.",
  projectExplaining: "This page will fill in by itself.",
  projectStopped: "The analysis stopped before the end.",
  runIt: "Open in the terminal",
  runNote: "Writes this command in the terminal of Semper. Enter runs it.",
  projectOutdated: "The folders of the project have changed since this analysis.",
  projectFollow: "See the conversation",
  projectNoStart: "The project gives no command.",
  projectExplainNote: (agent) => `With ${agent}. Counts toward your usage.`,
  projectRequest:
    "Analyze this project to fill in its “Understand” page: what it is for, a diagram of its architecture, a step-by-step example of what happens when it is used, a diagram of its data if it keeps some in tables, and its commands. Begin with project_parts, read the code without running or changing anything, then use project_explain. If you do not have these tools, tell me to open a new conversation.",
  enterBlock: "Enter this block",
  enterBlockNote: "Or double-click it. Escape to leave.",
  explainBlock: "Show what is inside",
  explainBlockAgain: "Draw it again",
  blockExplaining: "Its diagram will appear by itself.",
  blockRequest: (title: string, block: string) =>
    `Show the inside of the block “${title}” of the “Understand” page. Begin with project_parts with block: "${block}", read its files without running or changing anything, then use project_detail with the same block. If you do not have these tools, tell me to open a new conversation.`,
  projectBy: (agent, at) =>
    `Analyzed by ${agent} on ${new Date(at).toLocaleDateString(locale, { day: "numeric", month: "long" })}`,
  stale: "to review",
  staleNote: "These lines have changed since the explanation",
  projectFiles: (count, more) => `${more ? "More than " : ""}${files(count)}`,
  languagesOther: "Others",
  pulse: (count, last) => (count === 0 ? `Last commit: ${last}` : `${commits(count)} in 30 days, latest: ${last}`),
  languageShare: (name, share) => `${name} ${share < 1 ? "< 1" : Math.round(share)}%`,
  licence: "License",
  licenceNone: "No license",
  licenceNoneNote: "No license found. If this code is not yours, ask before you reuse it.",
  licenceRead: "Read the license before you reuse this code.",
  licenceWhat: {
    MIT: "In short: reusable, even modified or sold, if you keep the original notice.",
    ISC: "In short: reusable, even modified or sold, if you keep the original notice.",
    BSD: "In short: reusable, even modified or sold, if you keep the original notice.",
    Apache:
      "In short: reusable, even modified or sold, if you keep the notices and state your changes.",
    MPL: "In short: reusable, but the original files that you modify stay open if you distribute.",
    AGPL: "In short: if you distribute your version or offer it online, its code must be open under the same license.",
    LGPL: "In short: usable as a library; if you modify and distribute it, your changes stay open.",
    GPL: "In short: if you distribute your version, its code must be open under the same license.",
    Unlicense: "In short: no condition.",
  },
  projectMade: "How it is made",
  projectExport: "Save this page as a file, for someone without Semper",
  projectWorks: "How it works",
  projectKeeps: "What it keeps",
  projectStart: "Project commands",
  startIn: (folder) => `In ${folder}:`,
  widen: "Enlarge",
  narrow: "Reduce",
  filesChanged: (count) => `${files(count)} changed`,
  blockUses: "Uses:",
  blockUsedBy: "Used by:",
  blockFiles: "Files:",
  linkTold: "according to the agent",
  artifacts: "Artifacts",
  allArtifacts: "All the artifacts of the project",
  noArtifacts: "Nothing yet. Ask the agent for a page, a document or an image.",
  artifactKinds: { page: "Page", text: "Document", image: "Image" },
  versions: "Versions",
  version: (number) => `Version ${number}`,
  backToVersion: "Go back to this version",
  exportAs: "Export",
  exportPdf: "PDF",
  exportPicture: "Picture (PNG)",
  exportFile: (format: string) => `${format} file`,
  exporting: "Exporting…",
  exported: (name: string) => `Saved: ${name}`,
  pointAt: "Show the agent an element",
  pointing: "Click what you want to change. Esc to cancel.",
  pointedAt: (where: string) => `the element \`${where}\`:`,
  pageFailed: "The page has an error:",
  fixWithAgent: "Fix with the agent",
  fixPage: "the page has an error, fix it.",
  draftKept: "You have changes made by hand.",
  fullScreen: "Full screen",
  openElsewhere: "Open outside Semper",
  copyContent: "Copy the content",
  olderVersion: "Older version",
  newerVersion: "Newer version",
  whatChanged: "What changed",
  pageWidth: "Width of the page",
  pageWidths: { fit: "Fit", phone: "Phone", tablet: "Tablet", computer: "Computer" },
  keepVisual: "Keep",
  keepVisualHint: "Put it with the artifacts of the project and open it beside the conversation",
  noVisual: "This visual cannot be shown.",
  artifactTalkAbout: (title, id) => `About the artifact “${title}” (${id}): `,
  when: (at) =>
    new Date(at).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
  diagram: "Diagram",
  diagramOpen: "Open",
  diagramLarger: "Zoom in (Ctrl + wheel)",
  diagramSmaller: "Zoom out (Ctrl + wheel)",
  diagramWhole: "See all",
  diagramWholeNote: "See the whole diagram. Drag to move around.",
  diagramHint: "Click a block to see what it does and its code.",
  diagramDeepHint:
    "Click a block to see what it does and its code. Double-click a stacked block to enter it.",
  diagramLost: "These lines have changed since the diagram. Open the file, or ask for a new diagram.",
  diagramNoCode: "This block is outside the code of this project.",
  diagramPlanned: "Not coded yet",
  diagramNoneYet: "This part is not coded yet, or is outside the code of this project.",
  diagramLinks: { main: "Main path", side: "Other links", wait: "Waiting for someone" },
  diagramTalk: "Talk about it",
  diagramChanged: (count) => (count === 1 ? "1 block changed" : `${count} blocks changed`),
  diagramStale: (count, steps) =>
    count === 1
      ? `1 ${steps ? "step" : "block"} to review: its code has changed`
      : `${count} ${steps ? "steps" : "blocks"} to review: their code has changed`,
  tablesHint: "Click a table to see what it is for and its code. A link goes from ∞ to 1: several rows on one side, only one on the other.",
  statesHint: "Click a state to see what it means and its code. Full dot: where it begins. Dot in a ring: where it ends.",
  tableMore: (count) => (count === 1 ? "1 more column" : `${count} more columns`),
  exchangeStep: (number, title, from, to) =>
    from === to ? `${number}. ${title}, ${from}` : `${number}. ${title}, ${from} to ${to}`,
  exchangeHint: "Click a step to see what happens there and its code.",
  exchangeNoCode: "This step is outside the code of this project.",
  exchangeAnswer: "Answer",
  exchangeAlways: "In all cases",
  diagramTalkAbout: (block, diagram, source, steps) =>
    `About the ${steps ? "step" : "block"} “${block}” of the diagram “${diagram}”${source ? ` (${source.path}:${source.line})` : ""}: `,
  andMore: (count) => `and ${count} more`,

  changes: "Changes",
  changesNote:
    "Everything that changed in the project, by the agent, its commands or you. Files ignored by Git and those over 10 MB are not included.",
  changedBlocks: (count) => `${count} ${count > 1 ? "blocks" : "block"} touched on the diagram`,
  reviewed: "Reviewed",
  reviewNote: "Marks this file as reviewed and opens the next one. If it changes, it is to be reviewed again.",
  reviewedOf: (read, all) => `${read} of ${all} reviewed`,
  unchanged: (count) => `${count} unchanged ${count > 1 ? "lines" : "line"}`,
  showLines: "Show them",
  undoPart: "Undo this piece",
  undoneLines: "1 piece put back as before.",
  folderGone: "The folder of this conversation is gone.",
  noChanges: "No file has changed.",
  changesUnknown: "The state of the folder is not known yet: it is recorded with each message.",
  since: "Since",
  sinceWhat: { start: "Since the beginning", message: "Last message" },
  changeKind: { added: "new", deleted: "deleted" },
  undo: { added: "Delete this file", modified: "Undo", deleted: "Restore this file" },
  undoAll: "Undo everything",
  undoAllConfirm: (files) => `Undo ${files > 1 ? `the ${files} files` : "this file"}`,
  undoLocked: "Possible once the agent has finished",
  undone: (count) => `${files(count)} put back as before.`,
  redo: "Put the changes back",
  restoreProblem: (reason) =>
    ({
      busy: "An agent is working in this folder. Wait until it has finished.",
      changed: "One of these files has just changed. The list is up to date: check it and try again.",
    })[reason] ?? reason,
  binary: "This file is not text.",
  tooLong: "Too many lines have changed to show them here.",
  onlyLineEnds: "Only the line endings changed.",
  otherEdits: "Other edits of the agent",
  otherEditsNote:
    "Outside the project or ignored by Git: Semper cannot undo them. Those already back to where they started are listed here too.",

  terminal: "Terminal",
  newTerminal: "New terminal",
  endTerminal: "End this terminal",
  findInTerminal: "Find in the terminal",
  hide: "Hide",
  noTerminal: "No terminal is open in this conversation.",
  quote: "Quote in the message",

  preview: "Preview",
  address: "Address",
  back: "Previous page",
  reload: "Reload",
  openOutside: "Open in the browser",
  startServer: "Start",
  startingServer: "Starting…",
  stopServer: "Stop",
  serverRuns: "Local server running",
  logs: "Log",
  loading: "Loading…",
  previewHint: "Start a server, or type the address of a site.",
  previewEmpty: "Type the address of a site, or ask the agent to start the project in the preview.",
  blockedPage: (url) => `Not opened here: ${url}`,
  newTab: "New tab",
  closeTab: "Close the tab",
  agentTab: "The agent is working in this tab",
  siteAccess: {
    none: "The agent does not see this site",
    read: "The agent can see this site",
    act: "The agent can see this site and act on it",
  },
  takeBack: "Remove",
  clearCookies: "Sign out everywhere",
  clearCookiesNote: "Erases the cookies and data of all the sites opened in the preview",
  previewProblem: (reason) =>
    reason === "changed"
      ? "The command of this server has just changed. Read it again before you start it."
      : reason.includes("only opens web pages") || reason.includes("invalid")
        ? "This is not the address of a site."
        : reason.includes("too many tabs")
          ? "Too many tabs are open. Close one."
          : reason,

  files: "Files",
  openFile: "Open",
  showTree: "Show the folders",
  treeRight: "Folders on the right",
  showIgnored: "Files that Git ignores",
  wrapLines: "Wrap long lines",
  foldAll: "Close all folders",
  copyPath: "Copy the path",
  seeLook: "Preview",
  searchFile: "Search for a file",
  reveal: "Show in the explorer",
  openWith: (editor) => `Open in ${editor}`,
  edit: "Edit",
  save: "Save",
  discardEdit: "Discard",
  discardTitle: "Discard your changes?",
  discardText: (file) => `What you wrote in ${file} will be lost.`,
  unsavedEdits: "Not saved yet",
  locked: {
    outside: "This file is not in the folder of the conversation.",
    format: "This file is not in UTF-8, or mixes several line endings. Saving it here would damage it.",
  },
  fileChanged:
    "This file changed while you were editing it. Here is what your version would change in the one on the disk.",
  fileGone: "This file is no longer on the disk. Your version is still here.",
  keepMine: "Keep my version",
  takeTheirs: "Take the one on the disk",
  notSaved: (reason) => `The file was not saved: ${reason}`,
  editorPhrases: {},
  comment: "Your comment for the agent",
  commentLine: (line) => `Comment on line ${line}`,
  addComment: "Add to the message",
  commented: (path, line, removed, code, comment) =>
    `In \`${path}\`, line ${line}${removed ? " (deleted)" : ""}:\n${code}\n${comment}`,
  notText: "This file is too big, or is not text.",
  notPlayed: "Semper cannot play this file, or not all of it.",
  openPlayer: "Open in your player",
  unreadable: (path) => `${path} cannot be read.`,
  newFile: "new",
  close: "Close",
  copy: "Copy",
  copied: "Copied",
  fullDate: (at) => new Date(at).toLocaleString(locale, { dateStyle: "full", timeStyle: "short" }),
  seeCode: "Show the code",
  seeDrawing: "Show the drawing",
  footnotes: "Notes",
  footnoteBack: "Back to the text",
  framed: {
    note: "Note",
    tip: "Tip",
    important: "Important",
    warning: "Warning",
    caution: "Caution",
  },

  handoverTitle: "Continue with another agent",
  handoverText:
    "It gets the text of this conversation and the list of the actions done, then continues in the same folder. All of this is sent to the provider of its model. It starts in its own mode, shown under the message field.",
  handoverGo: "Continue",
  handoverOffer: "Continue with another agent…",
  handoverProblem: (reason) =>
    reason === "busy" ? "An agent or a command is still working. Wait for the end, or stop it." : reason,
  goOn: "Pick up where it stopped.",

  endedWhy: {
    max_tokens: "The answer reached its maximum length. Write “continue” to get the rest.",
    max_turn_requests: "The agent reached its maximum number of steps. Write “continue” so that it goes on.",
    refusal: "The model refused to answer this message.",
    cancelled: "The agent stopped before the end.",
  },
  tooManyFiles: "it holds too many files.",
  /** The same. */
  noGit: "it needs Git, free on git-scm.com. Then start Semper again.",
  notice: (code, text) => {
    switch (code) {
      case "stopped":
        return "Stopped. The agent and all its commands are closed; your next message will resume the conversation.";
      case "context_lost":
        return "The agent did not find its memory of this conversation: it starts again with the text of your exchanges.";
      case "copy_again":
        return `The copy of this conversation and its branch were gone. Semper made them again from ${text}. What was in no commit could not come back.`;
      case "one_folder":
        return "This agent can only work in one folder: it does not get the other folders of the project.";
      case "servers_missing":
        return `Servers not given to the agent, because they do not work: ${text}. Try them in Settings, page Tools.`;
      case "mode":
        return `The agent switched to the mode “${text}”.`;
      case "work":
        return `This command could not be stopped: ${text}`;
      case "setting":
        return `This setting was not applied: ${text}`;
      case "untracked":
        return `The changes in this folder can neither be tracked nor undone: ${text}`;
      case "restored_lines":
        return `A piece put back as before: ${text}.`;
      case "restored":
      case "redone": {
        const names = text.split("\n");
        const what = names.length <= 3 ? names.join(", ") : `${names.length} files`;
        return code === "redone" ? `Changes made again: ${what}.` : `Put back as before: ${what}.`;
      }
      case "ended":
        return `The agent was interrupted (${text}).`;
      case "quota":
        return `Account limit reached: ${text}`;
      case "handover":
        return `${text} takes over. It gets the text of the exchanges with your next message.`;
      case "signed_out":
        return `Sign in to the agent, then send your message again.${text && `\n${text}`}`;
      case "compacted":
        return "The conversation was summed up, to make room.";
      case "not_compacted":
        return `The agent could not sum up the conversation.${text && `\n${text}`}`;
      case "failed":
        return `The agent could not continue: ${text}`;
      default:
        return text;
    }
  },
};
