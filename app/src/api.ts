import { Channel, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export interface FileDiff {
  path: string;
  /** null for a new file. */
  old: string | null;
  new: string;
}

export interface Tool {
  title: string;
  status: string;
  diffs: FileDiff[];
  output: string;
  /** What it is for the protocol: `read`, `edit`, `execute`… */
  kind?: string;
  /** The only file it is about. */
  file?: string;
  /** Why, in the words of the agent, or what it looks for. */
  about?: string;
  /** What it runs, word for word. */
  command?: string;
  /** Where it is. */
  place?: { path: string; line: number | null };
  /** What it made or saw, that is not words. */
  images?: Image[];
}

export interface Image {
  /** Can also be a PDF. */
  mime: string;
  /** Base64. */
  data: string;
  /** The file it comes from. */
  name?: string;
}

export interface Entry {
  seq: number;
  /** When it began, in milliseconds since 1970. */
  at?: number;
  /** `text` is a `Diagram`, a `Shown`, a `Child` or a `TurnFiles`, as JSON when this is one. */
  kind: "user" | "assistant" | "thought" | "tool" | "diagram" | "artifact" | "child" | "changes" | "notice";
  text: string;
  code?: string;
  tool?: Tool;
  images?: Image[];
}

export interface Agent {
  id: string;
  name: string;
  /** Who makes its models, when it is always the same. */
  brand: string | null;
  /** The web page of its account. */
  account: string | null;
  /** Those of who sells its models, by the word before the `/` in the id of a model. */
  accounts: Record<string, string>;
  /** The user wants to use it. */
  on: boolean;
}

/** An agent as the settings show it. */
export interface AgentSheet extends Agent {
  /** What it is made from: one that SEMPER knows, or null. */
  base: string | null;
  /** Its program is on this computer. */
  found: boolean;
  /** In place of the usual one. */
  program: string | null;
  usual: string;
  /** Null when SEMPER decides of them. */
  args: string[] | null;
  /** Their names: the values stay in the vault of Windows. */
  variables: string[];
  /** How its conversations begin, by setting. */
  start: Record<string, string>;
  /** The command that installs it. */
  install: string | null;
  /** npm brings what links it to Semper. */
  links: boolean;
  site: string | null;
  /** Where the user sets it up, for SEMPER and outside it. The settings first. */
  own_files: string[];
}

/** Whether the user is signed in to an agent, and how they sign in. Only the agent knows more. */
export interface Login {
  state: "signed_in" | "signed_out" | "not_needed" | "unknown";
  accounts: {
    label: string;
    description: string | null;
    active: boolean;
    name: string | null;
    email: string | null;
    organization: string | null;
  }[];
  /** `terminal`: the agent asks in one. Otherwise it does it alone, most often in the browser. */
  ways: { id: string; name: string; description: string | null; terminal: boolean }[];
  /** It can forget the account. */
  leaves: boolean;
  /** It can erase a conversation that the user deletes. */
  erases: boolean;
  /** Where its models come from, and what can be added. Null: it does not say. */
  providers: { providers: Provider[]; other: ProviderField[] } | null;
}

/** Who gives models to an agent that works with several. No key is ever in it. */
export interface Provider {
  id: string;
  name: string;
  /** Why it can be used. Null: it is still to be added. */
  from: "vault" | "variable" | "address" | "local" | null;
  /** The variable of Windows that has its key. */
  variable: string | null;
  models: number;
  /** Its place among those that most people look for. */
  common: number | null;
  removable: boolean;
  fields: ProviderField[];
}

interface ProviderField {
  id: string;
  name: string;
  secret: boolean;
  required: boolean;
}

/** What the user wrote for a provider. `anyway`: they saw what the agent said of it. */
export interface Gift {
  /** Null: one that the agent does not know. */
  id: string | null;
  values: Record<string, string>;
  anyway: boolean;
}

/** What the agent did with it: `kept`, or what the user must look at. */
export interface Given {
  outcome: string;
  /** The provider took the key. */
  checked: boolean;
  reason: string | null;
}

/** A conversation that the user had with an agent outside Semper. */
export interface Elsewhere {
  session: string;
  title: string;
  /** When it was last used, as the agent writes it. */
  at: string | null;
}

/** A variable that is null keeps its value. */
export type AgentDraft = Pick<AgentSheet, "name" | "program" | "args" | "start"> & {
  variables: Record<string, string | null>;
};

/** An agent that the user can connect. */
export type OfferedAgent = Pick<AgentSheet, "id" | "name" | "brand" | "args" | "found" | "install" | "site"> & {
  program: string;
  /** It is on this computer, but not what links Semper to it. */
  half: boolean;
};

/** A version that an agent of the user can have. */
export interface AgentUpdate {
  agent: string;
  version: string;
}

export interface AgentsPage {
  agents: AgentSheet[];
  /** What each offered to choose last. */
  settings: Record<string, Setting[]>;
  /** All those that can be connected. */
  offered: OfferedAgent[];
  /** What installs the others: Node.js, and the one of Windows. */
  installers: { node: boolean; winget: boolean };
  problems: string[];
}

export interface Conversation {
  id: number;
  folder: string;
  /** The other folders of the project, or their copies. */
  folders: string[];
  agent: string;
  title: string;
  updatedAt: number;
  archived: boolean;
  /** It has no project: its folder was only made for it. */
  loose: boolean;
  /** The one it was made from. */
  origin: number | null;
  /** Questions about `origin`, that leave it alone. */
  aside: boolean;
  /** An aside that explains the project, on its page. */
  explains: boolean;
  /** An aside that compares its project with the one of this folder. */
  beside: string | null;
  /** Opened from `origin` for a task, whose result goes back there. */
  child: boolean;
  /** Its own copy of the project, with a Git worktree for each repository. `folder` is then inside. */
  copy: {
    project: string;
    /** The first one first. Without a branch, it is not a copy but the folder itself. */
    folders: { from: string; to: string; branch: string | null }[];
  } | null;
  pinned: boolean;
  /** The group the user put it in, or nothing. */
  group: string;
  /** The one last used, in the words of the agent. */
  model: string | null;
  /** Nothing was ever said in it. */
  empty: boolean;
  /** The Git branch the project was on when it last worked, unless it has a copy. */
  branch: string | null;
}

/** A conversation to come. */
export interface Beginning {
  /** Nothing without a project: a folder is made for it when it begins. */
  folder: string;
  agent: string;
  /** In a separate copy of the project. */
  apart: boolean;
  /** The branch the copy starts from, if not the one the project is on. */
  from: string | null;
  /** Those the user changed for it. */
  settings: Record<string, string>;
}

export interface Branches {
  /** Or the commit, when it is on none. Null where no copy can be made. */
  current: string | null;
  /** The latest used first. `elsewhere`: open in another folder, such as a copy. `online`: not here yet. */
  all: { name: string; elsewhere: boolean; online: boolean }[];
}

/** One limit of the account of an agent. */
export interface Limit {
  /** What it counts, in the agent's words: a plan, one model... */
  pool: string | null;
  label: string | null;
  /** How much is used. Can be above 100. */
  percent: number | null;
  /** The period it covers, as an ISO 8601 duration. */
  window: string | null;
  resetsAt: string | null;
  /** `ok`, `warning`, `exceeded` or a word of the agent. */
  status: string | null;
  /** The page where the user sees all of it. */
  url?: string | null;
  /** When the agent told it. */
  toldAt: number;
}

/** What an agent told that was paid. */
export interface Spent {
  agent: string;
  /** Who sells the model, when the agent works with several. */
  seller: string | null;
  name: string | null;
  /** 0 when only paid before. */
  amount: number;
  currency: string;
}

/** What deleting a conversation would lose in its separate copy. */
interface Unsaved {
  files: number;
  /** Commits that no branch would keep. */
  commits: boolean;
}

/** What bringing the work of a separate copy into the project would do, in one repository. */
export interface MergePlan {
  /** The root of the repository. */
  folder: string;
  /** The branch of the project that would receive the work. */
  into: string;
  /** The branch the copy started from, when it is another one: its commits come too. */
  started: string | null;
  from: string;
  to: string;
  commits: number;
  /** Lines are null for a file that is not text. */
  files: { path: string; added: number | null; removed: number | null }[];
  /** Files changed differently on both sides. */
  conflicts: string[];
  /** Files of the project with work outside Git that the merge would touch. */
  blocked: string[];
  /** Files of the copy that are in no commit, so not brought. */
  uncommitted: number;
}

export interface Choice {
  id: string;
  label: string;
  kind: "allow_once" | "allow_always" | "reject_once" | "reject_always" | "other";
}

/** A conversation to open from another one. */
export interface ChildDraft {
  title: string;
  /** Its first message. */
  brief: string;
  agent: string;
  /** In a separate copy of the project. */
  apart: boolean;
}

/** What a conversation keeps of one that was opened from it. */
export interface Child {
  conversation: number;
  title: string;
  /** Its last answer, null when it begins. `ended`: why it stopped before the end. */
  report: { text: string; ended: string | null } | null;
  /** What the agent wrote there: it was then not opened from this one. */
  sent?: string;
}

/** A message to a conversation that was not opened from this one. */
export interface Letter {
  /** How the agent named the conversation. */
  name: string;
  /** The only one that has this name. */
  to: number | null;
  message: string;
}

/** What an agent may do on a web site: see it, or also click and type. */
type Access = "read" | "act";

export interface Permission {
  id: number;
  title: string;
  /** What it is for the protocol, as in `Tool`. */
  kind?: string;
  /** The only file it is about. */
  file?: string;
  input: unknown;
  diffs: FileDiff[];
  /** The plan to approve, in Markdown. */
  plan: string | null;
  /** The web site to open to the agent, when this is what is asked. */
  site: { site: string; access: Access } | null;
  /** The note to keep, when this is what is asked. */
  note: (Draft & { replaces: Note | null }) | null;
  /** The conversation to open, when this is what is asked. */
  child: ChildDraft | null;
  /** The message to another conversation, when this is what is asked. */
  letter: Letter | null;
  /** The title of the other agent that asks. */
  agent: string | null;
  choices: Choice[];
}

export interface Field {
  id: string;
  kind: "one" | "many" | "text" | "number" | "boolean";
  label: string | null;
  description: string | null;
  required: boolean;
  options: { value: string; label: string; description: string | null }[];
  /** What the agent would answer. */
  default?: Answers[string] | null;
  /** Of the number, of the letters of a text, or of the choices. */
  least?: number | null;
  most?: number | null;
  /** Without decimals. */
  whole?: boolean;
  pattern?: string | null;
  /** `email`, `uri`, `date` or `date-time`. */
  format?: string | null;
}

export interface Question {
  id: number;
  message: string;
  fields: Field[];
  /** The page where the user answers, in place of `fields`. */
  page?: string | null;
}

export type Answers = Record<string, string | number | boolean | string[]>;

export interface Setting {
  id: string;
  label: string;
  description?: string | null;
  /** On or off: `true` and `false`, that have no name. */
  switch?: boolean;
  /** ACP category: `model`, `thought_level`, `mode`... */
  category: string | null;
  value: string;
  options: {
    value: string;
    label: string;
    description: string | null;
    /** The agent put it with others under this name. */
    group?: string | null;
  }[];
}

export interface SlashCommand {
  name: string;
  description: string;
  hint: string | null;
}

export interface Setup {
  settings: Setting[];
  commands: SlashCommand[];
}

/** What is picked on the first page, before a conversation begins. */
export interface ChosenAgent {
  agent: string;
  settings: Record<string, string>;
}

export interface Outgoing {
  text: string;
  images: Image[];
  /** Project files the text mentions, relative to the folder. */
  files: string[];
}

export interface Task {
  text: string;
  status: "pending" | "in_progress" | "completed";
}

/** Tokens in the agent's memory. */
export interface Usage {
  used: number;
  size: number;
  /** What the conversation cost so far, null when it is not known. */
  cost: { amount: number; currency: string } | null;
}

export interface Progress {
  tasks: Task[];
  /** Its plans that are no list, in Markdown. */
  plans?: string[];
  usage: Usage | null;
  /** What the user will probably ask next, as the agent wrote it. */
  next: string | null;
  /** Answers that the agent offers to the question at the end of its last message. */
  replies: Reply[];
}

/** One answer that the user can take with a click. */
export interface Reply {
  /** Sent as the message of the user. */
  text: string;
  /** What it brings, in a few words. */
  about: string | null;
  /** The one that the agent would take. */
  advised: boolean;
}

/** A conversation that matches a search. */
export interface Found {
  conversation: number;
  /** The last message that says it. Null when the title matches. */
  seq: number | null;
  /** Empty when the title matches. */
  excerpt: string;
}

export interface Change {
  /** Relative to the folder, with `/`. */
  path: string;
  kind: "added" | "modified" | "deleted";
  binary: boolean;
  link: boolean;
  added: number;
  removed: number;
  old: string | null;
  new: string | null;
}

/** Lines that show what was said. */
export interface Source {
  /** Relative to the folder, with `/`. */
  path: string;
  line: number;
  end: number;
  /** They have changed since. */
  stale: boolean;
}

export interface Claim {
  /** The path of a part, a command, or nothing for the whole project. */
  about: string;
  text: string;
  /** Where to type a command. Empty for the root. */
  folder: string;
  sources: Source[];
}

/** How a project lives, as its Git tells it. */
export interface Pulse {
  version: string | null;
  /** Commits of the last 30 days. */
  month: number;
  /** When the last one was made. Null without Git. */
  last: number | null;
}

export interface Project {
  readme: string | null;
  /** No name: it must be read. */
  licence: { name: string | null; file: string } | null;
  /** Lines of code, the most used language first. */
  languages: [string, number][];
  parts: { path: string; files: string[]; lines: number }[];
  /** Which part needs which other, as their code says it, with the first lines that do. */
  links: { from: string; to: string; proofs: { path: string; line: number }[]; count: number }[];
  /** Languages of the project whose links are not looked for. */
  unread: string[];
  /** There are more files than those. */
  truncated: boolean;
  /** It was explained with other folders than those of now. */
  outdated: boolean;
  /** What an agent said of it. */
  explanation: {
    agent: string;
    at: number;
    purpose: Claim;
    diagram: Diagram;
    /** What happens when it is used, step by step. Pages of before have none. */
    example?: Diagram;
    /** What it keeps. Only of a project that has tables. */
    data?: Diagram;
    start: Claim[];
  } | null;
  /** What each source of each step of the example says now. */
  example_code: string[][];
  data_code: string[][];
  /** What each source of each block of its diagram says now, or nothing if it is gone. */
  code: string[][];
  /** Its blocks that can be entered. */
  deep: string[];
}

/** A block of the page, seen from the inside. */
export interface Layer {
  /** The blocks to go through, this one last. */
  trail: { id: string; title: string; text: string }[];
  /** Its files, each as a part. */
  parts: Project["parts"];
  links: Project["links"];
  /** Nothing until the user asks for it. */
  detail: { agent: string; at: number; diagram: Diagram; code: string[][] } | null;
  deep: string[];
}

export interface Column {
  name: string;
  type: string;
  key: "none" | "primary" | "unique";
  to: number | null;
}

/** What an agent drew to answer a question. */
export interface Diagram {
  title: string;
  /** Who acts, from top to bottom. */
  lanes: { name: string; kind: "person" | "code" | "outside" | "storage" }[];
  blocks: {
    id: string;
    /** Index of its lane. */
    lane: number;
    title: string;
    detail: string;
    /** What it does, read when it is chosen. */
    text: string;
    icon: string;
    sources: Source[];
    /** The parts of the project it stands for, on its page. */
    parts?: string[];
    /** Of the layer above: only there to show what comes in and out. */
    around?: boolean;
  }[];
  links: { from: string; to: string; label: string; kind: "main" | "side" | "wait" }[];
  /** One for each block, that is then a state: its lane is a phase, a link is what makes it change. */
  states?: ("start" | "between" | "end")[];
  /** What is kept, one for each block, that is then a table: its lane is a group. `to` is the table that a column points to. */
  tables?: { columns: Column[]; left_out: number }[];
  /** Who tells what to whom, in time: one for each block, that is then a step. `to` is a lane, `case` when it only happens then. */
  exchanges?: { to: number; kind: "main" | "side" | "wait" | "answer"; case: string }[];
  /** Not coded yet: a block may have no line to show. */
  planned?: boolean;
}

export type ArtifactKind = "page" | "text" | "image";

/** Something an agent made for the user to look at. */
export interface Artifact {
  id: number;
  title: string;
  kind: ArtifactKind;
  agent: string;
  updated_at: number;
  /** The latest is the last. */
  /** `label` is its number for the user, `number` its address. */
  versions: { number: number; label: number; created_at: number; format: string }[];
}

/** One among those of all the projects. */
export interface Filed extends Artifact {
  /** The folder of its project, in lower case. */
  project: string;
  /** The last one that showed it. */
  conversation: number | null;
}

/** What changed while the agent answered, whoever did it. */
export interface TurnFiles {
  /** The `seq` of the message. */
  message: number;
  files: { path: string; kind: Change["kind"]; added: number; removed: number }[];
  more: number;
}

/** How the last answer of an agent ended. */
export interface Outcome {
  said: string;
  /** When its last step began. */
  at: number | null;
  /** The code and the text of the notice, when it stopped before its end. */
  halt: [code: string, text: string] | null;
  files: number;
  /** Zero for both when there are too many files to tell. */
  added: number;
  removed: number;
}

/** A version, as the conversation tells it. */
export interface Shown {
  artifact: number;
  version: number;
  /** Its number for the user. Not there: the same. */
  label?: number | null;
  title: string;
  kind: ArtifactKind;
  /** Drawn in the conversation itself. */
  inline: boolean;
}

export interface DiagramView {
  diagram: Diagram;
  /** What each source of each block says now, or nothing if it is gone. */
  code: string[][];
}

/** A part of the project that holds changes. */
export interface Zone {
  /** Relative to the folder, with `/`. Empty for its root. */
  path: string;
  /** Files in it, changed or not. */
  size: number;
  /** Places in the list of files. */
  changes: number[];
}

/** What changed in the project since a message, whoever did it. */
export interface ChangesSince {
  seq: number;
  /** The one where the agent starts comes first. */
  folders: FolderChanges[];
}

export interface FolderChanges {
  folder: string;
  from: string;
  to: string;
  files: Change[];
  zones: Zone[];
}

/** Files of a folder to put back as in the state `target`, if they are still as in `seen`. */
export interface PutBack {
  folder: string;
  target: string;
  seen: string;
  paths: string[];
  /** Only those lines of the only path. */
  lines?: Lines | null;
}

/** Lines of a file, from 1, before and after a change. */
export interface Lines {
  old_start: number;
  old_count: number;
  new_start: number;
  new_count: number;
}

export interface OwnFile {
  text: string;
  /** null: there is no file yet. */
  version: string | null;
  /** Saving would damage it. */
  locked: boolean;
}

export interface FolderEntry {
  name: string;
  folder: boolean;
}

export interface FileView {
  /** Absolute. */
  path: string;
  content:
    | {
        type: "text";
        text: string;
        /** Changes with the file. */
        version: string;
        /** Why it cannot be edited here. */
        locked: "outside" | "format" | null;
      }
    | { type: "image"; mime: string; data: string }
    /** Played from `mediaAddress`. */
    | { type: "media"; mime: string; version: string }
    | { type: "other" };
}

/** In pixels of the interface. */
export interface Place {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Preview {
  tabs: { id: number; title: string; url: string; shown: boolean; agent: boolean }[];
  /** Of the tab that is shown, null when there is none. */
  url: string | null;
  loading: boolean;
  /** null on this computer. */
  site: string | null;
  /** What the agent may do on this site. */
  access: Access | null;
  /** An address that the page wanted to open, and that is not a web page. */
  blocked: string | null;
  /** `command` is null when only the address is known. */
  servers: { name: string; command: string | null; running: boolean }[];
  problem: string | null;
}

export interface Opened {
  entries: Entry[];
  status: Status;
  setup: Setup;
  progress: Progress;
  later: Later[];
}

/** Something that goes on beside the conversation. */
export interface Work {
  id: string;
  kind: "agent" | "command";
  title: string;
  /** `ended` does not tell whether a command succeeded. */
  state: "running" | "ended" | "failed" | "stopped";
  /** Milliseconds since 1970. */
  started: number;
  ended: number | null;
  stoppable: boolean;
  /** The latest action of an agent. */
  step: string;
}

export interface Status {
  running: boolean;
  live: boolean;
  /** The agent sums up the conversation, to make room. */
  compacting?: boolean;
  permissions: Permission[];
  questions: Question[];
  background: Work[];
}

/** A message to send later. */
export interface Later {
  id: number;
  message: Outgoing;
  /** When, in milliseconds. null: once the agent has finished. */
  at: number | null;
}

export type Update =
  | { type: "conversation"; value: Conversation }
  | { type: "entry"; conversation: number; entry: Entry }
  | { type: "append"; conversation: number; seq: number; offset: number; text: string }
  | { type: "status"; conversation: number; status: Status }
  | { type: "setup"; conversation: number; setup: Setup }
  | { type: "progress"; conversation: number; progress: Progress }
  | { type: "later"; conversation: number; messages: Later[] }
  /** The entry `seq` and those after it are gone. */
  | { type: "rewound"; conversation: number; seq: number }
  | { type: "deleted"; conversation: number }
  | { type: "limits"; agent: string; limits: Limit[] }
  | { type: "spent"; agent: string }
  /** An agent told what it offers, without a conversation. */
  | { type: "offered"; agent: string }
  | { type: "login"; agent: string; login: Login };

export interface Overview {
  agents: Agent[];
  problems: string[];
  conversations: Conversation[];
  /** By agent. */
  limits: Record<string, Limit[]>;
  logins: Record<string, Login>;
}

/** What a note of the shared memory says. */
export interface Draft {
  title: string;
  text: string;
  /** The folder of the only project it is about, or null for all. */
  project: string | null;
}

export interface Note extends Draft {
  id: string;
  updated_at: number;
}

/** Instructions the user gives to every agent, for one kind of work. */
export interface Skill {
  name: string;
  description: string;
  on: boolean;
}

export interface SkillView {
  name: string;
  description: string;
  /** Where it was read. */
  folder: string;
  /** As it is written. */
  text: string;
  files: string[];
  /** What it sets besides its text: approvals, commands… */
  asks: string[];
  /** The user already keeps one with this name. */
  known: boolean;
}

/** One that an agent has for itself, by the name of this agent. */
export interface FoundSkill extends SkillView {
  agent: string;
}

/** The same for a server, without the values of its secrets. */
export type FoundConnector = Pick<Connector, "name" | "reach" | "secrets"> & { agent: string };

/** One of the public catalogue. What it says comes from whoever published it. */
export interface Offer {
  title: string;
  about: string;
  /** The site or the GitHub account that published it. */
  by: string;
  /** Made by the service it is about, as far as its names tell. */
  own: boolean;
  stars: number;
  page: string;
  picture: string | null;
  online: Way | null;
  local: Way | null;
}

/** With the names of the keys it needs, and the values that are no secret. */
export interface Way {
  reach: Reach;
  secrets: [string, string][];
}

/** A program or an address that offers tools, over MCP. */
export type Reach =
  | { type: "program"; command: string; args: string[] }
  | { type: "address"; url: string };

export interface Connector {
  name: string;
  on: boolean;
  reach: Reach;
  /** Names of its variables, or of its headers. Their values never come back. */
  secrets: string[];
  /** The user signed in to its service. */
  account: boolean;
}

export interface ConnectorDraft {
  name: string;
  reach: Reach;
  /** Null for a value that stays as it is. */
  secrets: Record<string, string | null>;
  /** Uses the account the user signed in to. */
  account?: boolean;
}

export interface OfferedTool {
  name: string;
  description: string;
}

interface WebView {
  chrome: { webview: { postMessageWithAdditionalObjects: (message: unknown, objects: File[]) => void } };
}

export const api = {
  connect(listener: (update: Update) => void) {
    const updates = new Channel<Update>();
    updates.onmessage = listener;
    return invoke<Overview>("connect", { updates });
  },
  /** The user trusts it. */
  canOpen: (folder: string) => invoke<boolean>("can_open", { folder }),
  /** Downloads it below `parent`, to work on it, and returns its folder. */
  cloneRepository: (address: string, parent: string) =>
    invoke<string>("clone_repository", { address, parent }),
  /** An empty one, already trusted. Returns its folder. */
  newProject: (parent: string, name: string) => invoke<string>("new_project", { parent, name }),
  /** The empty folder of a conversation without a project, named after these words. */
  looseFolder: (words: string) => invoke<string>("loose_folder", { words }),
  /** The folder of such a conversation becomes a project, where it is. */
  makeProject: (id: number) => invoke<void>("make_project", { id }),
  /** Where the projects of the user are. */
  projectsFolder: () => invoke<string>("projects_folder"),
  stopDownload: () => invoke<void>("stop_download"),
  agents: () => invoke<AgentsPage>("agents"),
  /** Without `id`, a new one, made from `base`. */
  saveAgent: (id: string | null, base: string | null, draft: AgentDraft) =>
    invoke<AgentsPage>("save_agent", { id, base, draft }),
  setAgent: (id: string, on: boolean) => invoke<AgentsPage>("set_agent", { id, on }),
  removeAgent: (id: string) => invoke<AgentsPage>("remove_agent", { id }),
  agentUpdates: () => invoke<AgentUpdate[]>("agent_updates"),
  /** A newer Semper, and its page. */
  newerRelease: () => invoke<{ version: string; page: string } | null>("newer_release"),
  /** Waits until nobody works with it. */
  updateAgent: (agent: string, version: string) => invoke<void>("update_agent", { agent, version }),
  /** The notes, and the agents that must not see them. */
  memory: () => invoke<{ notes: Note[]; off: string[] }>("memory"),
  setMemory: (agent: string, on: boolean) => invoke<void>("set_memory", { agent, on }),
  /** `id` is null for a new note. */
  saveNote: (id: string | null, note: Draft) => invoke<void>("save_note", { id, note }),
  deleteNote: (id: string) => invoke<void>("delete_note", { id }),
  /** Keeps a note that an agent proposed. */
  keepNote: (id: number, permission: number, note: Draft) =>
    invoke<void>("keep_note", { id, permission, note }),
  /** Opens the conversation that an agent proposed. */
  openChild: (id: number, permission: number, draft: ChildDraft, settings: Record<string, string>) =>
    invoke<Conversation>("open_child", { id, permission, draft, settings }),
  /** Sends what an agent wrote to another conversation. */
  sendLetter: (id: number, permission: number, to: number, message: string) =>
    invoke<void>("send_letter", { id, permission, to, message }),
  skills: () => invoke<Skill[]>("skills"),
  skill: (name: string) => invoke<SkillView>("skill", { name }),
  /** Those of a link to skills.sh or GitHub. */
  skillsAt: (link: string) => invoke<SkillView[]>("skills_at", { link }),
  /** The skill of a folder, or those of the folders in it. */
  findSkills: (folder: string) => invoke<SkillView[]>("find_skills", { folder }),
  /** What agents have for themselves, that the user could give to all. */
  foundSkills: () => invoke<FoundSkill[]>("found_skills"),
  foundConnectors: () => invoke<FoundConnector[]>("found_connectors"),
  /** With its keys, that never come here. */
  addFoundConnector: ({ name, reach }: FoundConnector) =>
    invoke<void>("add_found_connector", { name, reach }),
  addSkill: (folder: string) => invoke<void>("add_skill", { folder }),
  setSkill: (name: string, on: boolean) => invoke<void>("set_skill", { name, on }),
  deleteSkill: (name: string) => invoke<void>("delete_skill", { name }),
  /** Asks GitHub for the servers that fit these words. `after`: the `next` of the page before. */
  offers: (words: string, after: string | null) =>
    invoke<{ items: Offer[]; next: string | null }>("offers", { words, after }),
  /** Their pictures, by address. */
  faces: (addresses: string[]) => invoke<Record<string, string>>("faces", { addresses }),
  connectors: () => invoke<Connector[]>("connectors"),
  /** `known`: it replaces the one of this name. */
  saveConnector: (draft: ConnectorDraft, known: boolean) =>
    invoke<void>("save_connector", { draft, known }),
  setConnector: (name: string, on: boolean) => invoke<void>("set_connector", { name, on }),
  deleteConnector: (name: string) => invoke<void>("delete_connector", { name }),
  /** Ends once the user is back from their browser. `pages`: what it shows then. */
  signInConnector: (name: string, pages: { done: string; failed: string }) =>
    invoke<void>("sign_in_connector", { name, pages }),
  stopSignIn: () => invoke<void>("stop_sign_in"),
  signOutConnector: (name: string) => invoke<void>("sign_out_connector", { name }),
  tryConnector: (draft: ConnectorDraft) => invoke<OfferedTool[]>("try_connector", { draft }),
  showBrain: () => invoke<void>("show_brain"),
  /** A file of `own_files`, or the AGENTS.md that every agent gets when `agent` is null. */
  readOwn: (agent: string | null, path: string) => invoke<OwnFile>("read_own", { agent, path }),
  /** Fails with `changed`, as `writeFile`. */
  writeOwn: (agent: string | null, path: string, content: string, version: string | null) =>
    invoke<string>("write_own", { agent, path, content, version }),
  /** The other folders of a project. */
  folders: (project: string) => invoke<string[]>("folders", { project }),
  /** Fails with `untrusted`, or with `overlap` if it is in one of the project, or around it. */
  addFolder: (project: string, folder: string) => invoke<void>("add_folder", { project, folder }),
  removeFolder: (project: string, folder: string) =>
    invoke<void>("remove_folder", { project, folder }),
  trust: (folder: string) => invoke<void>("trust", { folder }),
  create: (folder: string, agent: string) => invoke<Conversation>("create", { folder, agent }),
  /** What a new conversation would have, to change it before the first message. */
  beginning: (agent: string) => invoke<Setup>("beginning", { agent }),
  /** Uses first a conversation of the project that nobody wrote in. */
  begin: (beginning: Beginning) => invoke<Conversation>("begin", { ...beginning }),
  /** Asks an agent that never worked here what it offers. */
  look: (agent: string) => invoke<void>("look", { agent }),
  branches: (folder: string) => invoke<Branches>("branches", { folder }),
  /** Fails with `busy`, or with `changes` if work that is not committed is in the way. */
  switchBranch: (folder: string, name: string, isNew = false) =>
    invoke<void>("switch_branch", { folder, name, new: isNew }),
  /** The branch that a separate copy of each folder would start from, null if there can be none. */
  startingPoints: (folders: string[]) => invoke<(string | null)[]>("starting_points", { folders }),
  unsaved: (id: number) => invoke<Unsaved>("unsaved", { id }),
  mergePlan: (id: number) => invoke<MergePlan[]>("merge_plan", { id }),
  /** All of them, or none. Fails with `moved`, changing nothing, if a plan is no longer true. */
  merge: (id: number, plans: MergePlan[]) =>
    invoke<void>("merge", { id, agreed: plans.map(({ from, to }) => [from, to]) }),
  open: (id: number) => invoke<Opened>("open", { id }),
  send: (id: number, message: Outgoing) => invoke<void>("send", { id, message }),
  /** `at`: when, in milliseconds. null: once the agent has finished. */
  sendLater: (id: number, message: Outgoing, at: number | null) => invoke<void>("send_later", { id, message, at }),
  /** False when it already left. */
  removeLater: (id: number, later: number) => invoke<boolean>("remove_later", { id, later }),
  /** Starts the agent ahead of the first message. */
  wake: (id: number) => invoke<void>("wake", { id }),
  /** The models each agent offered last, null when it is not known. */
  models: () => invoke<Record<string, Setting | null>>("models"),
  set: (id: number, setting: string, value: string) =>
    invoke<void>("set", { id, setting, value }),
  /** null skips the question. */
  reply: (id: number, question: number, answers: Answers | null) =>
    invoke<void>("reply", { id, question, answers }),
  /** Relative to the first folder of the project, with their full path in the others. */
  files: (id: number) => invoke<string[]>("files", { id }),
  /** All that a folder holds, also what Git ignores. `path`: from the first folder, or whole in the others. */
  listFolder: (id: number, path: string) => invoke<FolderEntry[]>("list_folder", { id, path }),
  answer: (id: number, permission: number, choice: string) =>
    invoke<void>("answer", { id, permission, choice }),
  stop: (id: number) => invoke<void>("stop", { id }),
  closeReplies: (id: number) => invoke<void>("close_replies", { id }),
  /** Stops one work of the background, not the conversation. */
  stopWork: (id: number, work: string) => invoke<void>("stop_work", { id, work }),
  workOutput: (id: number, work: string) => invoke<string>("work_output", { id, work }),
  /** Whether the computer must not go to sleep. */
  keepAwake: (on: boolean) => invoke<void>("keep_awake", { on }),
  outcome: (id: number) => invoke<Outcome>("outcome", { id }),
  /** null when the state of the folder is unknown. */
  changes: (id: number, latest: boolean) =>
    invoke<ChangesSince | null>("changes", { id, latest }),
  project: (id: number) => invoke<Project>("project", { id }),
  pulse: (id: number) => invoke<Pulse>("pulse", { id }),
  /** `path`: the ids of the blocks to go through. Fails if one is gone. */
  layer: (id: number, path: string[]) => invoke<Layer>("layer", { id, path }),
  /** Writes a page where the user chose. */
  savePage: (path: string, page: string) => invoke<void>("save_page", { path, page }),
  /** Those of the project of a conversation, the latest first. */
  artifacts: (id: number) => invoke<Artifact[]>("artifacts", { id }),
  /** What the window shows now: a JPEG image, in Base64. */
  pictureWindow: () => invoke<string>("picture_window"),
  /** Keeps what a page looks like: a WebP image, in Base64. */
  pictureArtifact: (id: number, version: number, dark: boolean, picture: string) =>
    invoke<void>("picture_artifact", { id, version, dark, picture }),
  allArtifacts: () => invoke<Filed[]>("all_artifacts"),
  artifactText: (id: number, version: number) => invoke<string>("artifact_text", { id, version }),
  restoreArtifact: (id: number, version: number) =>
    invoke<void>("restore_artifact", { id, version }),
  saveArtifact: (id: number, version: number, path: string) =>
    invoke<void>("save_artifact", { id, version, path }),
  /** `document`: a text as the interface draws it. Without one, the page itself. */
  exportArtifact: (
    id: number,
    version: number,
    path: string,
    wanted: { format: "pdf" | "png"; width: number; dark: boolean; document: string | null },
  ) => invoke<void>("export_artifact", { id, version, path, wanted }),
  /** A picture of what the interface drew. */
  exportDrawing: (path: string, wanted: { format: "png"; width: number; dark: boolean; document: string }) =>
    invoke<void>("export_drawing", { path, wanted }),
  openArtifact: (id: number, version: number) => invoke<void>("open_artifact", { id, version }),
  /** By hand: a new version. */
  writeArtifact: (id: number, content: string) => invoke<void>("write_artifact", { id, content }),
  keepArtifact: (id: number) => invoke<void>("keep_artifact", { id }),
  deleteArtifact: (id: number) => invoke<void>("delete_artifact", { id }),
  diagram: (id: number, seq: number) => invoke<DiagramView>("diagram", { id, seq }),
  /** What changed since that message, whoever did it. */
  changesFrom: (id: number, seq: number) =>
    invoke<ChangesSince | null>("changes_from", { id, seq }),
  createAside: (id: number) => invoke<Conversation>("create_aside", { id }),
  createComparing: (id: number, beside: string, by: ChosenAgent | null, title: string) =>
    invoke<Conversation>("create_comparing", {
      id,
      beside,
      agent: by?.agent ?? null,
      settings: by?.settings ?? {},
      title,
    }),
  /** One that fills the page of the project. `by`: another agent than the one of this conversation. */
  createExplaining: (id: number, by: ChosenAgent | null, title: string) =>
    invoke<Conversation>("create_explaining", { id, agent: by?.agent ?? null, settings: by?.settings ?? {}, title }),
  /** Copies a conversation, whole or up to the message `before`. */
  duplicate: (id: number, before: number | null, title: string) =>
    invoke<Conversation>("duplicate", { id, before, title }),
  /** Goes on with another agent, which gets what was said and done as text. */
  handOver: (id: number, agent: string, settings: Record<string, string>) =>
    invoke<void>("hand_over", { id, agent, settings }),
  /** Removes a message and all that follows, and puts `files` back. */
  rewind: (id: number, seq: number, files: PutBack[]) =>
    invoke<void>("rewind", { id, seq, files }),
  diff: (id: number, folder: string, change: Change) =>
    invoke<FileDiff>("diff", { id, folder, change }),
  /** Returns how to undo this. */
  restore: (id: number, files: PutBack[], redo: boolean) =>
    invoke<PutBack[]>("restore", { id, files, redo }),
  readFile: (id: number, path: string) => invoke<FileView>("read_file", { id, path }),
  /** Returns the new version. Fails with `changed` if the file is not the one
      the text started from: `version`, or null when there was none. */
  writeFile: (id: number, path: string, content: string, version: string | null) =>
    invoke<string>("write_file", { id, path, content, version }),
  /** Opens a video or a sound in the player of the user. */
  openMedia: (id: number, path: string) => invoke<void>("open_media", { id, path }),
  /** The code editors of this computer. */
  editors: () => invoke<{ id: string; name: string }[]>("editors"),
  edit: (id: number, editor: string, path: string, line: number | null) =>
    invoke<void>("edit", { id, editor, path, line }),
  /**
   * `output` receives what it prints, then an empty array once it has ended.
   * `shell`: one of `shells`, or empty for the first one. `id`: 0 before any conversation.
   * `within`: a folder of the project to start in, or empty for the first one.
   */
  openTerminal: (
    id: number,
    within: string,
    shell: string,
    cols: number,
    rows: number,
    output: (bytes: Uint8Array) => void,
  ) => {
    const channel = new Channel<ArrayBuffer>();
    channel.onmessage = (bytes) => output(new Uint8Array(bytes));
    return invoke<number>("open_terminal", { id, within, shell, size: [cols, rows], output: channel });
  },
  /** The terminal of an agent that signs the user in. It ends with it. */
  openSignIn: (agent: string, way: string, cols: number, rows: number, output: (bytes: Uint8Array) => void) => {
    const channel = new Channel<ArrayBuffer>();
    channel.onmessage = (bytes) => output(new Uint8Array(bytes));
    return invoke<number>("open_sign_in", { agent, way, size: [cols, rows], output: channel });
  },
  /** Null: this agent cannot tell. */
  elsewhere: (agent: string, folder: string) => invoke<Elsewhere[] | null>("elsewhere", { agent, folder }),
  takeUp: (agent: string, folder: string, from: Elsewhere) => invoke<Conversation>("take_up", { agent, folder, from }),
  agentLogin: (agent: string) => invoke<Login>("agent_login", { agent }),
  signInAgent: (agent: string, way: string) => invoke<Login>("sign_in_agent", { agent, way }),
  signOutAgent: (agent: string) => invoke<Login>("sign_out_agent", { agent }),
  giveProvider: (agent: string, gift: Gift) => invoke<[Given, Login]>("give_provider", { agent, gift }),
  removeProvider: (agent: string, provider: string) => invoke<Login>("remove_provider", { agent, provider }),
  /** Whether what understands the voice is there, and its size in bytes. */
  dictation: () => invoke<{ ready: boolean; size: number }>("dictation"),
  /** Downloads it. False if the user stopped it. */
  prepareDictation: (onCame: (bytes: number) => void) => {
    const came = new Channel<number>();
    came.onmessage = onCame;
    return invoke<boolean>("prepare_dictation", { came });
  },
  stopDictation: () => invoke<void>("stop_dictation"),
  removeDictation: () => invoke<void>("remove_dictation"),
  /** The words of a sound: 16,000 numbers a second. */
  dictate: (sound: Float32Array) =>
    invoke<string>("dictate", new Uint8Array(sound.buffer, sound.byteOffset, sound.byteLength)),
  writeTerminal: (terminal: number, text: string) =>
    invoke<void>("write_terminal", { terminal, text }),
  shownTerminal: (terminal: number, count: number) =>
    invoke<void>("shown_terminal", { terminal, count }),
  resizeTerminal: (terminal: number, cols: number, rows: number) =>
    invoke<void>("resize_terminal", { terminal, cols, rows }),
  closeTerminal: (terminal: number) => invoke<void>("close_terminal", { terminal }),
  preview: (id: number) => invoke<Preview>("preview", { id }),
  openPreview: (id: number, url: string, inNewTab: boolean) =>
    invoke<void>("open_preview", { id, url, new: inNewTab }),
  showTab: (id: number, tab: number) => invoke<void>("show_tab", { id, tab }),
  closeTab: (id: number, tab: number) => invoke<void>("close_tab", { id, tab }),
  /** Takes back what agents may do on a site. */
  forgetSite: (site: string) => invoke<void>("forget_site", { site }),
  /** Signs out of every site opened in the preview. */
  clearCookies: (id: number) => invoke<void>("clear_cookies", { id }),
  movePreview: (id: number, way: "back" | "forward" | "reload") =>
    invoke<void>("move_preview", { id, way }),
  /** The page is drawn above the interface, there. Null hides it. */
  placePreview: (id: number | null, place: Place | null) =>
    invoke<void>("place_preview", { id, place }),
  startServer: (id: number, name: string, command: string | null) =>
    invoke<void>("start_server", { id, name, command }),
  stopServer: (id: number, name: string) => invoke<void>("stop_server", { id, name }),
  serverLogs: (id: number, name: string) => invoke<string>("server_logs", { id, name }),
  /** `shown`: the agent uses the page. `changed`: ask for its state again. */
  onPreview: (what: "shown" | "changed", work: (id: number) => void) =>
    listen<number>(`preview-${what}`, (event) => work(event.payload)),
  rename: (id: number, title: string) => invoke<void>("rename", { id, title }),
  arrange: (id: number, pinned: boolean, group: string) =>
    invoke<void>("arrange", { id, pinned, group }),
  spent: (since: number) => invoke<Spent[]>("spent", { since }),
  /** What the user allowed for good. */
  allowed: () => invoke<{ folders: string[]; sites: string[] }>("allowed"),
  distrust: (folder: string) => invoke<void>("distrust", { folder }),
  archive: (id: number, archived: boolean) => invoke<void>("archive", { id, archived }),
  /** Fails with `unsaved` if work would be lost, unless `discard`. */
  delete: (id: number, discard: boolean) => invoke<void>("delete", { id, discard }),
  search: (words: string) => invoke<Found[]>("search", { words }),
  /** A Windows notification that opens the conversation when clicked. */
  notify: (id: number, title: string, body: string, sound: boolean) =>
    invoke<void>("notify", { id, title, body, sound }),
  /** The fonts of this computer. `mono`: all its characters have the same width. */
  fonts: () => invoke<{ name: string; mono: boolean }[]>("fonts"),
  /** Programs that can run in a terminal here, the best one first. */
  shells: () => invoke<{ id: string; name: string }[]>("shells"),
  /** Where files that the user gave are on the disk: empty for one that is not there, as a copied picture. */
  pathsOf: async (files: File[]): Promise<string[]> => {
    let stop = () => {};
    try {
      return await new Promise<string[]>((resolve, reject) => {
        listen<string[]>("dropped", ({ payload }) => resolve(payload)).then((unlisten) => {
          stop = unlisten;
          // `dropped.rs` answers. Only a text gets there; Tauri says in the console that it is not for it.
          (window as unknown as WebView).chrome.webview.postMessageWithAdditionalObjects("files", files);
          setTimeout(() => reject("no answer"), 3000);
        }).catch(reject);
      });
    } finally {
      stop();
    }
  },
  onOpenRequest: (open: (id: number) => void) =>
    listen<number>("open-conversation", (event) => open(event.payload)),
};
