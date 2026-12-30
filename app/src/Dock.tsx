import {
  type DockviewApi,
  DockviewReact,
  type DockviewTheme,
  type IDockviewHeaderActionsProps,
  type IDockviewPanel,
  type IDockviewPanelHeaderProps,
  type IDockviewPanelProps,
} from "dockview-react";
import "dockview-react/dist/styles/dockview.css";
import { createContext, type MouseEvent, type ReactNode, type RefObject, use, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Close, Halt, Larger, panelIcon, Plus, Smaller } from "./icons";
import { type Movable, type Panel, type Place, type Saved, type Size, start, type Talking } from "./layout";
import { preferences, subscribe } from "./preferences";
import { Talk } from "./solid";
import { t } from "./strings";
import { OtherWindowButtons } from "./WindowButtons";
import { bar, subscribeBar } from "./terminalbar";
import { showTips } from "./tips";
import { applyZoom, showZoom, zoomWithWheel } from "./zoom";
import { themeText } from "./theme";

export type Menu = { panel: Movable; x: number; y: number };
type Group = DockviewApi["groups"][number];

/** What the rest of the app must know of the places. */
export interface Seen {
  /** Those that have a place, even behind another tab. */
  open: Movable[];
  /** Those the user can see now. */
  shown: Movable[];
  /** The one that has the whole room. */
  large: Movable | null;
  /** The web page beside the chat is a window of its own: something is over its place. */
  pageHidden: boolean;
}

/** The two conversations on the screen, by their place. */
type Talks = Partial<Record<Talking, { title: string; focused: boolean }>>;
/** What the list of conversations gives to who drops one of them. */
export const TALK = "application/x-semper-conversation";

export const TO = ["left", "right", "bottom", "float", "window"] as const;
export interface DockHandle {
  /** `quiet`: never in the way of what the user looks at. */
  open: (panel: Movable, quiet?: boolean) => void;
  /** Shows a conversation, if another tab is over it. */
  front: (place: Talking) => void;
  close: (panel: Panel) => void;
  move: (panel: Movable, to: (typeof TO)[number]) => void;
  enlarge: (panel: Panel, large: boolean) => void;
  /** Puts everything back as it was at first. */
  reset: () => void;
}

/** Where a closed panel comes back. */
type Home =
  | { beside: string }
  | { edge: "left" | "right"; width: number }
  | { next: string; direction: "above" | "below" | "left" | "right"; width: number; height: number };

const Contents = createContext<{
  panels: Partial<Record<Place, ReactNode>>;
  onMenu: (menu: Menu) => void;
  onClose: (panel: Movable) => void;
  talks: Talks;
  onFocus: (place: Talking) => void;
  onLeave: (place: Talking) => void;
  useful: Place[];
}>({ useful: [], panels: {}, onMenu: () => {}, onClose: () => {}, talks: {}, onFocus: () => {}, onLeave: () => {} });

const components = {
  panel: ({ api }: IDockviewPanelProps) => (
    <div className="slot" data-panel={api.id}>
      {use(Contents).panels[api.id as Place] ?? <p className="hint nothing">{t.nothingHere}</p>}
    </div>
  ),
};

/** The menus are in the main window. */
function pointOf(event: MouseEvent) {
  const { screenX, screenY } = event;
  const away = event.view !== (window as unknown as typeof event.view);
  if (!away) return { x: event.clientX, y: event.clientY };
  // The screen does not follow the size of the app.
  const scale = preferences().zoom / 100;
  return { x: (screenX - window.screenX) / scale, y: (screenY - window.screenY) / scale };
}

function Tab({ api }: IDockviewPanelHeaderProps) {
  const { onMenu, onClose, talks, onFocus, onLeave, useful } = use(Contents);
  const terminal = useSyncExternalStore(subscribeBar, bar);
  if (api.id === "chat" || api.id === "beside") {
    const place = api.id;
    const talk = talks[place];
    const name = talk?.title ?? t.conversation;
    return (
      <div
        className={`dock-tab talk-tab ${talk && !talk.focused ? "other" : ""}`}
        title={name}
        onPointerDown={() => onFocus(place)}
        onContextMenu={(event) => {
          event.preventDefault();
          if (place === "beside") onMenu({ panel: place, ...pointOf(event) });
        }}
        onAuxClick={(event) => event.button === 1 && talks.beside && onLeave(place)}
      >
        <Talk />
        <span>{name}</span>
        {talks.beside && (
          <button
            className="quiet"
            aria-label={`${t.close} ${name}`}
            title={t.leave}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => onLeave(place)}
          >
            <Close />
          </button>
        )}
      </div>
    );
  }
  const panel = api.id as Panel;
  const Icon = panelIcon[panel];
  const name = (panel === "terminal" && terminal?.name) || t.panels[panel];
  return (
    <div
      className={`dock-tab ${useful.includes(panel) ? "" : "nothing"}`}
      title={`${name} (${t.panelHint})`}
      onContextMenu={(event) => {
        event.preventDefault();
        onMenu({ panel, ...pointOf(event) });
      }}
      onAuxClick={(event) => event.button === 1 && onClose(panel)}
    >
      <Icon />
      <span>{name}</span>
      <button
        className="quiet"
        aria-label={`${t.close} ${t.panels[panel]}`}
        // Not the beginning of a move.
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => onClose(panel)}
      >
        <Close />
      </button>
    </div>
  );
}

/** The buttons of the only terminal. With several, they are beside their names. */
function TerminalButtons({ activePanel }: IDockviewHeaderActionsProps) {
  const terminal = useSyncExternalStore(subscribeBar, bar);
  if (activePanel?.id !== "terminal" || !terminal) return null;
  return (
    <>
      <button className="quiet enlarge" title={t.newTerminal} aria-label={t.newTerminal} onClick={terminal.add}>
        <Plus />
      </button>
      <button className="quiet enlarge" title={t.endTerminal} aria-label={t.endTerminal} onClick={terminal.end}>
        <Halt />
      </button>
    </>
  );
}

const Actions = (props: IDockviewHeaderActionsProps) => (
  <div className="dock-actions">
    <TerminalButtons {...props} />
    <Enlarge {...props} />
  </div>
);

/** At the end of the tabs of each place. */
function Enlarge({ api, containerApi, group }: IDockviewHeaderActionsProps) {
  const [large, setLarge] = useState(api.isMaximized());
  const [place, setPlace] = useState(api.location.type);
  useEffect(() => {
    const listeners = [
      containerApi.onDidMaximizedGroupChange(() => setLarge(api.isMaximized())),
      api.onDidLocationChange(({ location }) => setPlace(location.type)),
    ];
    return () => listeners.forEach((listener) => listener.dispose());
  }, [api, containerApi, group]);
  const other = place === "popout" ? group.element.ownerDocument.defaultView : null;
  // The one of its window that is in the corner, where the buttons of a window are.
  const [corner, setCorner] = useState(false);
  useEffect(() => {
    if (!other) return;
    const look = () => {
      const { top, right } = group.element.getBoundingClientRect();
      setCorner(top < 20 && right > other.innerWidth - 20);
    };
    look();
    const listener = containerApi.onDidLayoutChange(() => other.requestAnimationFrame(look));
    other.addEventListener("resize", look);
    return () => {
      listener.dispose();
      other.removeEventListener("resize", look);
    };
  }, [other, containerApi, group]);
  if (other) return corner && <OtherWindowButtons of={other} />;
  if (place !== "grid") return null;
  const name = large ? t.narrow : t.widen;
  return (
    <button
      className="quiet enlarge"
      title={name}
      aria-label={name}
      onClick={() => (large ? api.exitMaximized() : api.maximize())}
    >
      {large ? <Smaller /> : <Larger />}
    </button>
  );
}

const THEME: DockviewTheme = {
  name: "semper",
  className: "dockview-theme-semper",
  gap: 6,
  dndOverlayMounting: "absolute",
  dndPanelOverlay: "group",
};

const box = (group: Group) => group.element.getBoundingClientRect();
// One that waits for its own window is nowhere yet.
const inGrid = (group: Group) => group.api.location.type === "grid" && group.element.isConnected;

/** Places the conversation and the panels: beside each other, behind each other, or in windows of
    their own. One that moves keeps its state: its page, its terminal, what is typed in it. */
export function Dock(props: {
  handle: RefObject<DockHandle | null>;
  panels: Partial<Record<Place, ReactNode>>;
  /** Those that have something to show now. The others keep their place. */
  useful: Place[];
  /** The layout to begin with, if the user made one. */
  first: Saved | undefined;
  onSeen: (seen: Seen) => void;
  /** The user, or an agent, changed the layout. */
  onSave: (saved: Saved) => void;
  onClose: (panel: Movable) => void;
  talks: Talks;
  /** The user goes to this conversation. */
  onFocus: (place: Talking) => void;
  onLeave: (place: Talking) => void;
  /** One of the list was dropped: on another one, or `null` beside it. */
  onTalk: (id: number, on: Talking | null) => void;
  /** While a panel moves: nothing may cover the interface. */
  onMoving: (moving: boolean) => void;
  onMenu: (menu: Menu) => void;
}) {
  const { handle, panels, onMenu, onClose, talks, onFocus, onLeave } = props;
  const frame = useRef<HTMLDivElement>(null);
  const dock = useRef<{ api: DockviewApi; tidy: () => void } | null>(null);
  const latest = useRef(props);
  latest.current = props;
  useEffect(() => dock.current?.tidy(), [props.useful.join(), talks.chat?.title, talks.beside?.title]);

  const nameOf = (id: string) =>
    latest.current.talks[id as Talking]?.title ?? (id === "chat" ? t.conversation : t.panels[id as Movable]);

  const begin = (api: DockviewApi) => {
    const homes = new Map<Movable, Home>();
    /** The groups that have nothing to show, and the size they had. */
    let hidden = new Map<string, Size>();
    /** Tabs that had nothing to show, and the one in front instead, by group. */
    const replaced = new Map<string, { panel: string; by: string }>();
    /** Nothing that happens now is a choice of the user. */
    let busy = false;
    let later: ReturnType<typeof setTimeout> | undefined;
    const chat = () => api.getPanel("chat")!;

    /** The conversation takes the room that others leave, and gives the room they ask: they keep the
        size the user gave them. The library has this for its other parts, and no way to ask for it here. */
    const known = new WeakMap<object, unknown>();
    const yields = () => {
      const { useful } = latest.current;
      // In a small window, the list is not there to give its room to the conversation.
      const least = useful.includes("conversations") || useful.includes("beside") ? 300 : 400;
      for (const group of api.groups) {
        const it = group as unknown as { _priority?: "high" };
        const first = group === chat().group ? "high" : undefined;
        const talks = first || group === api.getPanel("beside")?.group ? least : 0;
        if (it._priority === first && known.get(group) === talks) continue;
        known.set(group, talks);
        it._priority = first;
        // It must stay readable. This also tells the places around it, that remember the old priority.
        group.api.setConstraints(
          talks ? { minimumWidth: talks, minimumHeight: 180 } : { minimumWidth: 220, minimumHeight: 100 },
        );
      }
    };

    /** Before a change. The library then gives everyone an equal part: `settle` undoes it. */
    let sizes = new Map<string, Size>();
    /** The widths the user gave: a window that was small for a moment does not take them away. */
    let wanted = new Map<string, Size>();
    const remember = () => {
      wanted = new Map([...wanted, ...sizesNow()]);
    };
    /** The library rounds: what it moved by a pixel is still the size asked for, or a place grows at each opening. */
    const sizeOf = ({ id, api: { width, height } }: Group) => {
      const asked = wanted.get(id);
      const kept = (now: number, then?: number) => (then !== undefined && Math.abs(now - then) <= 1 ? then : now);
      return [id, { width: kept(width, asked?.width), height: kept(height, asked?.height) }] as const;
    };
    /** The group that gives half of its room to what is dropped on it. */
    let giving: string | undefined;
    /** The panel that moves: its size there is not the one it had. */
    let moved: string | undefined;
    const sizesNow = () => api.groups.filter((group) => inGrid(group) && group.api.isVisible).map(sizeOf);
    const settle = () => {
      const talk = box(chat().group);
      // Twice: one that comes back to its size may have to wait for the room of another.
      for (let pass = 0; pass < 2; pass++) {
        for (const group of api.groups) {
          const before = sizes.get(group.id);
          if (!before || group.id === moved || !inGrid(group) || !group.api.isVisible || group === chat().group) continue;
          const { width, height } = group.api;
          const place = box(group);
          // It shares the column, or the row, of the conversation: it follows.
          const column = place.left < talk.right && place.right > talk.left;
          const row = place.top === talk.top && place.bottom === talk.bottom;
          const wrong = (now: number, then: number) =>
            group.id === giving ? now > then + 1 : Math.abs(now - then) > 1;
          if (!column && wrong(width, before.width)) group.api.setSize({ width: before.width });
          if (!row && wrong(height, before.height)) group.api.setSize({ height: before.height });
        }
      }
    };

    const resize = (group: Group, size: Partial<Size>) => {
      group.api.setSize(size);
      sizes.delete(group.id);
      settle();
      // A new place was seen with the equal part that the library gives first.
      const { width, height } = group.api;
      wanted.set(group.id, { width, height, ...size });
    };

    /** The two conversations get as much room, when they are next to each other. */
    const share = () => {
      const group = api.getPanel("beside")?.group;
      if (!group || group === chat().group || !inGrid(group) || !group.api.isVisible) return;
      const [one, other] = [box(chat().group), box(group)];
      if (one.top === other.top) resize(group, { width: (one.width + other.width) / 2 });
      else if (one.left === other.left) resize(group, { height: (one.height + other.height) / 2 });
    };
    let two = false;

    const look = () => {
      const page = api.getPanel("preview");
      const under = () => {
        const place = box(page!.group);
        const over = (element: Element) => {
          const { left, right, top, bottom } = element.getBoundingClientRect();
          return left < place.right && right > place.left && top < place.bottom && bottom > place.top;
        };
        return (
          api.groups.some(
            (group) =>
              group.api.location.type === "floating" && group !== page!.group && over(group.element),
          ) || [...document.querySelectorAll(".dv-tabs-overflow-container")].some(over)
        );
      };
      const ids = (list: IDockviewPanel[]) =>
        list.map((panel) => panel.id).filter((id) => id !== "chat") as Movable[];
      latest.current.onSeen({
        open: ids(api.panels),
        shown: ids(api.panels.filter((panel) => panel.api.isVisible)),
        large: (ids(api.panels.filter((panel) => panel.api.isMaximized() && panel.api.isVisible))[0] ?? null),
        pageHidden:
          !!page && (!page.api.isVisible || page.api.location.type === "popout" || under()),
      });
      for (const panel of api.panels) {
        const name = nameOf(panel.id);
        if (panel.title !== name) panel.api.setTitle(name);
      }
      for (const { group, window: other } of api.getPopouts()) {
        if (group.activePanel?.title) other.document.title = group.activePanel.title;
      }
      // It follows its place once everything is there.
      requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
    };
    const save = () => {
      if (busy) return;
      if (!api.hasMaximizedGroup()) remember();
      clearTimeout(later);
      later = setTimeout(flush, 300);
    };
    const whole = (): Saved => ({ ...api.toJSON(), sizes: Object.fromEntries([...sizesNow(), ...hidden]) });
    const flush = () => {
      if (later === undefined) return;
      clearTimeout(later);
      later = undefined;
      // One panel with the whole room is for a moment, not a layout.
      if (!api.hasMaximizedGroup()) latest.current.onSave(whole());
    };
    const quietly = (work: () => void) => {
      const before = busy;
      busy = true;
      try {
        work();
      } finally {
        busy = before;
      }
    };

    /** Everyone gets the width the user gave, as far as there is room. */
    const widths = () => {
      const talk = box(chat().group);
      for (const group of api.groups) {
        const width = wanted.get(group.id)?.width;
        if (!width || group === chat().group || !inGrid(group) || !group.api.isVisible) continue;
        const place = box(group);
        const column = place.left < talk.right && place.right > talk.left;
        if (!column && Math.abs(group.api.width - width) > 1) quietly(() => group.api.setSize({ width }));
      }
    };
    const showAll = (as: typeof sizes) => {
      for (const group of api.groups) if (inGrid(group)) group.api.setVisible(true);
      sizes = as;
      settle();
    };
    /** A place where nothing has something to show gives its room. */
    const tidy = () =>
      quietly(() => {
        yields();
        const some = new Set<string>(latest.current.useful);
        const empty = (group: Group) => !group.panels.some((panel) => some.has(panel.id));
        for (const group of api.groups) {
          const front = group.activePanel;
          if (!front) continue;
          const show = (panel: IDockviewPanel) => {
            // The one that comes instead did not ask for the whole room.
            if (api.hasMaximizedGroup() && front.api.isMaximized()) api.exitMaximizedGroup();
            group.model.openPanel(panel, { skipSetGroupActive: true });
          };
          const before = replaced.get(group.id);
          if (!some.has(front.id)) {
            const next = group.panels.find((panel) => some.has(panel.id));
            if (!next) continue;
            replaced.set(group.id, { panel: before?.panel ?? front.id, by: next.id });
            show(next);
          } else if (before && before.by !== front.id) replaced.delete(group.id);
          else if (before && some.has(before.panel)) {
            replaced.delete(group.id);
            const back = group.panels.find((panel) => panel.id === before.panel);
            if (back) show(back);
          }
        }
        const wrong = api.groups.filter((group) => {
          if (inGrid(group)) return group.api.isVisible === empty(group);
          group.element.closest(".dv-resize-container")?.classList.toggle("nothing", empty(group));
          return false;
        });
        if (wrong.length > 0) {
          if (api.hasMaximizedGroup()) api.exitMaximizedGroup();
          // `sizes`: for one that the library has just hidden.
          showAll(new Map([...sizes, ...sizesNow(), ...hidden]));
          const without = api.groups.filter((group) => inGrid(group) && empty(group));
          hidden = new Map(without.map(sizeOf));
          for (const group of without) group.api.setVisible(false);
          widths();
        }
        for (const group of api.groups) {
          // Everyone knows what they are. One that floats is moved by its name.
          const alone =
            group.panels.length === 1 &&
            ((group.panels[0]!.id === "chat" && !some.has("beside")) || (group.panels[0]!.id === "conversations" && inGrid(group)));
          if (group.header.hidden !== alone) group.header.hidden = alone;
        }
        if (some.has("beside") && !two) share();
        two = some.has("beside");
        look();
      });

    const load = (saved?: Saved) => {
      flush();
      const { clientWidth: width, clientHeight: height } = frame.current!;
      const put = (layout: Saved) => {
        // The library may not have measured its frame yet.
        api.layout(width, height, true);
        api.fromJSON(layout, { reuseExistingPanels: true });
        yields();
        api.layout(width, height, true);
      };
      quietly(() => {
        try {
          put(saved ?? start(width, height));
        } catch (problem) {
          console.warn("layout", problem);
          put(start(width, height));
        }
        hidden = new Map();
        showAll(new Map(Object.entries(saved?.sizes ?? {})));
        tidy();
        wanted = new Map([...sizesNow(), ...Object.entries(saved?.sizes ?? {})]);
      });
    };

    const homeOf = (panel: IDockviewPanel): Home | undefined => {
      const { group } = panel;
      const other = group.panels.find((item) => item !== panel);
      if (other) return { beside: other.id };
      if (!inGrid(group)) return;
      const { left, right, height: tall } = box(group);
      const { width, height } = group.api;
      const all = frame.current!.getBoundingClientRect();
      if (tall > all.height - 4) {
        if (left < all.left + 4) return { edge: "left", width };
        if (right > all.right - 4) return { edge: "right", width };
      }
      for (const [way, direction] of [
        ["up", "below"],
        ["down", "above"],
        ["left", "right"],
        ["right", "left"],
      ] as const) {
        const next = api.adjacentGroupInDirection(group, way)?.panels[0];
        if (next) return { next: next.id, direction, width, height };
      }
    };

    const open: DockHandle["open"] = (panel, quiet = false) => {
      const there = api.getPanel(panel);
      if (there) {
        if (quiet) return;
        if (api.hasMaximizedGroup() && !there.api.isMaximized()) api.exitMaximizedGroup();
        return there.api.setActive();
      }
      if (api.hasMaximizedGroup()) {
        if (quiet) return;
        api.exitMaximizedGroup();
      }
      const add = (position: object, size?: { width: number } | { height: number }) => {
        const near = "referencePanel" in position ? api.getPanel(position.referencePanel as string) : undefined;
        giving = near?.group.id;
        const added = api.addPanel({
          id: panel,
          component: "panel",
          title: nameOf(panel),
          renderer: "always",
          inactive: quiet,
          position,
        } as Parameters<typeof api.addPanel>[0]);
        if (size) {
          resize(added.group, size);
        }
        // The user writes there: it needs more than a narrow column.
        if (panel === "aside" && inGrid(added.group) && added.group.api.width < 340) {
          resize(added.group, { width: 420 });
        }
        giving = undefined;
      };
      const home = homes.get(panel);
      if (home && "beside" in home && api.getPanel(home.beside)) {
        return add({ referencePanel: home.beside, direction: "within" });
      }
      if (home && "edge" in home) return add({ direction: home.edge }, { width: home.width });
      if (home && "next" in home && api.getPanel(home.next)) {
        const { direction, width, height } = home;
        const across = direction === "left" || direction === "right";
        return add({ referencePanel: home.next, direction }, across ? { width } : { height });
      }
      if (panel === "beside") {
        const { width } = chat().group.api;
        return add({ referencePanel: "chat", direction: "right" }, { width: (width - THEME.gap!) / 2 });
      }
      if (panel === "conversations") return add({ direction: "left" }, { width: 270 });
      if (panel === "terminal") {
        return add({ referencePanel: "chat", direction: "below" }, { height: 250 });
      }
      // Beside the conversation: under what is there, then behind it.
      const beside = api.groups.filter(
        (group) =>
          inGrid(group) &&
          group.api.isVisible &&
          !group.panels.some((item) => ["chat", "beside", "conversations", "terminal"].includes(item.id)),
      );
      const last = beside.at(-1);
      if (!last) return add({ direction: "right" }, { width: 460 });
      const under = beside.length === 1 && !quiet;
      add(
        { referencePanel: last.panels[0]!.id, direction: under ? "below" : "within" },
        under ? { height: last.api.height / 2 } : undefined,
      );
    };

    handle.current = {
      open,
      front: (place) => {
        const panel = api.getPanel(place);
        if (panel && !panel.api.isVisible) panel.api.setActive();
      },
      reset: () => load(),
      close: (id) => {
        const panel = api.getPanel(id);
        if (!panel) return;
        // The one behind it did not ask for the whole place, and that is not its place either.
        if (panel.api.isMaximized() && panel.api.isVisible) panel.api.exitMaximized();
        const home = homeOf(panel);
        if (home) homes.set(id, home);
        panel.api.close();
      },
      move: (id, to) => {
        if (!api.getPanel(id)) open(id);
        const panel = api.getPanel(id)!;
        if (api.hasMaximizedGroup()) api.exitMaximizedGroup();
        moved = panel.group.panels.length === 1 ? panel.group.id : undefined;
        if (to === "window") void api.addPopoutGroup(panel);
        else if (to === "float") {
          const { width, height } = frame.current!.getBoundingClientRect();
          const size = { width: Math.min(480, width * 0.8), height: Math.min(400, height * 0.8) };
          api.addFloatingGroup(panel, { ...size, x: (width - size.width) / 2, y: (height - size.height) / 2 });
        } else if (to === "bottom") panel.api.moveTo({ group: chat().group, position: "bottom" });
        else {
          // One step: the new place is empty for a moment, and an empty place is hidden.
          sizes = new Map(sizesNow());
          busy = true;
          const group = api.addGroup({ direction: to });
          panel.api.moveTo({ group });
          busy = false;
          yields();
          resize(group, { width: to === "left" ? 270 : 460 });
          tidy();
          save();
        }
      },
      enlarge: (id, large) => {
        const panel = api.getPanel(id);
        if (large) {
          panel?.api.setActive();
          panel?.api.maximize();
        } else if (api.hasMaximizedGroup()) api.exitMaximizedGroup();
      },
    };

    api.onWillMutateLayout(() => {
      if (busy || api.hasMaximizedGroup()) return;
      sizes = new Map(sizesNow());
    });
    api.onDidMutateLayout(({ kind, origin }) => {
      if (kind !== "load") latest.current.onMoving(false);
      if (busy || api.hasMaximizedGroup()) return;
      yields();
      settle();
      if (origin === "user") giving = undefined;
      if (kind !== "add") moved = undefined;
      if (kind === "maximize") return;
      tidy();
      save();
    });
    api.onDidLayoutChange(look);
    api.onDidActivePanelChange(look);
    api.onDidMaximizedGroupChange(look);

    const drag = ({ nativeEvent, ...from }: { nativeEvent: Event; panel?: IDockviewPanel; group?: Group }) => {
      const group = from.group ?? from.panel?.group;
      moved = from.group || group?.panels.length === 1 ? group?.id : undefined;
      latest.current.onMoving(true);
      // It may begin in another window, and its tab may be gone at the end.
      nativeEvent.target?.addEventListener("dragend", () => latest.current.onMoving(false), { once: true });
    };
    api.onWillDragPanel(drag);
    api.onWillDragGroup(drag);
    // The web page cannot leave this window.
    api.onWillDrop((event) => {
      giving = event.group?.id;
      const id = event.getData()?.panelId;
      const from = event.getData()?.groupId;
      const page = id ? id === "preview" : api.getGroup(from ?? "")?.panels.some((panel) => panel.id === "preview");
      if (page && event.group?.api.location.type === "popout") event.preventDefault();
    });

    // One of the list of conversations.
    api.onUnhandledDragOver((event) => {
      const { dataTransfer, target } = event.nativeEvent as DragEvent;
      // The list files it by itself.
      if (target instanceof Element && target.closest(".sidebar")) return;
      if (dataTransfer?.types.includes(TALK)) event.accept();
    });
    api.onDidDrop(({ nativeEvent, group, position }) => {
      const id = Number((nativeEvent as DragEvent).dataTransfer?.getData(TALK));
      if (!id) return;
      const on = group?.activePanel?.id;
      if (position === "center") return latest.current.onTalk(id, on === "chat" || on === "beside" ? on : null);
      latest.current.onTalk(id, null);
      // There are two now: the new one goes where the user dropped it.
      const panel = api.getPanel("beside");
      if (!panel || !group || panel.group === group) return;
      giving = group.id;
      panel.api.moveTo({ group, position });
      share();
      giving = undefined;
    });

    // A window of its own has the colours, the keys and the name of this one.
    const dress = (other: Window) => {
      const { document: page } = other;
      let style = page.querySelector("style#theme");
      if (!style) {
        style = page.createElement("style");
        style.id = "theme";
        page.head.append(style);
      }
      style.textContent = themeText();
      page.documentElement.classList.add("own-window");
      page.documentElement.style.cssText = document.documentElement.style.cssText;
      page.documentElement.classList.toggle("still", preferences().still);
    };
    api.onDidAddPopoutGroup(({ window: other }) => {
      dress(other);
      void applyZoom().catch(console.warn);
      zoomWithWheel(other);
      showZoom(other);
      showTips(other);
      other.document.documentElement.lang = document.documentElement.lang;
      other.addEventListener("keydown", (event) => {
        if (event.defaultPrevented) return;
        const { key, code, ctrlKey, shiftKey, altKey, metaKey, repeat } = event;
        const same = { key, code, ctrlKey, shiftKey, altKey, metaKey, repeat, cancelable: true };
        if (!window.dispatchEvent(new KeyboardEvent("keydown", same))) event.preventDefault();
      });
    });
    subscribe(() => api.getPopouts().forEach((item) => dress(item.window)));

    frame.current!.addEventListener("pointerup", (event) => {
      if ((event.target as Element).closest(".dv-sash")) save();
    });
    new ResizeObserver(() =>
      // After the library has done its own part.
      requestAnimationFrame(() => {
        if (!api.hasMaximizedGroup()) widths();
      }),
    ).observe(frame.current!);
    // The list of the tabs that do not fit.
    window.addEventListener("click", () => requestAnimationFrame(look));
    window.addEventListener("pagehide", flush);

    dock.current = { api, tidy };
    load(latest.current.first);
  };

  return (
    <Contents value={{ panels, onMenu, onClose, talks, onFocus, onLeave, useful: props.useful }}>
      <div className="dock" ref={frame}>
        <DockviewReact
          theme={THEME}
          components={components}
          defaultTabComponent={Tab}
          rightHeaderActionsComponent={Actions}
          defaultRenderer="always"
          proportionalLayout={false}
          popoutUrl="/popout.html"
          getAnnouncement={({ kind, panel }) => (panel?.title ? t.said[kind](panel.title) : null)}
          onReady={({ api }) => begin(api)}
        />
      </div>
    </Contents>
  );
}
