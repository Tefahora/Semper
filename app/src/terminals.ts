import { openUrl } from "@tauri-apps/plugin-opener";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { type ITheme, Terminal } from "@xterm/xterm";
import { api } from "./api";
import { fileFinder, type FileLink } from "./links";
import { fontOf, preferences, subscribe as onPreferences } from "./preferences";
import { filesAt, whatRuns } from "./printed";
import { commandFor, isFind } from "./shortcuts";
import { palette } from "./theme";
import { told } from "./told";

/** A running shell. It lives on when its panel or its conversation is hidden. */
export interface Session {
  key: number;
  conversation: number;
  term: Terminal;
  /** What runs in it, when it tells. */
  name: string | null;
  /** Set by the panel: the user wants to find words in it. */
  find: { current: () => void };
  fit: FitAddon;
  element: HTMLDivElement;
  /** Its number in the core, once started. */
  id: Promise<number>;
  /** Its panel must show it, once. */
  wanted?: boolean;
}

let sessions: Session[] = [];
let last = 0;
const { subscribe, tell } = told();
export { subscribe };

export const list = () => sessions;
function update(next: Session[]) {
  sessions = next;
  tell();
}

/** In the order of `Palette.ansi`. */
const ANSI = ["", "bright"].flatMap((bright) =>
  ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"].map((name) =>
    bright ? bright + name[0]!.toUpperCase() + name.slice(1) : name,
  ),
);

const dark = window.matchMedia("(prefers-color-scheme: dark)");
function theme(): ITheme {
  const style = getComputedStyle(document.documentElement);
  const color = (name: string) => style.getPropertyValue(name).trim();
  const { light, dark: night } = preferences();
  const { ansi } = dark.matches ? palette(night, "dark") : palette(light, "light");
  return {
    ...Object.fromEntries(ANSI.map((name, index) => [name, ansi[index]])),
    background: color("--side"),
    foreground: color("--ink"),
    cursor: color("--ink"),
    cursorAccent: color("--side"),
    selectionBackground: color("--bubble"),
  };
}
/** The words that are found are selected: as visible as in a conversation. */
export function showFound(term: Terminal, on: boolean) {
  const style = getComputedStyle(document.documentElement);
  const color = (name: string) => style.getPropertyValue(name).trim();
  term.options.theme = on ? { ...theme(), selectionBackground: color("--primary"), selectionForeground: color("--on-primary") } : theme();
}
dark.addEventListener("change", () => {
  for (const { term } of sessions) term.options.theme = theme();
});

onPreferences(() => {
  for (const { term, fit } of sessions) {
    term.options.theme = theme();
    const { family, size } = fontOf("terminal");
    if (term.options.fontSize === size && term.options.fontFamily === family) continue;
    term.options.fontSize = size;
    term.options.fontFamily = family;
    fit.fit();
  }
});

/** Keys that leave the shell alone. Returns false when it must not see them. */
function keys(term: Terminal, event: KeyboardEvent, find: () => void): boolean {
  // A program that takes the whole screen has its own search.
  if (isFind(event) && term.buffer.active.type === "normal") {
    event.preventDefault();
    if (event.type === "keydown") find();
    return false;
  }
  if (commandFor(event)) return false;
  if (!event.ctrlKey || event.altKey || event.type !== "keydown") return true;
  const key = event.key.toLowerCase();
  if (key === "c" && term.hasSelection()) {
    event.preventDefault();
    void navigator.clipboard.writeText(term.getSelection());
    term.clearSelection();
    return false;
  }
  // The browser pastes, and xterm.js receives the text.
  return key !== "v";
}

function link(_: MouseEvent, address: string) {
  if (/^https?:/i.test(address)) void openUrl(address);
}

/** How long the list of the files of a project is taken as it is. */
const FRESH = 10_000;

/** Files that a program names open with a click, at their line. */
function linkFiles(term: Terminal, place: Place) {
  let find: ReturnType<typeof fileFinder> | null = null;
  let read = -Infinity;
  let reading: Promise<unknown> | null = null;
  const refresh = () => {
    if (performance.now() - read < FRESH) return;
    reading ??= api
      .files(place.conversation)
      .then((files) => (find = fileFinder(files, place.folder)), console.warn)
      .finally(() => {
        read = performance.now();
        reading = null;
      });
  };
  term.registerLinkProvider({
    provideLinks: (row, tell) => {
      const answer = () => {
        const files = find ? filesAt(term, row - 1, find) : [];
        tell(files.map(({ range, link }) => ({ range, text: link.path, activate: () => place.onFile(link) })));
      };
      refresh();
      if (find || !reading) answer();
      else void reading.then(answer);
    },
  });
}

interface Place {
  conversation: number;
  folder: string;
  /** Where it starts, if not in `folder`: relative to it, or another folder of the project. */
  within?: string;
  onFile: (link: FileLink) => void;
  /** In place of a shell, an agent that signs the user in. */
  signIn?: { agent: string; way: string };
}

export function open(place: Place, onError: (error: string) => void, shell = preferences().shell): Session {
  const { conversation } = place;
  const term = new Terminal({
    fontFamily: fontOf("terminal").family,
    fontSize: fontOf("terminal").size,
    lineHeight: 1.35,
    cursorStyle: "bar",
    cursorWidth: 2,
    cursorInactiveStyle: "bar",
    scrollback: 5000,
    minimumContrastRatio: 4.5,
    // The text of these links can be anything: the pointer shows where they go.
    linkHandler: {
      activate: link,
      hover: (_, address) => void (term.element!.title = address),
      // Empty, and not without: `tips.ts` would write the last one again.
      leave: () => void (term.element!.title = ""),
    },
    theme: theme(),
    // Windows redraws its lines itself after a change of width.
    windowsPty: { backend: "conpty" },
  });
  // With Ctrl, it changes the size of the app.
  term.attachCustomWheelEventHandler((event) => !event.ctrlKey);
  const fit = new FitAddon();
  term.loadAddon(fit);
  term.loadAddon(new WebLinksAddon(link));
  if (conversation) linkFiles(term, place);
  const find = { current: () => {} };
  term.attachCustomKeyEventHandler((event) => {
    // In a page and not in a panel, this is the way out with the keyboard.
    if (!place.conversation && event.key === "Tab" && event.shiftKey) return false;
    return keys(term, event, () => find.current());
  });
  const element = document.createElement("div");
  element.className = "screen";

  const key = ++last;
  const remove = () => {
    update(sessions.filter((session) => session.key !== key));
    term.dispose();
  };
  const show = (bytes: Uint8Array) => {
    if (bytes.length === 0) return remove();
    term.write(bytes, () => void id.then((id) => api.shownTerminal(id, bytes.length)));
  };
  const { signIn } = place;
  const id: Promise<number> = signIn
    ? api.openSignIn(signIn.agent, signIn.way, term.cols, term.rows, show)
    : api.openTerminal(conversation, place.within ?? "", shell, term.cols, term.rows, show);
  id.catch((problem) => {
    remove();
    onError(String(problem));
  });
  const running = (work: (id: number) => Promise<unknown>) =>
    void id.then(work).catch(console.warn);
  term.onData((text) => running((id) => api.writeTerminal(id, text)));
  term.onResize(({ cols, rows }) => running((id) => api.resizeTerminal(id, cols, rows)));

  term.onTitleChange((title) => {
    const name = whatRuns(title);
    update(sessions.map((session) => (session.key === key && session.name !== name ? { ...session, name } : session)));
  });

  const session: Session = { key, conversation, term, name: null, find, fit, element, id };
  update([...sessions, session]);
  return session;
}

/** Writes a command in a new terminal that comes to the front. Only the user runs it. */
export function write(place: Place, command: string, onError: (error: string) => void) {
  const session = open(place, onError);
  session.wanted = true;
  void session.id.then((id) => api.writeTerminal(id, command)).catch(console.warn);
}

/** Ends the shell and what runs in it. Its tab goes once that is done. */
export function close(session: Session) {
  void session.id.then(api.closeTerminal).catch(console.warn);
}
