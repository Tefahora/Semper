import { preferences, setPreferences } from "./preferences";
import { t } from "./strings";

/** Same keys as the Claude app wherever it has one. */
export type Command =
  | "new"
  | "search"
  | "find"
  | "next"
  | "previous"
  | "waiting"
  | "allow"
  | "reject"
  | "changes"
  | "files"
  | "terminal"
  | "preview"
  | "aside"
  | "leave"
  | "view"
  | "mode"
  | "model"
  | "effort"
  | "dictate"
  | "larger"
  | "smaller"
  | "usual"
  | "settings"
  | "help";

/** `Backquote` is the key left of "1", whatever it writes. */
const USUAL: Record<Command, string> = {
  new: "Ctrl+N",
  search: "Ctrl+K",
  find: "Ctrl+F",
  next: "Ctrl+Tab",
  previous: "Ctrl+Shift+Tab",
  waiting: "Ctrl+J",
  // Yes and no, with two other keys: never by mistake.
  allow: "Ctrl+Shift+Y",
  reject: "Ctrl+Shift+N",
  changes: "Ctrl+Shift+D",
  files: "Ctrl+P",
  terminal: "Ctrl+Backquote",
  preview: "Ctrl+Shift+B",
  aside: "Ctrl+;",
  leave: "Ctrl+Alt+W",
  view: "Ctrl+O",
  mode: "Ctrl+Shift+M",
  model: "Ctrl+Shift+I",
  effort: "Ctrl+Shift+E",
  dictate: "Ctrl+D",
  larger: "Ctrl++",
  smaller: "Ctrl+-",
  usual: "Ctrl+0",
  settings: "Ctrl+,",
  help: "Ctrl+/",
};
const COMMANDS = Object.keys(USUAL) as Command[];
/** For the page that lists them: each one once. */
export const GROUPS = {
  talks: ["new", "search", "find", "next", "previous", "waiting"],
  agent: ["allow", "reject", "mode", "model", "effort", "dictate"],
  panels: ["changes", "files", "terminal", "preview", "aside", "leave"],
  display: ["view", "larger", "smaller", "usual", "settings", "help"],
} as const satisfies Record<string, Command[]>;

const labels = (): Record<Command, string> => ({
  new: t.newConversation,
  search: t.find,
  find: t.findHere,
  next: t.nextConversation,
  previous: t.previousConversation,
  waiting: t.nextWaiting,
  allow: t.allow,
  reject: t.reject,
  changes: t.changes,
  files: t.searchFile,
  terminal: t.terminal,
  preview: t.preview,
  aside: t.panels.aside,
  leave: t.leave,
  view: t.nextView,
  mode: t.chooseMode,
  model: t.chooseModel,
  effort: t.chooseEffort,
  dictate: t.dictate,
  larger: t.zoomIn,
  smaller: t.zoomOut,
  usual: t.zoomUsual,
  settings: t.settings,
  help: t.shortcuts,
});

/** Those the user chose, or the usual ones. Empty: none. */
const keysOf = (command: Command) => preferences().keys[command] ?? USUAL[command];

/** The key left of "1" on this keyboard, whatever the language. Until it is read, the usual one for the language. */
let corner = "";
const { keyboard } = (globalThis.navigator ?? {}) as { keyboard?: { getLayoutMap: () => Promise<Map<string, string>> } };
void keyboard?.getLayoutMap().then((keys) => (corner = keys.get("Backquote") ?? ""), console.warn);

/** As the keyboard names them. */
const written = (keys: string) =>
  keys.replace("Backquote", corner || t.backquote).replace("Ctrl", t.control).replace("Shift", t.shift).replace(/Arrow(Up|Down|Left|Right)/, (_, way: string) =>
    ({ Up: "↑", Down: "↓", Left: "←", Right: "→" })[way]!,
  );

interface Shortcut {
  command: Command;
  /** To be shown. Empty when it has none. */
  keys: string;
  label: string;
  /** Not the usual one. */
  changed: boolean;
}
export function shortcuts(): Shortcut[] {
  const label = labels();
  return COMMANDS.map((command) => ({
    command,
    keys: written(keysOf(command)),
    label: label[command],
    changed: keysOf(command) !== USUAL[command],
  }));
}
/** For a place that has its own search. */
export const isFind = (event: Keys) => pressed(event) === keysOf("find");
export const shortcut = (command: Command) => written(keysOf(command));

type Keys = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "shiftKey" | "altKey" | "metaKey"> & {
  target?: EventTarget | null;
};

/** What was pressed, written as in `USUAL`. Null for what is only typing, or not finished. */
export function pressed(event: Keys): string | null {
  const { key, code, ctrlKey, shiftKey, altKey, metaKey } = event;
  if (metaKey || ["Control", "Shift", "Alt", "AltGraph", "Dead", "Escape", "Unidentified"].includes(key)) return null;
  if (!ctrlKey && !altKey && !/^F\d+$/.test(key)) return null;
  const letter = /^[a-z]$/i.test(key);
  const one = key.length === 1 && code !== "Backquote";
  // AltGr reports Ctrl and Alt, and writes characters.
  if (ctrlKey && altKey && one && !/^[a-z0-9]$/i.test(key)) return null;
  const name = code === "Backquote" ? code : key === " " ? "Space" : one ? key.toUpperCase() : key;
  // Some keyboards need Shift to write "/" or a digit: the character says it all.
  const shift = shiftKey && (letter || !one);
  return `${ctrlKey ? "Ctrl+" : ""}${altKey ? "Alt+" : ""}${shift ? "Shift+" : ""}${name}`;
}

export function commandFor(event: Keys): Command | undefined {
  const keys = pressed(event);
  if (!keys) return undefined;
  // Shells use Ctrl with a letter themselves, but not to change the size.
  const typing = event.target && (event.target as Element).closest?.(".terminals .screen");
  if (typing && /^Ctrl\+[^/+0-]$/.test(keys)) return undefined;
  const having = (wanted: string) => COMMANDS.find((command) => keysOf(command) === wanted);
  // Many keyboards need Shift for "+", and French ones for "0": browsers do without.
  const plain = event.code === "Digit0" && !event.shiftKey && !event.altKey;
  return having(keys) ?? (keys === "Ctrl+=" ? having("Ctrl++") : plain ? having("Ctrl+0") : undefined);
}

/** Without them, nobody could write or close the window. */
const KEPT = ["Ctrl+C", "Ctrl+V", "Ctrl+X", "Ctrl+A", "Ctrl+Z", "Ctrl+Y", "Alt+F4", "Alt+Tab"];
export const isKept = (keys: string) => KEPT.includes(keys);

/** Without `keys`, the usual ones. Two commands never share theirs: gives the one that lost them. */
export function setShortcut(command: Command, keys: string = USUAL[command]): Command | undefined {
  const other = keys ? COMMANDS.find((one) => one !== command && keysOf(one) === keys) : undefined;
  const next = { ...preferences().keys, [command]: keys, ...(other && { [other]: "" }) };
  // Only what differs is kept: the usual ones may change.
  const own = Object.entries(next).filter(([one, value]) => value !== USUAL[one as Command]);
  setPreferences({ keys: Object.fromEntries(own) });
  return other;
}
export const resetShortcuts = () => setPreferences({ keys: {} });
