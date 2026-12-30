import { after, type Doing, THINKS } from "./doing";
import type { ListOrder } from "./preferences";
import { type Brand, BRANDS, brandOf } from "./brands";
import type { Talking } from "./layout";
import type {
  Agent,
  Change,
  Conversation,
  Diagram,
  Entry,
  FileDiff,
  FolderChanges,
  Later,
  Limit,
  Opened,
  Overview,
  Progress,
  PutBack,
  Setup,
  Status,
  Update,
} from "./api";

export const IDLE: Status = {
  running: false,
  live: false,
  permissions: [],
  questions: [],
  background: [],
};
export const NO_SETUP: Setup = { settings: [], commands: [] };

export const NO_PROGRESS: Progress = { tasks: [], usage: null, next: null, replies: [] };

export interface State {
  overview: Overview | null;
  conversations: Conversation[];
  status: Record<number, Status>;
  setup: Record<number, Setup>;
  progress: Record<number, Progress>;
  /** The messages to send later. */
  later: Record<number, Later[]>;
  /** What the account of each agent has left. */
  limits: Record<string, Limit[]>;
  /** Grows each time an agent tells that something was paid. */
  payments: number;
  /** How many times an agent told what it offers, without a conversation. */
  offers: number;
  /** Conversations that finished while the user looked at another one. */
  unread: number[];
  /** The last entry of what ends an answer: it can come after the agent stopped. */
  ends: Record<number, number>;
  /** Since when each agent works, and at what. */
  work: Record<number, { since: number; doing: Doing }>;
  current: number | null;
  /** null while the current conversation loads. */
  entries: Entry[] | null;
  /** Updates of the current conversation received before it finished loading. */
  queued: Update[];
  /** The question apart that is on the screen, beside the current conversation. */
  aside: View | null;
  /** The conversation beside the current one, or the first page there. */
  second: Second | null;
  /** Where the current one is: the one the user is in. Panels follow it. */
  place: Talking;
}

/** What is said in a conversation that is on the screen. */
interface View<Id = number> {
  id: Id;
  entries: Entry[] | null;
  queued: Update[];
}

type Second = View<number | null>;

export const initialState: State = {
  overview: null,
  conversations: [],
  status: {},
  setup: {},
  progress: {},
  later: {},
  limits: {},
  payments: 0,
  offers: 0,
  unread: [],
  ends: {},
  work: {},
  current: null,
  entries: null,
  queued: [],
  aside: null,
  second: null,
  place: "chat",
};

export type Action =
  | { type: "connected"; overview: Overview }
  | { type: "agents"; agents: Agent[] }
  | { type: "select"; id: number | null }
  /** Opens one beside the current one, and goes there. */
  | { type: "beside"; id: number }
  /** The user goes to the other one. */
  | { type: "swap" }
  /** Leaves one of the two. The other has the whole place. */
  | { type: "leave"; place: Talking }
  /** Nothing of these is left to read. */
  | { type: "read"; ids: number[] }
  /** Of the current conversation. */
  | { type: "aside"; id: number | null }
  | ({ type: "loaded"; id: number } & Opened)
  | { type: "updates"; updates: Update[] };

export function reduce(state: State, action: Action): State {
  switch (action.type) {
    case "connected":
      return {
        ...state,
        overview: action.overview,
        conversations: action.overview.conversations,
        limits: action.overview.limits,
        unread: state.unread.filter((id) => action.overview.conversations.some((item) => item.id === id)),
      };
    case "agents":
      return state.overview ? { ...state, overview: { ...state.overview, agents: action.agents } } : state;
    case "select":
      if (action.id !== null && action.id === state.second?.id) return swap(state);
      return {
        ...state,
        current: action.id,
        entries: null,
        queued: [],
        aside: null,
        unread: state.unread.filter((id) => id !== action.id),
      };
    case "beside": {
      const { current: id, entries, queued } = state;
      if (id === null || id === action.id || action.id === state.second?.id) {
        return reduce(state, { type: "select", id: action.id });
      }
      const place = state.place === "chat" ? "beside" : "chat";
      const next = reduce({ ...state, second: null }, { type: "select", id: action.id });
      return { ...next, second: { id, entries, queued }, place };
    }
    case "read":
      return { ...state, unread: state.unread.filter((id) => !action.ids.includes(id)) };
    case "swap":
      return swap(state);
    case "leave":
      return alone(action.place === state.place ? swap(state) : state);
    case "aside":
      return {
        ...state,
        aside: action.id === null ? null : { id: action.id, entries: null, queued: [] },
        unread: state.unread.filter((id) => id !== action.id),
      };
    case "loaded": {
      const { aside } = state;
      const beside = action.id === aside?.id;
      const second = action.id === state.second?.id;
      if (action.id !== state.current && !beside && !second) return state;
      // It was there already, and kept up to date: what was just read is older.
      if ((beside ? aside! : second ? state.second! : state).entries) return state;
      const view = { entries: action.entries, queued: [] };
      const shown = { id: action.id, ...view };
      const loaded: State = {
        ...state,
        ...(beside ? { aside: shown } : second ? { second: shown } : view),
        status: { ...state.status, [action.id]: action.status },
        setup: { ...state.setup, [action.id]: action.setup },
        progress: { ...state.progress, [action.id]: action.progress },
        later: { ...state.later, [action.id]: action.later },
      };
      return (beside ? aside! : second ? state.second! : state).queued.reduce(apply, loaded);
    }
    case "updates":
      return action.updates.reduce(apply, state);
  }
}

/** The user goes to the other conversation. Each stays in its place. */
function swap(state: State): State {
  const { second, current, entries, queued } = state;
  if (!second) return state;
  return {
    ...state,
    current: second.id,
    entries: second.entries,
    queued: second.queued,
    second: { id: current, entries, queued },
    place: state.place === "chat" ? "beside" : "chat",
    aside: null,
  };
}

const alone = (state: State): State => ({ ...state, second: null, place: "chat" });

function apply(before: State, update: Update): State {
  const state = follow(before, update);
  if (update.type === "conversation") {
    const others = state.conversations.filter((item) => item.id !== update.value.id);
    const conversations = [update.value, ...others].sort((a, b) => b.updatedAt - a.updatedAt);
    return { ...state, conversations };
  }
  if (update.type === "spent") return { ...state, payments: state.payments + 1 };
  if (update.type === "offered") return { ...state, offers: state.offers + 1 };
  // `logins.ts` has it.
  if (update.type === "login") return state;
  if (update.type === "limits") {
    return { ...state, limits: { ...state.limits, [update.agent]: update.limits } };
  }
  if (update.type === "deleted") {
    const conversations = state.conversations.filter((item) => item.id !== update.conversation);
    const aside = state.aside?.id === update.conversation ? null : state.aside;
    const left = { ...state, conversations, aside };
    if (update.conversation === state.second?.id) return alone(left);
    if (update.conversation !== state.current) return left;
    if (state.second) return alone(swap(left));
    return { ...left, current: null, entries: null, queued: [], aside: null };
  }
  const next = withLatest(state, update);
  if (update.conversation === state.current) {
    const { entries, queued } = read({ id: state.current, entries: state.entries, queued: state.queued }, update);
    return entries === state.entries && queued === state.queued ? next : { ...next, entries, queued };
  }
  if (state.second && update.conversation === state.second.id) {
    const second = read(state.second, update);
    return second === state.second ? next : { ...next, second };
  }
  if (update.conversation !== state.aside?.id) return next;
  const aside = read(state.aside, update);
  return aside === state.aside ? next : { ...next, aside };
}

/** Applies an update to what is said in its conversation. */
function read<Id>(view: View<Id>, update: Update): View<Id> {
  const { entries } = view;
  if (entries === null) return { ...view, queued: [...view.queued, update] };
  if (update.type === "rewound") {
    return { ...view, entries: entries.filter((entry) => entry.seq < update.seq) };
  }
  if (update.type === "entry") {
    const index = entries.findLastIndex((entry) => entry.seq === update.entry.seq);
    return {
      ...view,
      entries: index < 0 ? [...entries, update.entry] : entries.with(index, update.entry),
    };
  }
  if (update.type !== "append") return view;
  const index = entries.findLastIndex((entry) => entry.seq === update.seq);
  const entry = entries[index];
  // A different length means the loaded text already holds this piece.
  if (!entry || entry.text.length !== update.offset) return view;
  return { ...view, entries: entries.with(index, { ...entry, text: entry.text + update.text }) };
}

/** What every agent does, even in the conversations that are not on the screen. */
function follow(state: State, update: Update): State {
  if (update.type === "status") {
    const starts = isWorking(update.status) && !isWorking(state.status[update.conversation] ?? IDLE);
    if (!starts) return state;
    return { ...state, work: { ...state.work, [update.conversation]: { since: Date.now(), doing: THINKS } } };
  }
  if (update.type === "entry" && ["notice", "changes"].includes(update.entry.kind)) {
    return { ...state, ends: { ...state.ends, [update.conversation]: update.entry.seq } };
  }
  const work = update.type === "entry" && state.work[update.conversation];
  if (!work) return state;
  const doing = after(work.doing, update.entry);
  return doing === work.doing ? state : { ...state, work: { ...state.work, [update.conversation]: { ...work, doing } } };
}

/** Applies updates that replace a whole value. */
function withLatest(state: State, update: Update): State {
  if (update.type === "status") {
    const id = update.conversation;
    const before = state.status[id];
    const finished = before && isWorking(before) && !isWorking(update.status);
    return {
      ...state,
      status: { ...state.status, [id]: update.status },
      unread:
        finished && ![state.current, state.aside?.id, state.second?.id].includes(id) && !state.unread.includes(id)
          ? [...state.unread, id]
          : state.unread,
    };
  }
  if (update.type === "setup") {
    return { ...state, setup: { ...state.setup, [update.conversation]: update.setup } };
  }
  if (update.type === "progress") {
    return { ...state, progress: { ...state.progress, [update.conversation]: update.progress } };
  }
  if (update.type === "later") {
    return { ...state, later: { ...state.later, [update.conversation]: update.messages } };
  }
  return state;
}

export function isAsking(status: Status): boolean {
  return status.permissions.length > 0 || status.questions.length > 0;
}

/** An agent works, in the conversation or beside it. Commands left running,
    such as a server, do not count. */
export function isWorking(status: Status): boolean {
  return (
    status.running ||
    status.background.some((work) => work.kind === "agent" && work.state === "running")
  );
}

/** Why the user should come back, if anything changed for them. */
export function newsOf(before: Status, now: Status): "asking" | "finished" | "failed" | null {
  if (isAsking(now)) return isAsking(before) ? null : "asking";
  if (!isWorking(before) || isWorking(now)) return null;
  return now.live ? "finished" : "failed";
}

/** The project of a conversation, even when it works in a separate copy. */
export const projectOf = (item: Conversation) => item.copy?.project ?? item.folder;
/** Where it is in the lists: with its project, or with all those that have none. */
export const NO_PROJECT = "";
export const placeOf = (item: Conversation) => (item.loose ? NO_PROJECT : projectOf(item));

/** Those that the agent of a conversation may write to, once the user allows it. It has another way for those opened from it. */
export const reachable = (conversations: Conversation[], id: number) =>
  conversations.filter(
    (item) => item.id !== id && !item.aside && !item.archived && !isBlank(item) && !(item.child && item.origin === id),
  );

/** Those opened from a conversation for a task of their own, that are not put away. */
export const childrenOf = (conversations: Conversation[], id: number) =>
  conversations.filter((item) => item.child && item.origin === id && !item.archived);

interface Families {
  heads: Conversation[];
  /** What was made from each of them: its questions apart, and its copies. */
  under: Map<number, Conversation[]>;
}

/** One level only: what was made from a copy is beside it. A copy that the user puts
    elsewhere is on its own. */
export function families(conversations: Conversation[]): Families {
  const known = new Map(conversations.map((item) => [item.id, item]));
  const headOf = (item: Conversation): Conversation => {
    const origin = item.origin === null ? undefined : known.get(item.origin);
    if (!origin) return item;
    const together =
      !item.pinned && item.archived === origin.archived && (!item.group || item.group === origin.group);
    return item.aside || together ? headOf(origin) : item;
  };
  const heads: Conversation[] = [];
  const under: Families["under"] = new Map();
  for (const item of conversations) {
    const head = headOf(item);
    if (head === item) heads.push(item);
    else under.set(head.id, [...(under.get(head.id) ?? []), item]);
  }
  return { heads, under };
}

/** How long ago, for a list by date. */
type Age = "today" | "yesterday" | "week" | "month" | "older";
export type Section = {
  items: Conversation[];
} & (
  | { kind: "pinned" | "all" | "loose"; name: "" }
  /** The group or the folder. */
  | { kind: "group" | "project"; name: string }
  | { kind: "date"; name: Age }
);

function ageOf(time: number, now: number): Age {
  const midnight = (back: number) => {
    const day = new Date(now);
    return new Date(day.getFullYear(), day.getMonth(), day.getDate() - back).getTime();
  };
  if (time >= midnight(0)) return "today";
  if (time >= midnight(1)) return "yesterday";
  if (time >= midnight(7)) return "week";
  return time >= midnight(30) ? "month" : "older";
}

/** The list as it is shown: pinned, then the user's groups, then the rest as they want it. */
export function sections(conversations: Conversation[], order: ListOrder, now = Date.now()): Section[] {
  const pinned = conversations.filter((item) => item.pinned);
  const groups = new Map<string, Conversation[]>();
  const rest: Conversation[] = [];
  for (const item of conversations) {
    if (item.pinned) continue;
    if (item.group) groups.set(item.group, [...(groups.get(item.group) ?? []), item]);
    else rest.push(item);
  }
  const named = [...groups].sort(([a], [b]) => a.localeCompare(b));
  return [
    ...(pinned.length > 0 ? [{ kind: "pinned" as const, name: "" as const, items: pinned }] : []),
    ...named.map(([name, items]) => ({ kind: "group" as const, name, items })),
    ...arranged(rest, order, now),
  ];
}

function arranged(rest: Conversation[], { by, sort }: ListOrder, now: number): Section[] {
  const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
  if (by === "project") {
    const projects = byFolder(rest).map((items): Section => {
      const name = placeOf(items[0]!);
      return name === NO_PROJECT ? { kind: "loose", name, items } : { kind: "project", name, items };
    });
    if (sort === "name") {
      const last = ({ kind }: Section) => Number(kind === "loose");
      projects.sort((a, b) => last(a) - last(b) || byName(baseName(a.name), baseName(b.name)));
    }
    return projects;
  }
  // The blank ones only keep their project in the list.
  const written = rest.filter((item) => !isBlank(item));
  if (by === "none") {
    if (sort === "name") written.sort((a, b) => byName(a.title, b.title));
    return written.length > 0 ? [{ kind: "all", name: "", items: written }] : [];
  }
  const ages = new Map<Age, Conversation[]>();
  for (const item of written) {
    const age = ageOf(item.updatedAt, now);
    ages.set(age, [...(ages.get(age) ?? []), item]);
  }
  return [...ages].map(([name, items]) => ({ kind: "date", name, items }));
}

/** Nobody wrote in it: it only keeps a new project in the list, and the first page is shown for it. */
export const isBlank = (item: Conversation) => item.empty && !item.copy && !item.aside && !item.child;

/** Without the blank ones, unless they have a project with nothing else. */
export function worthShowing(conversations: Conversation[]): Conversation[] {
  const key = (item: Conversation) => projectOf(item).toLowerCase();
  const begun = new Set(
    conversations.filter((item) => !isBlank(item) && !item.aside && !item.archived).map(key),
  );
  return conversations.filter((item) => !isBlank(item) || item.archived || (!item.loose && !begun.has(key(item))));
}

/** Conversations by project, the most recent first. Those without one are together. */
export function byFolder(conversations: Conversation[]): Conversation[][] {
  const groups = new Map<string, Conversation[]>();
  for (const item of conversations) {
    const key = placeOf(item).toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.values()];
}

export interface ChangedFile {
  path: string;
  edits: FileDiff[];
}

/** Files edited by completed actions, latest first. */
export function changedFiles(entries: Entry[]): ChangedFile[] {
  const files = new Map<string, ChangedFile>();
  for (const { tool } of entries) {
    if (tool?.status !== "completed") continue;
    for (const diff of tool.diffs) {
      const key = diff.path.toLowerCase();
      const edits = files.get(key)?.edits ?? [];
      files.delete(key);
      files.set(key, { path: diff.path, edits: [...edits, diff] });
    }
  }
  return [...files.values()].reverse();
}

export function relative(path: string, folder: string): string {
  const root = folder.replace(/[\\/]+$/, "");
  const same = (text: string) => text.replaceAll("/", "\\").toLowerCase();
  const inside = same(path).startsWith(`${same(root)}\\`);
  return inside ? path.slice(root.length + 1) : path;
}

/** To put files of a folder back as they were: all those that changed, or only some. */
export const putBack = (part: FolderChanges, files: Change[] = part.files): PutBack => ({
  folder: part.folder,
  target: part.from,
  seen: part.to,
  paths: files.map(({ path }) => path),
});

/** How many files changed in each block of the page of the project, by its id. */
export function blocksOf(diagram: Diagram, { files, zones }: Changed): Map<string, number> {
  const counts = new Map<string, number>();
  for (const zone of zones) {
    for (const index of zone.changes) {
      const path = files[index]?.path;
      if (!path) continue;
      // Inside a block, others stand for files.
      const near = diagram.blocks.filter(
        ({ parts }) => parts?.includes(zone.path) || parts?.includes(path),
      );
      // Several blocks may share a part: the change is for those that name the file.
      const exact = diagram.blocks.filter((block) => block.sources.some((s) => s.path === path));
      for (const { id } of exact.length > 0 ? exact : near) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
  }
  return counts;
}

/** What the user wrote, the last first. */
export const sentIn = (entries: Entry[] | null): string[] =>
  (entries ?? []).flatMap(({ kind, code, text }) => (kind === "user" && !code ? [text] : [])).reverse();

/** A path for the user: a file of another folder of the project begins with its name. */
export function shown(path: string, folders: string[]): string {
  for (const folder of folders) {
    const rest = relative(path, folder);
    if (rest !== path) return `${baseName(folder)}/${rest.replaceAll("\\", "/")}`;
  }
  return path;
}

/** The same for the text of an action, which may name several files. */
export const shorten = (text: string, folders: string[]): string =>
  folders.reduce((short, folder) => {
    const exact = folder.replace(/[.*+?^${}()|[\]\\/]/g, (letter) =>
      letter === "\\" || letter === "/" ? "[\\\\/]" : `\\${letter}`,
    );
    return short.replace(new RegExp(`${exact}(?=[\\\\/])`, "gi"), () => baseName(folder));
  }, text);

/** Who works in a conversation: its agent, and the maker of its model when it is another one that is known. */
export function brandsIn(state: State, item: Conversation): { agent: Brand | null; model: Brand | null } {
  const chosen = state.setup[item.id]?.settings.find(({ category }) => category === "model")?.value;
  const model = brandOf(chosen ?? item.model);
  const agent = agentBrand(state.overview?.agents.find(({ id }) => id === item.agent));
  return { agent, model: model === agent ? null : model };
}

/** Those the user wants to use. */
export const inUse = (agents: Agent[] = []) => agents.filter(({ on }) => on);

/** The one to begin with, where nothing tells another: the last one that the user worked with. */
export function usualAgent(state: State): Agent | undefined {
  const agents = inUse(state.overview?.agents);
  const mine = state.conversations.filter(({ aside, child }) => !aside && !child);
  const latest = mine.sort((a, b) => b.updatedAt - a.updatedAt).find((it) => agents.some(({ id }) => id === it.agent));
  return agents.find(({ id }) => id === latest?.agent) ?? agents[0];
}

/** The mark of an agent whose models all have the same maker. */
export function agentBrand(agent: Pick<Agent, "brand"> | undefined): Brand | null {
  return agent?.brand && agent.brand in BRANDS ? (agent.brand as Brand) : null;
}

/** The beginning of a message, without its Markdown. */
export function summary(text: string): string {
  const plain = text
    .replace(/```[^]*?(```|$)/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*([#>]+|[-*+]|\d+\.|\|)\s/gm, "")
    .replace(/[*`|]+|__/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > 200 ? `${plain.slice(0, 200)}…` : plain;
}

/** Where a file of a conversation is served: a page with its parts, or a video or a sound. */
export const address = (kind: "page" | "media", id: number, path: string, version = "") =>
  `http://artifact.localhost/${kind}/${id}/${path.split("/").map(encodeURIComponent).join("/")}?${version}`;

export function baseName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;
}

/** Puts consecutive agent steps together, and leaves messages on their own.
    `apart` also leaves thoughts on their own. */
export function group(entries: Entry[], apart = false): (Entry | Entry[])[] {
  const groups: (Entry | Entry[])[] = [];
  for (const entry of entries) {
    const last = groups.at(-1);
    const step = entry.kind === "tool" || (entry.kind === "thought" && !apart);
    if (!step) groups.push(entry);
    else if (Array.isArray(last)) last.push(entry);
    else groups.push([entry]);
  }
  return groups;
}

/** What the agent answers to: a message of the user, or what came out of another conversation. */
export const isTurn = ({ kind, code }: Entry) => kind === "user" || (kind === "child" && code === "turn");

/** Where the last `count` messages of the user begin, among those before `seq`. */
export function pageBefore(entries: Entry[], count: number, seq = Infinity): number {
  let left = count;
  const first = entries.findLast((entry) => entry.seq < seq && entry.kind === "user" && --left === 0);
  return first?.seq ?? entries[0]?.seq ?? 0;
}

/** The agent failed, or its account has nothing left: another one could go on. */
export const couldNotGoOn = (entry: Entry | undefined) =>
  entry?.kind === "notice" && ["quota", "failed", "signed_out", "agent_error"].includes(entry.code ?? "");

/** When an account can be used again, in milliseconds: a minute after the limit that was reached
    starts again. null when the agent did not tell. */
export function againAt(limits: Limit[], now = Date.now()): number | null {
  const pools = new Map<string | null, number>();
  for (const { pool, percent, status, resetsAt } of limits) {
    const at = resetsAt ? Date.parse(resetsAt) : NaN;
    if (!(at > now) || (status !== "exceeded" && (percent ?? 0) < 100)) continue;
    // All the limits of a pool must start again. Another pool may be for a model that is not used.
    pools.set(pool, Math.max(at, pools.get(pool) ?? 0));
  }
  return pools.size > 0 ? Math.min(...pools.values()) + 60_000 : null;
}

/** The changes of all the folders, named as the page of the project names its
    files: from the first folder, or with the whole path. */
export type Changed = Pick<FolderChanges, "files" | "zones">;
export function together(folders: FolderChanges[], first: string): Changed {
  const files: Change[] = [];
  const zones: FolderChanges["zones"] = [];
  for (const part of folders) {
    const root = part.folder === first ? "" : part.folder.replaceAll("\\", "/");
    const name = (path: string) => [root, path].filter(Boolean).join("/");
    const before = files.length;
    files.push(...part.files.map((file) => ({ ...file, path: name(file.path) })));
    zones.push(
      ...part.zones.map((zone) => ({
        ...zone,
        path: name(zone.path),
        changes: zone.changes.map((place) => place + before),
      })),
    );
  }
  return { files, zones };
}

/** The end of the path that leads to a project: enough to tell two of the same name apart. */
export const pathTo = (project: string) => {
  const above = project.split(/[\\/]/).slice(0, -1);
  return above.length > 3 ? ["…", ...above.slice(-2)].join("\\") : above.join("\\");
};
