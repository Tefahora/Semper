import { type DragEvent, type RefObject, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Conversation } from "./api";
import { TALK } from "./Dock";
import { Apart, Archive, Arrange, Chevron, Dots, Home, Library, Pin, Plus, Search, Understand } from "./icons";
import { Pair } from "./Mark";
import { GROUPINGS, type ListOrder, preferences, setPreferences, SORTS, subscribe } from "./preferences";
import {
  baseName,
  families,
  worthShowing,
  IDLE,
  isAsking,
  isWorking,
  type Section,
  sections,
  shorten,
  type State,
} from "./state";
import { shortcut } from "./shortcuts";
import { say } from "./doing";
import { t } from "./strings";
import { keep } from "./storage";
import { UsageBar } from "./UsageBar";
import { AgentUpdates, NewRelease } from "./AgentUpdates";
import { type TalkActions, TalkMenu } from "./TalkMenu";
import { inColour, placeName, ProjectName, useClock } from "./ProjectName";
import { setProjectColour, useProjectColour } from "./projectColour";
import { PROJECT_COLOURS } from "./theme";

/** How many conversations show at first, in a project and in the other parts of the list. */
const FEW = 5;
const MANY = 20;
const ORDER_MENU = "order-menu";
const FOLDED = "folded";

export type PageOf = "library" | "archives";

/** Where the user goes: every conversation, and where its agent stands. */
export function Sidebar(props: {
  state: State;
  actions: TalkActions;
  onSelect: (id: number) => void;
  /** One of the list moves, to be dropped somewhere. */
  onDrag: (moving: boolean) => void;
  onFind: () => void;
  /** The one on the screen, in the place of a conversation. */
  page: PageOf | null;
  /** Without one: home. */
  /** The question apart that is on the screen. */
  shownAside: number | undefined;
  onPage: (page: PageOf | null) => void;
  onAdd: () => void;
  /** Shows the page of its project. */
  onUnderstand: (conversation: Conversation) => void;
  /** `NO_PROJECT` for one without a project. */
  onStart: (folder: string) => void;
  /** Goes on with a conversation that an agent had in this project outside Semper. */
  onElsewhere: (folder: string) => void;
  onError: (problem: string) => void;
}) {
  const { state, actions, onSelect, onDrag, onFind, page, onPage, onAdd, onUnderstand, onStart, onElsewhere, onError } = props;
  useClock(30_000);
  const [target, setTarget] = useState<Conversation | null>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [folded, setFolded] = useState<string[]>(() => JSON.parse(localStorage.getItem(FOLDED) ?? "[]"));
  useEffect(() => keep(FOLDED, folded), [folded]);
  /** The projects that show all their conversations. */
  const [whole, setWhole] = useState<string[]>([]);
  const { heads, under } = families(worthShowing(state.conversations));
  const { list } = useSyncExternalStore(subscribe, preferences);
  const groups = sections(heads.filter((item) => !item.archived), list);
  const apart = groups.filter(({ kind }) => kind === "pinned" || kind === "group");
  const rest = groups.filter((group) => !apart.includes(group));
  /** The one the user moves, and the part of the list under it. */
  const [dragged, setDragged] = useState<Conversation | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const drop = (key: string) => ({ "data-drop": key, "data-over": over === key || undefined });
  /** What dropping it there does, if it is not there already. */
  const filing = (event: DragEvent) => {
    const key = (event.target as Element).closest<HTMLElement>("[data-drop]")?.dataset.drop;
    if (!dragged || key === undefined) return null;
    const pinned = key === "pinned";
    const group = key.startsWith("group ") ? key.slice(6) : pinned ? dragged.group : "";
    const there = pinned ? dragged.pinned : !dragged.pinned && dragged.group === group;
    return there ? null : { key, file: () => actions.onArrange(dragged, pinned, group) };
  };
  // What is on the screen keeps its place in the list, or in the archives.
  const away = state.conversations.some((item) => item.id === state.current && item.archived);
  // The one on the screen already shows what it asks, and home shows them all.
  const atHome = page === null && state.current === null;
  const waiting = atHome ? [] : state.conversations.filter(
    (item) => signalOf(state, item) === "asking" && ![state.current, state.second?.id, props.shownAside].includes(item.id),
  );

  /** The project whose menu is open. */
  const [painted, setPainted] = useState("");
  const colourMenu = useRef<HTMLDivElement>(null);
  const openColours = (folder: string, source: HTMLElement) => {
    setPainted(folder);
    (colourMenu.current as { showPopover(options: object): void } | null)?.showPopover({ source });
  };
  const openMenu = (item: Conversation, source: HTMLElement) => {
    setTarget(item);
    // `source` anchors the menu; TypeScript does not know it yet.
    (menu.current as { showPopover(options: object): void } | null)?.showPopover({ source });
  };
  const row = (item: Conversation, excerpt?: string) => (
    <Family
      key={item.id}
      item={item}
      excerpt={excerpt}
      under={under.get(item.id) ?? []}
      state={state}
      onSelect={onSelect}
      beside={actions.beside}
      onDrag={(moving) => {
        onDrag(moving !== null);
        // What shows for it would stop the move if it came at once.
        setTimeout(() => setDragged(moving));
        if (!moving) setOver(null);
      }}
      onMenu={openMenu}
    />
  );
  const section = (part: Section) => {
    const { kind, name, items } = part;
    const key = `${kind} ${name}`;
    const project = kind === "project";
    const loose = kind === "loose";
    const few = project || loose ? FEW : MANY;
    const short = project ? baseName(name) : name;
    const newHere = loose ? t.newLoose : t.newInFolder(short);
    const open = !folded.includes(key);
    const all = apart.includes(part) || whole.includes(key) || items.length <= few + 1;
    const holds = (item: Conversation) =>
      [item, ...(under.get(item.id) ?? [])].some(({ id }) => id === state.current);
    // What the user looks at, or what has news, is never hidden.
    const shown = all
      ? items
      : items.filter((item, index) => index < few || holds(item) || strongest(state, [item, ...(under.get(item.id) ?? [])]));
    const signal = open
      ? null
      : strongest(state, items.flatMap((item) => [item, ...(under.get(item.id) ?? [])]));
    return (
      <section
        key={key}
        className={project || loose ? "project-block" : undefined}
        {...(kind === "pinned" ? drop("pinned") : kind === "group" ? drop(key) : {})}
      >
        <details
          open={open || kind === "all"}
          onToggle={(event) => {
            const now = event.currentTarget.open;
            setFolded((list) =>
              now === !list.includes(key) ? list : now ? list.filter((item) => item !== key) : [...list, key],
            );
          }}
        >
          <summary
            title={project ? name : undefined}
            hidden={kind === "all"}
            onContextMenu={(event) => {
              if (!project) return;
              event.preventDefault();
              openColours(name, event.currentTarget);
            }}
          >
            <h2>
              {project ? <ProjectName folder={name} /> : kind === "pinned" ? t.pinned : loose ? t.noProject : part.kind === "date" ? t.ages[part.name] : short}
            </h2>
            <Chevron />
            {signal && <Sign signal={signal} />}
          </summary>
          {shown.map((item) => row(item, project || loose ? undefined : placeName(item)))}
          {(!all || whole.includes(key)) && (
            <button
              className="quiet more-talks"
              onClick={() => setWhole(all ? whole.filter((item) => item !== key) : [...whole, key])}
            >
              {all ? t.showLess : t.showMore(items.length - shown.length)}
            </button>
          )}
        </details>
        {(project || loose) && (
          <span className="tools">
            {project && (
              <button
                className="quiet"
                title={t.projectOptions}
                aria-label={t.projectOptions}
                onClick={(event) => openColours(name, event.currentTarget)}
              >
                <Dots />
              </button>
            )}
            {project && (
              <button
                className="quiet"
                title={t.understandNamed(short)}
                aria-label={t.understandNamed(short)}
                onClick={() => onUnderstand(items[0]!)}
              >
                <Understand />
              </button>
            )}
            <button
              className="quiet"
              title={newHere}
              aria-label={newHere}
              onClick={() => onStart(name)}
            >
              <Plus />
            </button>
          </span>
        )}
      </section>
    );
  };

  return (
    <nav
      className="sidebar"
      aria-label={t.conversations}
      onDragOver={(event) => {
        const wanted = filing(event);
        if (wanted) event.preventDefault();
        setOver(wanted?.key ?? null);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null);
      }}
      onDrop={(event) => {
        event.preventDefault();
        filing(event)?.file();
      }}
    >
      <div className="start">
        {dragged && !dragged.pinned && !apart.some(({ kind }) => kind === "pinned") && (
          <p className="to-pin" {...drop("pinned")}>
            <Pin />
            {t.dropToPin}
          </p>
        )}
        <button aria-current={state.current === null && !page ? "page" : undefined} onClick={() => onPage(null)}>
          <Home />
          <span>{t.home}</span>
        </button>
        <button title={shortcut("search")} onClick={onFind}>
          <Search />
          <span>{t.search}</span>
        </button>
        <button aria-current={page === "library" ? "page" : undefined} onClick={() => onPage("library")}>
          <Library />
          <span>{t.library}</span>
        </button>
        <button
          aria-current={page === "archives" || away ? "page" : undefined}
          onClick={() => onPage("archives")}
        >
          <Archive />
          <span>{t.archives}</span>
        </button>
      </div>
      {actions.duplicating && (
        <p className="hint" role="status">
          {t.duplicating}
        </p>
      )}
      <div className="groups">
        {waiting.length > 0 && (
          <section className="attention" aria-label={t.homeAsking}>
            <h2>
              {t.homeAsking}
              <b>{waiting.length}</b>
            </h2>
            {waiting.map((item) => (
              <button key={item.id} onClick={() => onSelect(item.id)}>
                <strong>{item.title || t.newConversation}</strong>
                <span>{wants(state, item)}</span>
                <small>{placeName(item)}</small>
              </button>
            ))}
          </section>
        )}
        {apart.map(section)}
        <div className="rest" {...drop("list")}>
          <h3 className="label">
            <span>{list.by === "project" ? t.projects : t.conversations}</span>
            <button
              className="quiet order"
              title={t.arrangeList}
              aria-label={t.arrangeList}
              popoverTarget={ORDER_MENU}
            >
              <Arrange />
            </button>
            <button className="quiet" title={t.addProject} aria-label={t.addProject} onClick={onAdd}>
              <Plus />
            </button>
          </h3>
          {rest.map(section)}
        </div>
      </div>
      <ProjectMenu folder={painted} menu={colourMenu} onElsewhere={onElsewhere} />
      <OrderMenu list={list} />
      <NewRelease onError={onError} />
      <AgentUpdates state={state} onError={onError} />
      <UsageBar state={state} />
      <TalkMenu
        id="row-menu"
        menu={menu}
        target={target}
        working={!!target && isWorking(state.status[target.id] ?? IDLE)}
        actions={actions}
      />
    </nav>
  );
}

function ProjectMenu(props: { folder: string; menu: RefObject<HTMLDivElement | null>; onElsewhere: (folder: string) => void }) {
  const { folder, menu, onElsewhere } = props;
  const chosen = useProjectColour(folder);
  return (
    <div className="menu actions-menu" popover="auto" ref={menu} role="menu" aria-label={t.projectOptions}>
      <p>{t.projectColour}</p>
      <div className="project-colours">
        {Array.from({ length: PROJECT_COLOURS }, (_, at) => at + 1).map((colour) => (
          <button
            key={colour}
            role="menuitemradio"
            aria-checked={colour === chosen}
            aria-label={t.projectColours[colour - 1]}
            title={t.projectColours[colour - 1]}
            style={inColour(colour)}
            // The menu stays open: the name changes behind it.
            onClick={() => setProjectColour(folder, colour)}
          />
        ))}
      </div>
      <hr />
      <button
        role="menuitem"
        onClick={() => {
          menu.current?.hidePopover();
          onElsewhere(folder);
        }}
      >
        {t.elsewhere}
      </button>
    </div>
  );
}

/** It stays open: the list changes behind it. */
function OrderMenu({ list }: { list: ListOrder }) {
  const set = (change: Partial<ListOrder>) => setPreferences({ list: { ...list, ...change } });
  return (
    <div className="menu actions-menu" id={ORDER_MENU} popover="auto" role="menu" aria-label={t.arrangeList}>
      <p>{t.listBy}</p>
      {GROUPINGS.map((by) => (
        <button key={by} role="menuitemradio" aria-checked={by === list.by} onClick={() => set({ by })}>
          {t.listGroupings[by]}
        </button>
      ))}
      {/* A date is an order already. */}
      {list.by !== "date" && (
        <>
          <p>{t.listSort}</p>
          {SORTS.map((sort) => (
            <button key={sort} role="menuitemradio" aria-checked={sort === list.sort} onClick={() => set({ sort })}>
              {t.listSorts[sort]}
            </button>
          ))}
        </>
      )}
    </div>
  );
}

const SIGNALS = ["asking", "running", "unread"] as const;
type Signal = (typeof SIGNALS)[number];

function signalOf(state: State, item: Conversation): Signal | null {
  const status = state.status[item.id] ?? IDLE;
  if (isAsking(status)) return "asking";
  if (isWorking(status)) return "running";
  return state.unread.includes(item.id) ? "unread" : null;
}

/** What is folded still tells that it needs the user. */
function strongest(state: State, items: Conversation[]): Signal | null {
  const signals = items.map((item) => signalOf(state, item));
  return SIGNALS.find((signal) => signals.includes(signal)) ?? null;
}

const Sign = ({ signal }: { signal: Signal }) => (
  <i className={signal} role="img" aria-label={t.signal[signal]} title={t.signal[signal]} />
);

/** What an agent asks, in a few words. */
export function wants(state: State, item: Conversation): string {
  const { permissions, questions } = state.status[item.id] ?? IDLE;
  const title = permissions[0]?.plan ? t.approvePlan : permissions[0]?.title;
  if (title) return shorten(title, [item.folder, ...item.folders]);
  return questions.length > 0 ? t.asksQuestion : t.signal.asking;
}

/** A conversation, then those opened from it, and its questions apart and its copies, folded. */
function Family(props: {
  item: Conversation;
  excerpt: string | undefined;
  under: Conversation[];
  state: State;
  onSelect: (id: number) => void;
  beside: TalkActions["beside"];
  onDrag: (moving: Conversation | null) => void;
  onMenu: (item: Conversation, source: HTMLElement) => void;
}) {
  const { item, excerpt, state, onSelect, beside, onDrag, onMenu } = props;
  const children = props.under.filter(({ child }) => child);
  const under = props.under.filter(({ child }) => !child);
  const [open, setOpen] = useState(false);
  const holds = under.some(({ id }) => id === state.current || id === state.aside?.id);
  useEffect(() => {
    if (holds) setOpen(true);
  }, [holds]);
  const row = (one: Conversation, signal: Signal | null, words?: string) => (
    <Row
      key={one.id}
      item={one}
      excerpt={words}
      signal={signal}
      state={state}
      onSelect={(apart) => ((apart && !one.aside && beside(one)) || (() => onSelect(one.id)))()}
      onDrag={onDrag}
      onMenu={(source) => onMenu(one, source)}
    />
  );
  const asides = under.filter(({ aside }) => aside).length;
  return (
    <>
      {row(item, strongest(state, open ? [item] : [item, ...under]), excerpt)}
      {children.length > 0 && (
        <div className="under children" role="group" aria-label={t.childrenOf(item.title)}>
          {children.map((one) => row(one, signalOf(state, one)))}
        </div>
      )}
      {under.length > 0 && (
        <details className="under" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
          <summary>
            {t.family(asides, under.length - asides)}
            <Chevron />
          </summary>
          {under.map((one) => row(one, signalOf(state, one)))}
        </details>
      )}
    </>
  );
}

function Row(props: {
  item: Conversation;
  excerpt: string | undefined;
  signal: Signal | null;
  state: State;
  /** `apart`: beside the one on the screen. */
  onSelect: (apart: boolean) => void;
  onDrag: (moving: Conversation | null) => void;
  onMenu: (source: HTMLElement) => void;
}) {
  const { item, excerpt, signal, state, onSelect, onDrag, onMenu } = props;
  const more = useRef<HTMLButtonElement>(null);
  const own = signalOf(state, item);
  const work = state.work[item.id];
  // Its own news; the sign may come from what is folded under it.
  const news =
    own === "asking"
      ? wants(state, item)
      : own === "running"
        ? work
          ? shorten(say(work.doing), [item.folder, ...item.folders])
          : t.working
        : // The dot and the thick title say it: a second line would only make the list jump.
          signal && signal !== "unread" && t.signal[signal];
  const time = own === "running" ? work && Date.now() - work.since : Date.now() - item.updatedAt;
  return (
    <div
      className="row"
      onContextMenu={(event) => {
        event.preventDefault();
        onMenu(more.current!);
      }}
    >
      <button
        className={`conversation ${signal ?? ""} ${item.id === state.second?.id ? "second" : ""}`}
        title={item.title}
        aria-current={item.id === (item.aside ? state.aside?.id : state.current)}
        onClick={(event) => onSelect(event.altKey)}
        draggable={!item.aside}
        onDragStart={(event) => {
          event.dataTransfer.setData(TALK, String(item.id));
          event.dataTransfer.effectAllowed = "move";
          onDrag(item);
        }}
        onDragEnd={() => onDrag(null)}
      >
        <span className="sign">
          {item.aside ? <Apart /> : <Pair state={state} item={item} />}
        </span>
        <span className="words">
          {item.title || t.newConversation}
          {(news || excerpt) && <small className={news ? "news" : undefined}>{news || excerpt}</small>}
        </span>
        {signal && <Sign signal={signal} />}
        {time !== undefined && <time>{t.short(time)}</time>}
      </button>
      <button
        ref={more}
        className="quiet more"
        title={t.actions}
        aria-label={t.actions}
        onClick={(event) => onMenu(event.currentTarget)}
      >
        <Dots />
      </button>
    </div>
  );
}
