import { getName } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { lazy, Suspense, useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { pageAsked } from "./understand";
import { type Beginning, api, type Artifact, type ChosenAgent, type Conversation, type Entry, type Outgoing, type Shown, type Update } from "./api";
import { AddProject, FromAddress } from "./AddProject";
import { Archives } from "./Archives";
import { AsidePanel } from "./Aside";
import { asQuote } from "./Reply";
import { Changes, type Since, useChanges } from "./Changes";
import { ErrorBar } from "./ErrorBar";
import type { Quote } from "./Composer";
import { fenced, mention } from "./complete";
import { ArchiveSeveral, ConfirmDelete, Dialog, GoBack, Merge, Regroup, useDialogs } from "./Dialogs";
import { ArtifactPanel } from "./ArtifactPanel";
import { shown } from "./Artifacts";
import { Elsewhere } from "./Elsewhere";
import { Dock, type DockHandle, type Menu, type Seen } from "./Dock";
import { DiagramPanel } from "./Diagram";
import { draftOf, HOME, setDraft } from "./drafts";
import { APART, focusField, HERE } from "./focus";
import { type Entry as Choice, Finder } from "./Finder";
import { Home } from "./Home";
import { FilePanel, OpenFile } from "./FilePanel";
import { OtherFolders } from "./Folders";
import {
  Dots,
  Apart,
  Archive,
  Close,
  commandIcon,
  Chevron,
  Project as ProjectIcon,
  Go,
  Home as HomeIcon,
  Library as Books,
  pageIcon,
  panelIcon,
  Pencil,
  Talk as TalkIcon,
  Unarchive,
  Understand,
  Folder,
  Online,
} from "./icons";
import { BUTTONS, type Movable, type Panel, PANELS, readLayout, type Talking } from "./layout";
import { unpack } from "./pasted";
import { PanelButton, PanelMenu } from "./Panels";
import type { FileLink } from "./links";
import { Library } from "./Library";
import { Logo } from "./Logo";
import { watchUpdates } from "./updates";
import { preferences, setPreferences, subscribe, VIEWS } from "./preferences";
import { Handover } from "./Handover";
import { type Page, PAGES, PreferencesDialog } from "./PreferencesDialog";
import { PreviewPanel } from "./PreviewPanel";
import type { Seek } from "./Seek";
import { commandFor, type Command, shortcut, shortcuts } from "./shortcuts";
import { Pair } from "./Mark";
import { type PageOf, Sidebar } from "./Sidebar";
import { type TalkActions, TalkMenu } from "./TalkMenu";
import {
  agentBrand,
  baseName,
  childrenOf,
  changedFiles,
  couldNotGoOn,
  families,
  IDLE,
  inUse,
  usualAgent,
  initialState,
  isAsking,
  isBlank,
  isWorking,
  newsOf,
  NO_PROGRESS,
  NO_PROJECT,
  NO_SETUP,
  pathTo,
  placeOf,
  projectOf,
  reduce,
  sections,
  together,
  worthShowing,
} from "./state";
import { NO_TABS, show as showTab, type Tabs } from "./tabs";
import { keep } from "./storage";
import { THINKS, WAITS } from "./doing";
import { t } from "./strings";
import { placeName } from "./ProjectName";
import { useProjectColours } from "./projectColour";
import { ProjectPanel } from "./ProjectPanel";
import { learnLogins } from "./logins";
import { Chooser } from "./Settings";
import { Talk } from "./Talk";
import { Title } from "./Title";
import { Trust } from "./Trust";
import { WindowButtons } from "./WindowButtons";
import { zoom } from "./zoom";

// Heavy, and not always used.
const TerminalPanel = lazy(() => import("./TerminalPanel"));

const LAYOUT = "layouts";
const UNREAD_TALKS = "unread";
/** Below, the list, the conversation and a panel do not fit beside each other. */
const isNarrow = () => innerWidth < 1100;
const onResize = (listener: () => void) => {
  window.addEventListener("resize", listener);
  return () => window.removeEventListener("resize", listener);
};
interface Explaining {
  /** The conversation that explains. */
  id: number;
  /** The page, or the inside of a block. */
  path: string[];
  /** What was picked on the first page, as JSON. */
  picked: string;
  at: number;
  /** `over` stays, whatever is asked to it later. */
  step: "sent" | "begun" | "over";
}
/** How long the news of the core can take to come, in milliseconds. */
const BEGINS = 500;
const NOTHING: Seen = { open: [], shown: [], large: null, pageHidden: false };

export function App() {
  const [state, dispatch] = useReducer(reduce, initialState, (first) => ({
    ...first,
    unread: readIds(localStorage.getItem(UNREAD_TALKS)),
  }));
  useEffect(() => keep(UNREAD_TALKS, state.unread), [state.unread]);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  /** The project whose conversations with the agents are looked for outside Semper. */
  const [elsewhere, setElsewhere] = useState<string | null>(null);
  const [toTrust, setToTrust] = useState<string | null>(null);
  const [layout] = useState(() => readLayout(localStorage.getItem(LAYOUT)));
  const dock = useRef<DockHandle>(null);
  const [seen, setSeen] = useState(NOTHING);
  const [moving, setMoving] = useState(false);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [choosing, setChoosing] = useState(false);
  /** The files on the screen, by conversation. */
  const [tabs, setTabs] = useState<Record<number, Tabs>>({});
  /** Changes when the user wants to search a file. */
  const [look, setLook] = useState(0);
  /** The entry of the diagram to show. */
  const [drawn, setDrawn] = useState<number | null>(null);
  const narrow = useSyncExternalStore(onResize, isNarrow);
  /** Words to find in the conversation. */
  const [seek, setSeek] = useState<Seek | null>(null);
  /** The user wants the list, even in a small window. */
  const [listAsked, setListAsked] = useState(false);
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  /** The one to show. `version` is null for the latest. */
  const [artifact, setArtifact] = useState<{ id: number; version: number | null } | null>(null);
  const [since, setSince] = useState<Since>("start");
  /** The file to show among the changes, once they are there. */
  const [sought, setSought] = useState<{ id: number | undefined; path: string } | null>(null);
  /** The user has just asked for the terminal. */
  const askedTerminal = useRef(false);
  /** The conversation whose preview the user closed while the agent worked. */
  const dismissed = useRef<number | null>(null);
  const quotes = {
    chat: useRef<Quote>(() => {}),
    beside: useRef<Quote>(() => {}),
  };
  /** To the conversation the user is in. */
  const quote = useMemo(
    () => ({
      get current() {
        return quotes[latest.current.place].current;
      },
    }),
    [],
  );
  const quoteApart = useRef<Quote>(() => {});
  const wordsApart = useRef<string | null>(null);
  /** A page in the place of a conversation. Without one: home. */
  const [page, setPage] = useState<PageOf | null>(null);
  const [renaming, setRenaming] = useState(false);
  const dialogs = useDialogs();
  const [toDelete, setToDelete] = useState<Conversation | null>(null);
  /** Those opened from a conversation, and itself with `whole`. */
  const [toArchive, setToArchive] = useState<{ from: Conversation; whole: boolean } | null>(null);
  const [toMerge, setToMerge] = useState<Conversation | null>(null);
  const [toRewind, setToRewind] = useState<Entry | null>(null);
  const [duplicating, setDuplicating] = useState(false);
  const [toGroup, setToGroup] = useState<Conversation | null>(null);
  const [showSettings, setShowSettings] = useState<Page | "add agent" | null>(null);
  const [finding, setFinding] = useState(false);
  const [switching, setSwitching] = useState(false);
  /** A folder to add to a project, once the user trusts it. */
  const [toAdd, setToAdd] = useState<{ project: string; folder: string } | null>(null);
  /** The last page or block that an agent was asked to explain, for each project. */
  const [explaining, setExplaining] = useState<Record<string, Explaining>>({});
  const beginning = useRef(new Set<string>());
  /** The one picked on the first page. */
  const [chosenAgent, setChosenAgent] = useState<ChosenAgent | null>(null);
  const [adding, setAdding] = useState(false);
  /** Another project than the one of a conversation, that its page shows beside it: by the conversation that knows it. */
  const [viewed, setViewed] = useState<Record<number, number>>({});
  /** The same for the files, once one of them was opened from that page. */
  const [filesOf, setFilesOf] = useState<Record<number, number>>({});
  /** Brought to be seen on that page: from an address, or a folder that must be trusted first. */
  const [bringing, setBringing] = useState<"address" | { trust: string } | null>(null);
  /** Conversations the user is closing: their end is no news. */
  const closing = useRef(new Set<number>());
  /** Written at home for a project that the user must trust first. */
  const held = useRef<{ beginning: Beginning; message: Outgoing } | null>(null);
  /** The project to write to, on the first page. */
  const [wanted, setWanted] = useState<string | null>(null);

  /** False if it failed: the user is told. */
  const attempt = async (work: () => Promise<unknown>) => {
    try {
      setError(null);
      await work();
      return true;
    } catch (problem) {
      fail(String(problem));
      return false;
    }
  };
  const fail = (problem: string | null) => {
    if (problem === "untrusted") {
      if (conversation) setToTrust(projectOf(conversation));
      return;
    }
    setError(problem === null ? null : t.agentProblem(problem));
  };

  useEffect(() => {
    // Group streamed updates so that the page renders at most once per frame.
    let waiting: Update[] = [];
    const flush = () => {
      const updates = waiting;
      waiting = [];
      dispatch({ type: "updates", updates });
    };
    void getName().then(setName);
    void attempt(async () => {
      const overview = await api.connect((update) => {
        if (update.type === "login") return learnLogins({ [update.agent]: update.login });
        if (waiting.push(update) === 1) setTimeout(flush, 16);
      });
      learnLogins(overview.logins);
      dispatch({ type: "connected", overview });
    });
  }, []);

  useProjectColours(state.conversations);
  const ready = inUse(state.overview?.agents);
  // What a new agent offers is known before it is used. It may not be installed yet.
  const names = ready.map(({ id }) => id).join("|");
  useEffect(() => {
    for (const { id } of ready) api.look(id).catch(console.warn);
  }, [names]);

  useEffect(watchUpdates, []);

  /** The latest reading of each: an earlier one that ends after it is older. */
  const loads = useRef(new Map<number, object>());
  const load = (id: number) =>
    void attempt(async () => {
      const mine = {};
      loads.current.set(id, mine);
      const opened = await api.open(id);
      if (loads.current.get(id) === mine) dispatch({ type: "loaded", id, ...opened });
    });

  const select = (id: number | null) => {
    const item = state.conversations.find((other) => other.id === id);
    if (item?.aside && item.origin !== null) {
      // It is read beside the conversation it is about.
      if (item.origin !== state.current) flushSync(() => select(item.origin));
      return showAside(item.id);
    }
    dispatch({ type: "select", id });
    leaveAll();
    if (id !== null) load(id);
  };
  /** What was on the screen for the conversation the user leaves. */
  const leaveAll = () => {
    setError(null);
    setPage(null);
    setToMerge(null);
    setToTrust(null);
    held.current = null;
    setRenaming(false);
    setToRewind(null);
    setSwitching(false);
    setDrawn(null);
    setArtifact(null);
    setListAsked(false);
    setSeek(null);
  };
  /** Goes to the other of the two conversations on the screen. */
  const goTo = (place: Talking) => {
    if (!state.second || place === state.place) return;
    dispatch({ type: "swap" });
    leaveAll();
  };
  const leave = (place: Talking) => {
    if (!state.second) return;
    dispatch({ type: "leave", place });
    if (place !== state.place) return;
    leaveAll();
  };
  const openBeside = (id: number) => {
    dispatch({ type: "beside", id });
    leaveAll();
    load(id);
    // Its place may only appear now.
    requestAnimationFrame(() => requestAnimationFrame(() => focusSoon(`${HERE} .composer textarea`)));
  };

  const goToPage = (next: PageOf | null) => {
    select(null);
    setPage(next);
    if (!next) focusSoon(`${HERE} .home .composer textarea`);
  };

  /** Without an id: a new question. */
  const openAside = (id: number | null) => {
    dispatch({ type: "aside", id });
    if (id !== null) load(id);
  };
  const showAside = (id: number | null) => {
    openAside(id);
    latest.current.openPanel("aside");
  };
  /** Goes on with the question that is on the screen, if there is one. */
  const askAbout = useCallback((words: string) => {
    wordsApart.current = asQuote(words);
    latest.current.openPanel("aside");
    // Already there, it has nothing to notice.
    requestAnimationFrame(() => {
      const waiting = wordsApart.current;
      if (!waiting || !document.querySelector(".aside-panel")) return;
      wordsApart.current = null;
      quoteApart.current(waiting);
    });
  }, []);

  const create = async (folder: string, chosen?: string) => {
    const agent = chosen ?? usualAgent(state)?.id;
    if (!agent) throw t.noAgent;
    const value = await api.create(folder, agent);
    dispatch({ type: "updates", updates: [{ type: "conversation", value }] });
    return value;
  };
  const show = (value: Conversation) => {
    dispatch({ type: "updates", updates: [{ type: "conversation", value }] });
    select(value.id);
  };
  /** Where the user is now. What takes a while does not bring them back from elsewhere. */
  const idNow = () => latest.current.id;
  const duplicate = (from: Conversation) =>
    attempt(async () => {
      setDuplicating(true);
      try {
        show(await api.duplicate(from.id, null, t.copyOf(from.title || t.newConversation)));
      } catch (reason) {
        throw t.branchProblem(String(reason));
      } finally {
        setDuplicating(false);
      }
    });

  /** Where every conversation begins, for this project. */
  const goHome = (project: string | null) => {
    setWanted(project);
    goToPage(null);
  };
  /** Shows a project. A new one stays in the list, with nothing said in it. */
  const bring = (folder: string) =>
    attempt(async () => {
      const key = (path: string) => path.replaceAll("\\", "/").toLowerCase();
      const known = state.conversations.find(
        (item) => !item.archived && !item.aside && key(projectOf(item)) === key(folder),
      );
      // The user brings the folder of a conversation without a project: it is one now.
      if (known?.loose) await api.makeProject(known.id);
      if (known) return goHome(projectOf(known));
      if (!usualAgent(state)) throw t.noAgent;
      if (!(await api.canOpen(folder))) {
        select(null);
        return setToTrust(folder);
      }
      select((await create(folder)).id);
      focusSoon(`${HERE} .home .composer textarea`);
    });

  /** The agent of the conversation to come, that starts while the user writes. */
  const warm = useRef<{ key: string; made: Promise<Conversation | null> } | null>(null);
  const makeReady = (beginning: Beginning) => {
    const { folder } = beginning;
    // Its folder takes its name from the message.
    if (folder === NO_PROJECT) return;
    const key = JSON.stringify(beginning);
    if (warm.current?.key === key) return;
    const before = warm.current?.made;
    const make = async () => {
      // One at a time: they use the same conversation.
      await before;
      if (!(await api.canOpen(folder))) return null;
      const value = await api.begin(beginning);
      await api.wake(value.id);
      return value;
    };
    // What went wrong is told when the message is sent.
    warm.current = { key, made: make().catch(() => null) };
  };

  /** From home: the conversation begins with its first message. */
  const begin = async (beginning: Beginning, message: Outgoing) => {
    const { apart } = beginning;
    const from = idNow();
    const loose = beginning.folder === NO_PROJECT;
    const folder = loose ? await api.looseFolder(message.text) : beginning.folder;
    if (!(await api.canOpen(folder))) {
      held.current = { beginning, message };
      setToTrust(folder);
      throw "untrusted";
    }
    const made = await warm.current?.made;
    const ready = warm.current?.key === JSON.stringify(beginning) ? made : null;
    warm.current = null;
    const value = ready ?? (await api.begin({ ...beginning, folder }));
    dispatch({ type: "updates", updates: [{ type: "conversation", value }] });
    try {
      await api.send(value.id, message);
    } catch (problem) {
      // Its separate copy, or its folder, would stay for nothing.
      if (apart || loose) await api.delete(value.id, false);
      throw problem;
    }
    if (idNow() !== from) return;
    setWanted(null);
    select(value.id);
  };

  const pick = () =>
    attempt(async () => {
      const folder = await openDialog({ directory: true, title: t.chooseFolder });
      if (folder) await bring(folder);
    });

  const addTo = async (project: string, folder: string) => {
    try {
      await api.addFolder(project, folder);
    } catch (reason) {
      if (reason === "untrusted") return setToAdd({ project, folder });
      throw reason === "overlap" ? t.folderOverlap : reason;
    }
    focusField();
  };
  const addFolder = (project: string) =>
    attempt(async () => {
      const folder = await openDialog({ directory: true, title: t.addFolder });
      if (folder) await addTo(project, folder);
    });
  const removeFolder = (project: string, folder: string) =>
    attempt(() => api.removeFolder(project, folder));

  /** Shows a project on the page of the conversation, that stays where it is. */
  const view = (folder: string) =>
    attempt(async () => {
      setBringing(null);
      const here = latest.current.id;
      if (here === null) return;
      const key = (path: string) => path.replaceAll("\\", "/").toLowerCase();
      const of = state.conversations.filter((item) => !item.aside && !item.loose && key(projectOf(item)) === key(folder));
      const own = of.find(({ id }) => id === here);
      // One in the folder itself, and not in a copy of it.
      const known = own ?? of.find(({ copy }) => !copy) ?? of[0];
      if (!(await api.canOpen(folder))) return setBringing({ trust: folder });
      const { id } = known ?? (await create(folder));
      setViewed(({ [here]: _, ...all }) => (id === here ? all : { ...all, [here]: id }));
    });
  const pickToView = () =>
    attempt(async () => {
      const folder = await openDialog({ directory: true, title: t.chooseFolder });
      if (folder) await view(folder);
    });

  const added = async (folder: string) => {
    setAdding(false);
    await bring(folder);
  };

  /** The page of the project, in the place of the conversation. */
  const openPage = () => {
    latest.current.openPanel("project");
    dock.current?.enlarge("project", true);
  };
  /** Any conversation of the project knows its page. */
  const understand = (of: Conversation) => {
    // The panels follow the conversation that is shown.
    const here = conversation && projectOf(conversation) === projectOf(of);
    if (!here) flushSync(() => select(of.id));
    else setViewed(({ [conversation.id]: _, ...all }) => all);
    openPage();
  };
  /** Apart from the work, and only to read: what it reads would only fill that conversation. */
  const explain = (from: Conversation, path: string[], title: string) =>
    attempt(async () => {
      const by = isBlank(from) && from.id === state.current ? chosenAgent : null;
      const project = projectOf(from);
      // Clicked twice before it began.
      if (beginning.current.has(project)) return;
      beginning.current.add(project);
      try {
        // The one that explained the page has already read the code.
        const last = explaining[project];
        const picked = JSON.stringify(by);
        const before = state.conversations.find((item) => item.id === last?.id);
        const knows =
          path.length > 0 &&
          before &&
          !before.archived &&
          before.folder === from.folder &&
          before.agent === (by?.agent ?? from.agent) &&
          last!.picked === picked;
        const value = knows
          ? before
          : await api.createExplaining(from.id, by, t.understandNamed(baseName(project)));
        if (!knows) dispatch({ type: "updates", updates: [{ type: "conversation", value }] });
        const mine: Explaining = { id: value.id, path, picked, at: Date.now(), step: "sent" };
        explained(project, mine);
        const text = path.length ? t.blockRequest(title, path.join("/")) : t.projectRequest;
        try {
          await api.send(value.id, { text, images: [], files: [] });
        } catch (problem) {
          explained(project, last);
          if (!knows) await api.delete(value.id, false);
          throw problem;
        }
        // What the core says of it is on its way: from then on, not running means that it ended.
        setTimeout(
          () => setExplaining((all) => (all[project] === mine ? { ...all, [project]: { ...mine, step: "begun" } } : all)),
          BEGINS,
        );
      } finally {
        beginning.current.delete(project);
      }
    });
  /** What compares the project of the conversation with another one, if it was asked. */
  const comparing = (own: Conversation, beside: string) =>
    state.conversations.find((item) => item.origin === own.id && item.beside === beside);
  /** Apart too: only its agent gets both projects. */
  const compare = (own: Conversation, beside: string) =>
    attempt(async () => {
      const known = comparing(own, beside);
      if (known) return showAside(known.id);
      if (beginning.current.has(beside)) return;
      beginning.current.add(beside);
      try {
        const [mine, theirs] = [baseName(projectOf(own)), baseName(beside)];
        const by = isBlank(own) ? chosenAgent : null;
        const value = await api.createComparing(own.id, beside, by, t.compareNamed(mine, theirs));
        dispatch({ type: "updates", updates: [{ type: "conversation", value }] });
        try {
          await api.send(value.id, { text: t.compareRequest(mine, theirs), images: [], files: [] });
        } catch (problem) {
          await api.delete(value.id, false);
          throw problem;
        }
        // The user may be elsewhere by now.
        if (latest.current.id === own.id) showAside(value.id);
      } finally {
        beginning.current.delete(beside);
      }
    });
  const explained = (project: string, value: Explaining | undefined) =>
    setExplaining(({ [project]: _, ...others }) => (value ? { ...others, [project]: value } : others));
  /** The page made again takes the place of the one before. Those where the user went on stay. */
  const forget = async (project: string, { id, at }: Explaining) => {
    if (((await api.project(id)).explanation?.at ?? 0) < at) return;
    for (const old of state.conversations) {
      if (!old.explains || old.id === id || projectOf(old) !== project || state.status[old.id]?.running) continue;
      const asked = (await api.open(old.id)).entries.filter(({ kind }) => kind === "user");
      if (asked.every(({ text }) => pageAsked(text))) await api.delete(old.id, false);
    }
  };
  useEffect(() => {
    for (const [project, now] of Object.entries(explaining)) {
      if (!state.conversations.some(({ id }) => id === now.id)) explained(project, undefined);
      else if (now.step === "begun" && !state.status[now.id]?.running) {
        explained(project, { ...now, step: "over" });
        if (now.path.length === 0) forget(project, now).catch(console.warn);
      }
    }
  }, [explaining, state.status, state.conversations]);

  const close = (id: number, work: () => Promise<void>) =>
    attempt(async () => {
      closing.current.add(id);
      try {
        await work();
      } finally {
        closing.current.delete(id);
      }
    });

  const archive = (id: number, archived: boolean) => {
    const from = state.conversations.find((item) => item.id === id);
    // Those opened from it would stay in the list, alone.
    if (archived && from && childrenOf(state.conversations, id).length > 0) setToArchive({ from, whole: true });
    else void close(id, () => api.archive(id, archived));
  };

  const conversation = state.conversations.find((item) => item.id === state.current);
  /** The one it was opened from. */
  const parent = conversation?.child ? state.conversations.find((item) => item.id === conversation.origin) : undefined;
  const asides = state.conversations.filter((item) => item.aside && item.origin === state.current);
  const aside = asides.find((item) => item.id === state.aside?.id) ?? null;
  // Nobody asks it more: its agent leaves. It comes back with the next question.
  const asideStatus = useRef(state.status);
  asideStatus.current = state.status;
  const asideId = state.aside?.id;
  useEffect(() => {
    if (asideId === undefined) return;
    return () => {
      const now = asideStatus.current[asideId];
      if (now?.live && !isWorking(now)) api.stop(asideId).catch(console.warn);
    };
  }, [asideId]);
  const ask = async (about: Conversation, message: Outgoing) => {
    const value = await api.createAside(about.id);
    try {
      await api.send(value.id, message);
    } catch (problem) {
      await api.delete(value.id, false);
      throw problem;
    }
    dispatch({ type: "updates", updates: [{ type: "conversation", value }] });
    // The user may be elsewhere by now.
    if (latest.current.id === about.id) openAside(value.id);
  };
  const otherOf = (which: Record<number, number>) =>
    state.conversations.find((item) => conversation && item.id === which[conversation.id]);
  /** What the page shows, if it is not the project of the conversation. */
  const other = otherOf(viewed);
  const otherFiles = otherOf(filesOf);
  const subject = other ?? conversation;
  const explainer = subject && explaining[projectOf(subject)];
  const status = (conversation && state.status[conversation.id]) || IDLE;
  const done = state.entries?.filter(({ tool }) => tool?.status === "completed").length;
  const [returns, setReturns] = useState(0);
  useEffect(() => {
    const count = () => setReturns((value) => value + 1);
    window.addEventListener("focus", count);
    return () => window.removeEventListener("focus", count);
  }, []);
  // The folder may have changed when an action or a turn ends, or while the
  // user was in another program.
  const moment = `${done} ${status.running} ${isWorking(status)} ${returns} ${conversation?.folders}`;
  const watched = useChanges(state.entries && state.current, since, moment);
  const from = since === "message" ? (watched.changes?.seq ?? 0) : 0;
  const edited = useMemo(
    () => changedFiles((state.entries ?? []).filter((entry) => entry.seq >= from)),
    [state.entries, from],
  );
  /** Changes whenever a file of the project does. */
  const states = watched.changes?.folders.map(({ to }) => to).join();
  const changed =
    watched.changes?.folders.reduce((total, { files }) => total + files.length, 0) ?? edited.length;
  const changeTabs = useCallback((id: number, change: (tabs: Tabs) => Tabs) => {
    setTabs((all) => ({ ...all, [id]: change(all[id] ?? NO_TABS) }));
  }, []);
  const openFile = useCallback((link: FileLink) => {
    const { id, folder } = latest.current;
    if (id === null || !folder) return;
    setFilesOf(({ [id]: _, ...all }) => all);
    changeTabs(id, (before) => showTab(before, folder, link));
    latest.current.openPanel("files");
  }, []);
  const openFileOf = (of: Conversation, link: FileLink) => {
    if (!conversation) return;
    setFilesOf((all) => ({ ...all, [conversation.id]: of.id }));
    changeTabs(of.id, (before) => showTab(before, of.folder, link));
    openPanel("files");
  };
  /** A comparison names the files of two projects. */
  const openCompared = (link: FileLink) => {
    const path = `${link.path.replaceAll("\\", "/").toLowerCase()}/`;
    const beside = aside?.beside;
    const theirs = beside && path.startsWith(`${beside.replaceAll("\\", "/").toLowerCase()}/`);
    const of = theirs && state.conversations.find((item) => !item.aside && projectOf(item) === beside);
    if (of) openFileOf(of, link);
    else openFile(link);
  };
  const backToFiles = () => conversation && setFilesOf(({ [conversation.id]: _, ...all }) => all);
  const findFile = () => {
    backToFiles();
    setLook((times) => times + 1);
    openPanel("files");
  };
  const allChanges = useMemo(
    () => (watched.changes ? together(watched.changes.folders, conversation?.folder ?? "").files : []),
    [watched.changes, conversation?.folder],
  );
  const showChanges = useCallback((path?: string) => {
    setSince("message");
    setSought(path === undefined ? null : { id: conversation?.id, path });
    latest.current.openPanel("changes");
  }, [conversation?.id]);
  const openDiagram = useCallback((seq: number) => {
    // Its panel has something to show from now on: it can have the whole room.
    flushSync(() => setDrawn(seq));
    latest.current.openDrawn();
  }, []);
  const startSwitch = useCallback(() => setSwitching(true), []);
  const openArtifact = useCallback(({ artifact, version }: Shown) => {
    setArtifact({ id: artifact, version });
    latest.current.openPanel("artifacts");
  }, []);
  /** The last one shown in this conversation. */
  const made = state.entries?.findLast((entry) => entry.kind === "artifact");
  const refreshArtifacts = async (id = state.current) => {
    const list = id === null ? [] : await api.artifacts(id);
    if (latest.current.id === id) setArtifacts(list);
  };
  const keepVisual = useCallback((visual: Shown) => {
    void attempt(async () => {
      await api.keepArtifact(visual.artifact);
      await refreshArtifacts(latest.current.id);
      openArtifact(visual);
    });
  }, []);
  const lastMade = useRef<{ id: number | null; made: string | undefined } | null>(null);
  useEffect(() => {
    if (state.entries === null) return;
    const news = lastMade.current?.id === state.current && lastMade.current.made !== made?.text;
    lastMade.current = { id: state.current, made: made?.text };
    void attempt(refreshArtifacts);
    const value = made && shown(made.text);
    // Only what the agent makes now, and never in the way of what the user works in.
    if (news && value && !value.inline) {
      setArtifact({ id: value.artifact, version: null });
      latest.current.openPanel("artifacts", true);
    }
  }, [state.current, state.entries === null, made?.text]);
  const agentName = (id: string) => state.overview?.agents.find((item) => item.id === id)?.name ?? id;
  /** Those that could go on with the conversation. */
  const others = ready.filter((item) => item.id !== conversation?.agent);

  // An agent that waits for the user does not need the computer.
  const { awake } = useSyncExternalStore(subscribe, preferences);
  const busy =
    awake && Object.values(state.status).some((item) => isWorking(item) && !isAsking(item));
  useEffect(() => void api.keepAwake(busy).catch(console.warn), [busy]);

  // Tell the user about what they are not looking at.
  const known = useRef(state.status);
  /** Behind another panel, it is not seen. */
  const shownAside = seen.shown.includes("aside") ? state.aside?.id : undefined;
  /** What explains the project that is on the screen: its end is seen there. */
  const onPage = explainer && seen.shown.includes("project") ? explainer.id : null;
  useEffect(() => {
    if (onPage !== null && state.unread.includes(onPage)) dispatch({ type: "read", ids: [onPage] });
  }, [onPage, state.unread]);
  useEffect(() => {
    const before = known.current;
    known.current = state.status;
    for (const item of state.conversations) {
      const now = state.status[item.id];
      if (!now || now === before[item.id] || closing.current.has(item.id)) continue;
      const news = newsOf(before[item.id] ?? IDLE, now);
      const seen = [state.current, shownAside, state.second?.id].includes(item.id) || item.id === onPage;
      if (!news || (seen && document.hasFocus())) continue;
      const { notifyAsking, notifyDone, notifySound } = preferences();
      if (!(news === "asking" ? notifyAsking : notifyDone)) continue;
      // Missing one is not worth an error message.
      api.notify(item.id, item.title || t.newConversation, t.news[news], notifySound).catch(console.warn);
    }
  }, [state]);

  /** Those that have something to show here. The others keep their place. */
  const usable = (panel: Panel) => {
    if (panel === "conversations") return true;
    if (!conversation) return false;
    if (panel === "project") return !conversation.loose;
    if (panel === "artifacts") return artifacts.length > 0;
    // There is nothing to ask about before it begins.
    if (panel === "aside") return state.entries?.length !== 0 || asides.length > 0;
    return panel !== "diagram" || drawn !== null;
  };
  /** In a small window, the list gives its room to the conversation while something is beside it. */
  const crowded = narrow && seen.shown.some((panel) => panel !== "conversations" && panel !== "terminal");
  const folded = useRef(false);
  // One that has the whole room hides the others: nothing to decide then.
  if (!seen.large) folded.current = crowded && !listAsked;
  const useful = PANELS.filter((panel) => usable(panel) && !(panel === "conversations" && folded.current));
  const listed = seen.shown.includes("conversations");
  const visible = (panel: Panel) => usable(panel) && seen.open.includes(panel);
  const openPanel = (panel: Panel, quiet = false) => {
    if (panel === "terminal") askedTerminal.current = true;
    dock.current?.open(panel, quiet);
  };
  const closePanel = (panel: Movable) => {
    if (panel === "beside") return leave("beside");
    if (panel === "preview") dismissed.current = state.current;
    if (panel === "aside") dispatch({ type: "aside", id: null });
    if (panel === "terminal") focusField();
    dock.current?.close(panel);
  };
  const toggle = (panel: Panel) => {
    if (!usable(panel)) return;
    if (panel === "conversations" && crowded && seen.open.includes(panel)) return setListAsked(folded.current);
    // Behind another tab, it comes to the front.
    if (seen.shown.includes(panel)) closePanel(panel);
    else openPanel(panel);
  };
  const split = state.second !== null;
  const hasPlace = seen.open.includes("beside");
  useEffect(() => {
    if (!split) return;
    if (!hasPlace) dock.current?.open("beside", state.place === "chat");
    dock.current?.front(state.place);
  }, [split, hasPlace, state.place, state.current]);
  // The page hides the conversation, but never what waits for the user.
  const hidesQuestion =
    isAsking(status) &&
    (seen.large === "diagram" || seen.large === "project");
  useEffect(() => {
    if (hidesQuestion && seen.large) dock.current?.enlarge(seen.large as Panel, false);
  }, [hidesQuestion]);
  /** In the whole room, unless the user keeps it beside the conversation. */
  const openDrawn = () => {
    const beside = seen.shown.includes("diagram");
    openPanel("diagram");
    if (!beside) dock.current?.enlarge("diagram", true);
  };
  // Back to the conversation. A page that explains a project first goes up its own levels.
  useEffect(() => {
    if (seen.large !== "diagram" && seen.large !== "project") return;
    const { large } = seen;
    const back = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
      if (large === "diagram") closePanel(large);
      else dock.current?.enlarge(large, false);
    };
    window.addEventListener("keydown", back);
    return () => window.removeEventListener("keydown", back);
  }, [seen.large]);
  const widened = (panel: Panel) => ({
    wide: seen.large === panel,
    onWide: (wide: boolean) => dock.current?.enlarge(panel, wide),
  });
  const asking = state.conversations.filter((item) => isAsking(state.status[item.id] ?? IDLE));

  /** Again and again: one after the other. */
  const visited = useRef<number | null>(null);
  const nextWaiting = () => {
    // A question apart is never the current one.
    const last = asking.find(({ id, aside, origin }) => aside && id === visited.current && origin === state.current)?.id;
    const at = asking.findIndex(({ id }) => id === (last ?? state.current));
    const next = asking[(at + 1) % asking.length];
    if (!next || next.id === state.current) return;
    visited.current = next.id;
    select(next.id);
  };
  /** As a click on what is shown: never one that cannot be seen. A question apart only when the user is in it, or alone to wait. */
  const answer = (choice: "allow" | "reject") => {
    const apart = !!document.activeElement?.closest(APART);
    const button = (apart ? [APART, HERE] : [HERE, APART])
      .map((where) => document.querySelector<HTMLElement>(`${where} .decision [data-answer="${choice}"]`))
      .find((found) => found?.checkVisibility({ visibilityProperty: true }));
    button?.click();
  };

  const step = (by: number) => {
    const { heads, under } = families(worthShowing(state.conversations).filter((item) => !item.archived));
    const order = sections(heads, preferences().list)
      .flatMap((section) => section.items.flatMap((item) => [item, ...(under.get(item.id) ?? [])]))
      .filter((item) => !item.aside && item.id !== state.second?.id);
    const index = order.findIndex((item) => item.id === state.current);
    const next = order[index < 0 ? 0 : (index + by + order.length) % order.length];
    if (next) select(next.id);
  };
  const commands: Record<Command, () => void> = {
    new: () => {
      const home = document.querySelector<HTMLElement>(`${HERE} .home .composer textarea`);
      if (conversation) goHome(placeOf(conversation));
      else if (home) home.focus();
      else if (state.conversations.length > 0) goHome(null);
      else setAdding(true);
    },
    search: () => {
      // Asked from a panel in a window of its own.
      if (!document.hasFocus()) void getCurrentWindow().setFocus().catch(console.warn);
      setFinding(true);
    },
    find: () => {
      if (!conversation || page) return commands.search();
      if (seen.large) dock.current?.enlarge(seen.large as Panel, false);
      setSeek((now) => ({ words: now?.words ?? "" }));
    },
    waiting: nextWaiting,
    allow: () => answer("allow"),
    reject: () => answer("reject"),
    next: () => step(1),
    previous: () => step(-1),
    changes: () => toggle("changes"),
    files: findFile,
    preview: () => toggle("preview"),
    terminal: () => toggle("terminal"),
    aside: () => toggle("aside"),
    leave: () => leave(state.place),
    view: () => {
      const next = (VIEWS.indexOf(preferences().view) + 1) % VIEWS.length;
      setPreferences({ view: VIEWS[next]! });
    },
    mode: () => openPicker("mode"),
    model: () => openPicker("model"),
    effort: () => openPicker("effort"),
    dictate: () => document.querySelector<HTMLElement>(`${HERE} .composer .dictate`)?.click(),
    larger: () => zoom(1),
    smaller: () => zoom(-1),
    usual: () => zoom(0),
    settings: () => setShowSettings("general"),
    help: () => setShowSettings("keys"),
  };
  const toConversation = (item: Conversation): Choice => ({
    id: `conversation ${item.id}`,
    group: "conversations",
    label: item.title || t.newConversation,
    hint: placeName(item),
    icon: <span className="sign">{item.aside ? <Apart /> : <Pair state={state} item={item} />}</span>,
    state: <Signal status={state.status[item.id] ?? IDLE} />,
    run: () => select(item.id),
  });
  const projects = [...new Set(state.conversations.filter((item) => !item.loose).map(projectOf))];
  /** All that can be found by its name. */
  const choices = (): Choice[] => {
    const keys = Object.fromEntries(shortcuts().map((item) => [item.command, item.keys]));
    const command = (id: string, label: string, run: () => void, more: Partial<Choice> = {}): Choice => ({
      id,
      group: "commands",
      label,
      run,
      icon: <Go />,
      ...more,
    });
    // Those that wait for the user, then those at work, then the most recent.
    const order = (item: Conversation) => {
      const now = state.status[item.id] ?? IDLE;
      return isAsking(now) ? 0 : isWorking(now) ? 1 : 2;
    };
    const talks = worthShowing(state.conversations)
      .filter((item) => item.id !== state.current)
      .sort((a, b) => order(a) - order(b))
      .map((item, index) => ({ ...toConversation(item), first: !item.archived && index < 6 }));
    const isPanel = (id: string) => (PANELS as readonly string[]).includes(id);
    return [
      ...talks,
      ...PANELS.filter(usable).map((panel) => {
        const Icon = panelIcon[panel];
        const label = seen.shown.includes(panel) ? t.hidePanel : t.showPanel;
        return command(`panel ${panel}`, label(t.panels[panel]), () => toggle(panel), {
          icon: <Icon />,
          keys: isPanel(panel) ? keys[panel] : undefined,
          first: true,
        });
      }),
      ...shortcuts()
        .filter(({ command: id }) => !isPanel(id) && id !== "search" && (id !== "leave" || state.second))
        // They are about the conversation on the screen.
        .filter(({ command: id }) => conversation || !["view", "mode", "model", "effort", "find"].includes(id))
        // Asked for something only when there is something to answer.
        .filter(({ command: id }) => !["waiting", "allow", "reject"].includes(id) || asking.length > 0)
        .map(({ command: id, keys, label }) => {
          const Icon = commandIcon[id] ?? Go;
          return command(id, label, () => latest.current.commands[id](), { icon: <Icon />, keys, first: true });
        }),
      command("library", t.library, () => goToPage("library"), { icon: <Books />, first: true }),
      command("archives", t.archives, () => goToPage("archives"), { icon: <Archive />, first: true }),
      command("home", t.home, () => goToPage(null), { icon: <HomeIcon />, first: true }),
      command("project", t.addProject, () => setAdding(true), { icon: <ProjectIcon />, first: true }),
      ...(conversation && !isBlank(conversation)
        ? [
            command("rename", t.rename, () => setRenaming(true), { icon: <Pencil />, hint: conversation.title }),
            command("archive", conversation.archived ? t.unarchive : t.archive, () => {
              archive(conversation.id, !conversation.archived);
            }, { icon: conversation.archived ? <Unarchive /> : <Archive />, hint: conversation.title }),
          ]
        : []),
      ...PAGES.map((page) => {
        const Icon = pageIcon[page];
        return command(`settings ${page}`, t.settingsPage(t.settingsPages[page]), () => setShowSettings(page), {
          icon: <Icon />,
        });
      }),
      {
        id: "project",
        group: "projects" as const,
        label: t.noProject,
        hint: t.noProjectNote,
        icon: <TalkIcon />,
        run: () => goHome(NO_PROJECT),
      },
      ...projects.map((folder) => ({
        id: `project ${folder}`,
        group: "projects" as const,
        label: baseName(folder),
        hint: folder,
        icon: <ProjectIcon />,
        run: () => goHome(folder),
      })),
    ];
  };
  /** The web page is drawn above the interface: it must leave for a window. */
  const covered =
    !!(toTrust ?? elsewhere ?? toAdd ?? bringing ?? toDelete ?? toMerge ?? toArchive ?? toGroup ?? toRewind ?? showSettings ?? menu) ||
    adding ||
    finding ||
    switching ||
    moving ||
    choosing ||
    dialogs;
  // The listeners below live as long as the page: they need the latest functions.
  const reveal = (id: number) => {
    if (id === state.current && id !== dismissed.current) openPanel("preview");
  };
  useEffect(() => {
    dismissed.current = null;
  }, [state.current, status.running]);
  const now = {
    commands,
    select,
    reveal,
    openPanel,
    openDrawn,
    id: state.current,
    folder: conversation?.folder,
    place: state.place,
  };
  const latest = useRef(now);
  latest.current = now;
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      // The editor has its own keys.
      const command = event.defaultPrevented ? undefined : commandFor(event);
      if (!command) return;
      event.preventDefault();
      const free = !event.repeat && !document.querySelector("dialog");
      if (free || ["larger", "smaller", "usual"].includes(command)) latest.current.commands[command]();
    };
    window.addEventListener("keydown", press);
    const unlisten = [
      api.onOpenRequest((id) => latest.current.select(id)),
      api.onPreview("shown", (id) => latest.current.reveal(id)),
    ];
    return () => {
      window.removeEventListener("keydown", press);
      for (const listener of unlisten) void listener.then((stop) => stop());
    };
  }, []);

  const actions: TalkActions = {
    onRename: (id) => {
      if (id !== state.current) select(id);
      setRenaming(true);
    },
    onArrange: (item, pinned, group = item.group) => attempt(() => api.arrange(item.id, pinned, group)),
    onGroup: setToGroup,
    onError: fail,
    onArchive: archive,
    archiveChildren: (item) =>
      childrenOf(state.conversations, item.id).length > 0 ? () => setToArchive({ from: item, whole: false }) : undefined,
    onDelete: setToDelete,
    onMakeProject: ({ id }) => attempt(() => api.makeProject(id)),
    onDuplicate: duplicate,
    duplicating,
    beside: ({ id, aside }) =>
      aside || state.current === null || [state.current, state.second?.id].includes(id)
        ? undefined
        : () => openBeside(id),
  };
  const panels: Record<Panel, () => React.ReactNode> = {
    conversations: () => (
      <Sidebar
        state={state}
        shownAside={shownAside}
        actions={actions}
        onSelect={select}
        onDrag={setMoving}
        onFind={commands.search}
        page={page}
        onPage={goToPage}
        onAdd={() => setAdding(true)}
        onUnderstand={understand}
        onStart={goHome}
        onElsewhere={setElsewhere}
        onError={fail}
      />
    ),
    project: () => conversation && subject && (
      <OtherFolders value={subject.folders}>
        <OpenFile value={other ? (link) => openFileOf(other, link) : openFile}>
          <ProjectPanel
            key={subject.id}
            id={subject.id}
            name={
              <Chooser
                name="viewed"
                label={t.projectChoice}
                current={projectOf(subject)}
                options={projects.map((folder) => ({
                  value: folder,
                  label: baseName(folder),
                  description: folder === projectOf(conversation) ? t.projectHere : pathTo(folder),
                }))}
                onChange={(folder) => void view(folder)}
                end={(close) => (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        close();
                        void pickToView();
                      }}
                    >
                      <Folder />
                      {t.fromFolder}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        close();
                        setBringing("address");
                      }}
                    >
                      <Online />
                      {t.fromAddress}
                    </button>
                  </>
                )}
              />
            }
            title={baseName(projectOf(subject))}
            compare={
              other && {
                name: baseName(projectOf(conversation)),
                done: !!comparing(conversation, projectOf(other)),
                onCompare: () => void compare(conversation, projectOf(other)),
              }
            }
            moment={`${state.status[subject.id]?.running} ${explainer?.step} ${other ? returns : states} ${subject.folders}`}
            agent={(isBlank(subject) && !other && chosenAgent?.agent) || subject.agent}
            agentName={agentName}
            explaining={explainer ?? null}
            working={!!explainer && explainer.step !== "over"}
            doing={explainer && isAsking(state.status[explainer.id] ?? IDLE) ? WAITS : ((explainer && state.work[explainer.id]?.doing) ?? THINKS)}
            since={explainer?.at}
            onFollow={() => explainer && select(explainer.id)}
            onRun={
              // The terminal is the one of the conversation, in its own project.
              other
                ? undefined
                : async (command, within) => {
                    const { write } = await import("./terminals");
                    write({ conversation: conversation.id, folder: conversation.folder, within, onFile: openFile }, command, fail);
                    openPanel("terminal");
                  }
            }
            onExplain={(path, title) => explain(subject, path, title)}
            changes={other ? null : watched.changes && together(watched.changes.folders, conversation.folder)}
            onTalk={(text) => {
              // Only the agent of that project can read what is asked about it.
              if (other) flushSync(() => select(other.id));
              quote.current(text);
            }}
            {...widened("project")}
          />
        </OpenFile>
      </OtherFolders>
    ),
    files: () => {
      const of = otherFiles ?? conversation;
      return conversation && of && (
        <FilePanel
          key={of.id}
          id={of.id}
          folder={of.folder}
          folders={of.folders}
          tabs={tabs[of.id] ?? NO_TABS}
          onTabs={(change) => changeTabs(of.id, change)}
          changes={otherFiles ? [] : allChanges}
          moment={otherFiles ? `${returns}` : `${moment} ${states}`}
          look={look}
          other={otherFiles && { name: baseName(projectOf(of)), own: placeName(conversation), onBack: backToFiles }}
          onMention={otherFiles ? undefined : (path) => quote.current(mention(path), undefined, true)}
          onSaved={watched.refresh}
        />
      );
    },
    changes: () => conversation && (
      <Changes
        key={conversation.id}
        id={conversation.id}
        folder={conversation.folder}
        changes={watched.changes}
        error={watched.error}
        sought={watched.ready && sought?.id === conversation.id ? sought.path : null}
        onSought={() => setSought(null)}
        since={since}
        running={status.running}
        edited={edited}
        onComment={(text) => quote.current(text)}
        onSince={setSince}
        onRefresh={watched.refresh}
        onMap={openPage}
      />
    ),
    preview: () => conversation && (
      <PreviewPanel
        key={conversation.id}
        id={conversation.id}
        answered={status.permissions.length}
        covered={covered || seen.pageHidden}
      />
    ),
    artifacts: () => conversation && (
      <ArtifactPanel
        key={conversation.id}
        artifacts={artifacts}
        open={artifact}
        agentName={agentName}
        onOpen={setArtifact}
        onTalk={(text) => quote.current(text)}
        onChange={() => attempt(refreshArtifacts)}
        {...widened("artifacts")}
      />
    ),
    diagram: () => conversation && drawn !== null && (
      <DiagramPanel
        key={`${conversation.id} ${drawn}`}
        id={conversation.id}
        seq={drawn}
        moment={`${status.running} ${states}`}
        onTalk={(text) => quote.current(text)}
        {...widened("diagram")}
      />
    ),
    aside: () => conversation && (
      <OtherFolders value={(aside ?? conversation).folders}>
        <OpenFile value={aside?.beside ? openCompared : openFile}>
          <AsidePanel
            key={conversation.id}
            origin={conversation}
            asides={asides}
            open={aside}
            entries={state.aside?.entries ?? null}
            status={(aside && state.status[aside.id]) || IDLE}
            setup={(aside && state.setup[aside.id]) || NO_SETUP}
            progress={(aside && state.progress[aside.id]) || NO_PROGRESS}
            limits={state.limits[aside?.agent ?? ""] ?? []}
            brand={agentBrand(state.overview?.agents.find((item) => item.id === aside?.agent))}
            quote={quoteApart}
            waiting={wordsApart}
            onOpen={openAside}
            onAsk={(message) => ask(conversation, message)}
            onStop={(id) => attempt(() => api.stop(id))}
            onSet={(id, setting, value) => attempt(() => api.set(id, setting, value))}
            onReply={(id, question, answers) => attempt(() => api.reply(id, question, answers))}
            onAnswer={(id, permission, choice) => attempt(() => api.answer(id, permission, choice))}
            state={state}
            onTake={(text) => quote.current(text)}
            onError={fail}
          />
        </OpenFile>
      </OtherFolders>
    ),
    terminal: () => conversation && (
      <Suspense>
        <TerminalPanel
          key={`terminal-${conversation.id}`}
          conversation={conversation.id}
          folder={conversation.folder}
          asked={askedTerminal}
          onFile={openFile}
          onQuote={(text) => quote.current(fenced(text))}
          onError={fail}
          onClose={() => closePanel("terminal")}
        />
      </Suspense>
    ),
  };
  const drawnPanels = Object.fromEntries(
    PANELS.map((panel) => [panel, visible(panel) ? panels[panel]() : null]),
  ) as Record<Panel, React.ReactNode>;

  const home = (here: boolean, place: Talking, blank: string | null) => (
    <div className="home">
      {here && toTrust && !conversation ? (
        <Trust
          folder={toTrust}
          onTrust={() =>
            attempt(async () => {
              await api.trust(toTrust);
              const beginning = held.current;
              held.current = null;
              if (beginning?.beginning.folder !== toTrust) return bring(toTrust);
              await begin(beginning.beginning, beginning.message);
              setDraft(HOME, null);
            })
          }
          onClose={() => {
            held.current = null;
            setToTrust(null);
          }}
        />
      ) : (
        <Home
          state={state}
          chosen={blank ?? wanted}
          onChoose={(project) => {
            if (here && blank) select(null);
            setWanted(project);
          }}
          onReady={makeReady}
          quote={quotes[place]}
          onError={fail}
          onSelect={select}
          onRead={(ids) => dispatch({ type: "read", ids })}
          onBegin={begin}
          onPick={pick}
          onAdded={added}
          onUnderstand={understand}
          onAgent={setChosenAgent}
          onAdd={() => setAdding(true)}
          onAgents={(agents) => dispatch({ type: "agents", agents })}
          onSettings={() => setShowSettings("agents")}
          onAddAgent={() => setShowSettings("add agent")}
          onAddFolder={addFolder}
          onRemoveFolder={removeFolder}
        />
      )}
      {here && error && <ErrorBar text={error} onClose={() => setError(null)} />}
      {state.overview?.problems.map((problem) => (
        <p className="notice failed" key={problem}>
          {problem}
        </p>
      ))}
    </div>
  );
  /** One of the two places for a conversation. */
  const talkIn = (place: Talking) => {
    const here = place === state.place;
    const view = here ? { id: state.current, entries: state.entries } : state.second;
    if (!view) return null;
    const item = state.conversations.find((other) => other.id === view.id);
    const enter = split ? () => goTo(place) : undefined;
    return (
      <main className={here ? "here" : undefined} onPointerDownCapture={enter} onFocusCapture={enter}>
        {item && !isBlank(item) ? (
          // What is pressed there finds its conversation: the user has just come to it.
          <Talk
            key={item.id}
            conversation={item}
            entries={view.entries}
            state={state}
            error={here ? error : null}
            quote={quotes[place]}
            attempt={attempt}
            onError={fail}
            onChanges={showChanges}
            onBack={setToRewind}
            onDiagram={openDiagram}
            onArtifact={openArtifact}
            onKeepVisual={keepVisual}
            onOpen={select}
            onSwitch={startSwitch}
            onAsk={askAbout}
            seek={here ? seek : null}
            onSeekEnd={() => {
              setSeek(null);
              focusField();
            }}
            onAddFolder={addFolder}
            onRemoveFolder={removeFolder}
          />
        ) : here && page === "archives" ? (
          <>
            {error && <ErrorBar text={error} onClose={() => setError(null)} />}
            <Archives state={state} actions={actions} onSelect={select} />
          </>
        ) : here && page === "library" ? (
          <>
            {error && <ErrorBar text={error} onClose={() => setError(null)} />}
            <Library
              conversations={state.conversations}
              agentName={agentName}
              onSelect={select}
              onTalk={(from, text) => {
                flushSync(() => select(from.id));
                quote.current(text);
              }}
            />
          </>
        ) : (
          home(here, place, item ? placeOf(item) : null)
        )}
      </main>
    );
  };
  const nameIn = (place: Talking) => {
    const here = place === state.place;
    const id = here ? state.current : state.second?.id;
    const item = state.conversations.find((other) => other.id === id);
    const title = item && !isBlank(item) ? item.title || t.newConversation : here && page ? t[page] : t.home;
    return { title, focused: here };
  };

  return (
    <OtherFolders value={conversation?.folders ?? NONE}>
      <OpenFile value={openFile}>
        <div className="app">
          <header className="top">
            <button className="brand" title={t.settings} onClick={commands.settings}>
              <Logo />
              <span>{name}</span>
            </button>
            <button
              className="quiet"
              aria-label={t.panels.conversations}
              aria-pressed={listed}
              title={`${listed ? t.hidePanel(t.panels.conversations) : t.showPanel(t.panels.conversations)}\n${t.panelHint}`}
              onClick={() => toggle("conversations")}
              onContextMenu={(event) => {
                event.preventDefault();
                const { left, bottom } = event.currentTarget.getBoundingClientRect();
                setMenu({ panel: "conversations", x: left, y: bottom + 6 });
              }}
            >
              <panelIcon.conversations />
            </button>
            {!listed && asking.length > 0 && (
              <button
                className="need"
                title={shortcut("waiting")}
                onClick={nextWaiting}
              >
                {t.waiting(asking.length)}
              </button>
            )}
            {conversation && !isBlank(conversation) ? (
              <>
                {parent && (
                  <button className="quiet from" title={t.childFrom(parent.title)} onClick={() => select(parent.id)}>
                    <span>{parent.title}</span>
                    <Chevron />
                  </button>
                )}
                <Title
                  title={conversation.title}
                  editing={renaming}
                  onEdit={setRenaming}
                  onRename={(title) => attempt(() => api.rename(conversation.id, title))}
                />
                <button className="quiet" title={t.actions} aria-label={t.actions} popoverTarget="title-menu">
                  <Dots />
                </button>
                <TalkMenu
                  id="title-menu"
                  target={conversation}
                  working={isWorking(status)}
                  actions={actions}
                  onToggle={setChoosing}
                >
                  {!conversation.loose && (
                    <button
                      onClick={() => {
                        document.getElementById("title-menu")?.hidePopover();
                        understand(conversation);
                      }}
                    >
                      <Understand />
                      {t.understand}
                    </button>
                  )}
                  {status.live && !status.running && (
                    <button
                      onClick={() => {
                        document.getElementById("title-menu")?.hidePopover();
                        void attempt(() => api.stop(conversation.id));
                      }}
                    >
                      <Close />
                      {t.closeAgent}
                    </button>
                  )}
                </TalkMenu>
                <span className="rest" />
                {conversation.copy && !!state.entries?.length && (
                  <button onClick={() => setToMerge(conversation)}>{t.merge}</button>
                )}
              </>
            ) : (
              <span className="rest" />
            )}
            <div className="panels" role="group" aria-label={t.panelButtons}>
              {BUTTONS.map((group) => group.filter(usable)).map(
                (group) =>
                  group.length > 0 && (
                    <span key={group[0]}>
                      {group.map((panel) => (
                        <PanelButton
                          key={panel}
                          panel={panel}
                          pressed={seen.shown.includes(panel)}
                          count={panel === "changes" ? changed : 0}
                          onClick={() => toggle(panel)}
                          onMenu={setMenu}
                        />
                      ))}
                    </span>
                  ),
              )}
            </div>
            <WindowButtons />
          </header>
          {toDelete && (
            <ConfirmDelete
              conversation={toDelete}
              asides={state.conversations.filter((item) => item.aside && item.origin === toDelete.id).length}
              onClose={() => setToDelete(null)}
              onDelete={(discard) => {
                setToDelete(null);
                void close(toDelete.id, async () => {
                  try {
                    await api.delete(toDelete.id, discard);
                    setDraft(toDelete.id, null);
                  } catch (problem) {
                    // The agent worked since the question was asked: ask again.
                    if (problem !== "unsaved") throw problem;
                    setToDelete(toDelete);
                  }
                });
              }}
            />
          )}
          {toGroup && (
            <Regroup
              conversation={toGroup}
              groups={[...new Set(state.conversations.map((item) => item.group))]
                .filter(Boolean)
                .sort((a, b) => a.localeCompare(b))}
              onClose={() => setToGroup(null)}
              onChoose={(group) => {
                setToGroup(null);
                void attempt(() => api.arrange(toGroup.id, toGroup.pinned, group));
              }}
            />
          )}
          {finding && (
            <Finder
              entries={choices}
              id={conversation?.id ?? null}
              folders={conversation?.folders ?? []}
              within={({ conversation: id, excerpt, seq }, words) => {
                const item = state.conversations.find((other) => other.id === id);
                if (!item || seq === null) return item && toConversation(item);
                return {
                  ...toConversation(item),
                  hint: excerpt,
                  place: `${placeName(item)}, ${t.ago(item.updatedAt)}`,
                  run: () => {
                    if (id !== state.current || page) select(id);
                    if (!item.aside) setSeek({ words, seq });
                  },
                };
              }}
              onFile={(path) => openFile({ path })}
              onClose={() => setFinding(false)}
            />
          )}
          {showSettings && (
            <PreferencesDialog
              name={name}
              agents={state.overview?.agents ?? []}
              offers={state.offers}
              onAgents={(agents) => dispatch({ type: "agents", agents })}
              projects={projects}
              first={showSettings === "add agent" ? "agents" : showSettings}
              addsAgent={showSettings === "add agent"}
              onResetLayout={() => {
                dock.current?.reset();
                localStorage.removeItem(LAYOUT);
              }}
              onClose={() => setShowSettings(null)}
            />
          )}
          {switching && conversation && (
            <Handover
              agents={others}
              conversations={state.conversations}
              onClose={() => setSwitching(false)}
              onChoose={async ({ agent, settings }) => {
                const cut = couldNotGoOn(state.entries?.findLast(({ kind }) => kind !== "changes"));
                await api.handOver(conversation.id, agent, settings);
                setSwitching(false);
                // The user sends it, or something else.
                if (cut && !draftOf(conversation.id)?.text) quote.current(t.goOn, []);
              }}
            />
          )}
          {toTrust && conversation && (
            <Dialog label={t.trustTitle} onClose={() => setToTrust(null)}>
              <Trust
                folder={toTrust}
                onTrust={() =>
                  attempt(async () => {
                    setToTrust(null);
                    await api.trust(toTrust);
                    focusField();
                    await api.wake(conversation.id);
                  })
                }
                onClose={() => setToTrust(null)}
              />
            </Dialog>
          )}
          {toAdd && (
            <Dialog label={t.trustTitle} onClose={() => setToAdd(null)}>
              <Trust
                folder={toAdd.folder}
                onTrust={() =>
                  attempt(async () => {
                    setToAdd(null);
                    await api.trust(toAdd.folder);
                    await addTo(toAdd.project, toAdd.folder);
                  })
                }
                onClose={() => setToAdd(null)}
              />
            </Dialog>
          )}
          {bringing && (
            <Dialog label={t.addProject} onClose={() => setBringing(null)}>
              {bringing === "address" ? (
                <FromAddress onBack={() => setBringing(null)} onAdded={(folder) => void view(folder)} />
              ) : (
                <Trust
                  folder={bringing.trust}
                  onTrust={() =>
                    attempt(async () => {
                      await api.trust(bringing.trust);
                      await view(bringing.trust);
                    })
                  }
                  onClose={() => setBringing(null)}
                />
              )}
            </Dialog>
          )}
          {elsewhere && (
            <Dialog label={t.elsewhere} onClose={() => setElsewhere(null)}>
              <Elsewhere
                folder={elsewhere}
                agents={inUse(state.overview?.agents)}
                onTaken={(value) => {
                  setElsewhere(null);
                  show(value);
                }}
              />
            </Dialog>
          )}
          {adding && (
            <Dialog label={t.addProject} onClose={() => setAdding(false)}>
              <AddProject
                title={t.addProject}
                waits={!usualAgent(state)}
                onFolder={() => {
                  setAdding(false);
                  void pick();
                }}
                onAdded={added}
              />
            </Dialog>
          )}
          {toMerge && (
            <Merge
              conversation={toMerge}
              onAsk={(text) => quote.current(text)}
              onMerged={watched.refresh}
              onArchive={() => archive(toMerge.id, true)}
              onClose={() => setToMerge(null)}
            />
          )}
          {toArchive && (
            <ArchiveSeveral
              whole={toArchive.whole ? toArchive.from : null}
              children={childrenOf(state.conversations, toArchive.from.id)}
              working={(id) => isWorking(state.status[id] ?? IDLE)}
              onArchive={async (ids) => {
                setToArchive(null);
                for (const id of ids) await close(id, () => api.archive(id, true));
              }}
              onClose={() => setToArchive(null)}
            />
          )}
          {toRewind && conversation && (
            <GoBack
              conversation={conversation}
              entry={toRewind}
              onBack={() => {
                quote.current(toRewind.text, toRewind.images ?? []);
                watched.refresh();
              }}
              onDuplicated={(copy) => {
                const { text, images } = toRewind;
                setDraft(copy.id, { ...unpack(text), images: images ?? [] });
                show(copy);
              }}
              onClose={() => setToRewind(null)}
            />
          )}
          <Dock
            handle={dock}
            first={layout}
            onSeen={(next) => setSeen((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next))}
            onSave={(layout) => keep(LAYOUT, layout)}
            onClose={closePanel}
            onMoving={setMoving}
            onMenu={setMenu}
            useful={["chat", ...(split ? (["beside"] as const) : []), ...useful]}
            talks={split ? { chat: nameIn("chat"), beside: nameIn("beside") } : {}}
            onFocus={goTo}
            onLeave={leave}
            onTalk={(id, on) => {
              setMoving(false);
              if (on === null) return flushSync(() => openBeside(id));
              // It takes the place of the one it was dropped on.
              if (on !== state.place) flushSync(() => goTo(on));
              select(id);
            }}
            panels={{
              ...drawnPanels,
              chat: talkIn("chat"),
              beside: talkIn("beside"),
            }}
          />
          {menu && (
            <PanelMenu
              menu={menu}
              open={menu.panel === "beside" || visible(menu.panel)}
              dock={dock.current}
              onClosePanel={closePanel}
              onClose={() => setMenu(null)}
            />
          )}
        </div>
      </OpenFile>
    </OtherFolders>
  );
}

const NONE: string[] = [];

function readIds(text: string | null): number[] {
  try {
    const value: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(value) ? value.filter((id) => typeof id === "number") : [];
  } catch {
    return [];
  }
}

/** What the agent of a conversation does. */
function Signal({ status }: { status: typeof IDLE }) {
  const signal = isAsking(status) ? "asking" : isWorking(status) ? "running" : null;
  return signal ? <i className={signal} role="img" aria-label={t.signal[signal]} /> : null;
}

/** Once what was just opened is there. */
function focusSoon(field: string) {
  setTimeout(() => document.querySelector<HTMLInputElement>(field)?.select());
}

function openPicker(name: string) {
  const click = (what: string) => {
    const found = document.querySelector<HTMLElement>(`${HERE} ${what}`);
    found?.click();
    return !!found;
  };
  if (click(`[data-picker="${name}"]`) || click(`[data-page="${name}"]`)) return;
  // The list is behind a line of the menu.
  click('[data-picker="who"]');
  setTimeout(() => click(`[data-page="${name}"]`));
}
