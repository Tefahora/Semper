import { getCurrentWindow } from "@tauri-apps/api/window";
import { useSyncExternalStore } from "react";
import { type Language, speak } from "./strings";
import { paint } from "./theme";
import { keep, stored } from "./storage";
import { told } from "./told";

/** How the app looks and behaves on this computer. */
export interface Preferences {
  theme: "system" | "light" | "dark";
  /** Names of palettes, one for each mode. */
  light: string;
  dark: string;
  /** Of the interface. How agents answer is another setting. */
  language: "system" | Language;
  fonts: Record<Zone, Font>;
  /** Of everything in the windows of the app, in percent. */
  zoom: number;
  /** The widest that the text of a conversation can be. */
  width: Width;
  /** Nothing slides or turns, even if Windows allows it. */
  still: boolean;
  /** What sends a message. The other one starts a new line. */
  send: "enter" | "ctrl";
  /** Of the terminals. Empty: the best one of this computer. */
  shell: string;
  /** Tells when an agent is done, or stopped. */
  notifyDone: boolean;
  /** Tells when an agent waits for the user. */
  notifyAsking: boolean;
  /** Both make a sound. */
  notifySound: boolean;
  /** Keeps the computer awake while an agent works. */
  awake: boolean;
  /** How much of the work of the agent a conversation shows. */
  view: View;
  /** By account (`accounts.ts`): whether its usage is always or never in the sidebar. The others are when they served today. */
  usage: Record<string, "always" | "never">;
  /** By agent, and `semper`: the version that the user does not want to be told of. */
  skipped: Record<string, string>;
  /** The colour of each project, by its folder: a number of `projectColours`. */
  projects: Record<string, number>;
  /** How the list of conversations is arranged, under what the user put apart. */
  list: ListOrder;
  files: FileOptions;
  /** Shortcuts of the user, by command. Empty: none. */
  keys: Record<string, string>;
}

/** How the files of a project are shown. */
interface FileOptions {
  /** The folders stay beside the file that is read. */
  tree: boolean;
  /** On its right. */
  right: boolean;
  /** Also those that Git does not follow. */
  ignored: boolean;
  /** A long line goes on under itself. */
  wrap: boolean;
}

export const GROUPINGS = ["project", "date", "none"] as const;
export const SORTS = ["recent", "name"] as const;
export interface ListOrder {
  by: (typeof GROUPINGS)[number];
  /** Of the projects, or of the conversations when nothing groups them. */
  sort: (typeof SORTS)[number];
}

/** In rem, so that a line keeps as many letters whatever their size. */
export const WIDTHS = { narrow: 48, medium: 62, wide: 77 };
export type Width = keyof typeof WIDTHS;

export type View = "normal" | "thinking" | "detailed";
export const VIEWS: View[] = ["normal", "thinking", "detailed"];

/** The kinds of text, by who writes them and what they are for. */
export type Zone = "interface" | "mine" | "replies" | "code" | "terminal";
/** Empty and 0: as the text it follows. */
interface Font {
  family: string;
  size: number;
}
export const ZONES: Zone[] = ["interface", "mine", "replies", "code", "terminal"];
export const FOLLOWS: Partial<Record<Zone, Zone>> = { mine: "interface", replies: "interface", terminal: "code" };
/** In pixels. */
export const SIZES: Record<Zone, number[]> = {
  interface: [12, 13, 14, 15, 16, 17, 18, 20],
  mine: [12, 13, 14, 15, 16, 17, 18, 20, 22, 24],
  replies: [12, 13, 14, 15, 16, 17, 18, 20, 22, 24],
  code: [10, 11, 12, 13, 14, 15, 16, 18, 20],
  terminal: [10, 11, 12, 13, 14, 15, 16, 18, 20],
};
/** Of the app, in percent. */
export const ZOOMS = [80, 90, 100, 110, 125, 150, 175, 200];
/** When the user chose none, or for what theirs cannot write. */
const TEXT = '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';
const CODE = 'Consolas, "Cascadia Mono", monospace';
const DEFAULT: Preferences = {
  theme: "system",
  light: "One Light",
  dark: "One Dark",
  language: "system",
  fonts: {
    interface: { family: "", size: 15 },
    mine: { family: "", size: 0 },
    replies: { family: "", size: 0 },
    code: { family: "", size: 13 },
    terminal: { family: "", size: 0 },
  },
  zoom: 100,
  width: "wide",
  still: false,
  send: "enter",
  shell: "",
  notifyDone: true,
  notifyAsking: true,
  notifySound: true,
  awake: true,
  view: "normal",
  usage: {},
  skipped: {},
  projects: {},
  list: { by: "project", sort: "recent" },
  files: { tree: true, right: false, ignored: false, wrap: true },
  keys: {},
};
const KEY = "preferences";

const saved = stored<Preferences>(KEY);
let current: Preferences = { ...DEFAULT, ...saved, fonts: { ...DEFAULT.fonts, ...saved.fonts } };
const all = told();

export const preferences = () => current;
export const { subscribe } = all;

/** For a component that skips renders and shows texts. */
export const useLanguage = () => useSyncExternalStore(subscribe, () => current.language);

export function setPreferences(change: Partial<Preferences>) {
  current = { ...current, ...change };
  keep(KEY, current);
  apply();
  all.tell();
}

/** What a kind of text ends up with, as CSS writes it. */
export function fontOf(zone: Zone): Font {
  const own = current.fonts[zone];
  const under = FOLLOWS[zone] && fontOf(FOLLOWS[zone]);
  const usual = under?.family ?? (zone === "code" ? CODE : TEXT);
  return {
    family: own.family ? `${JSON.stringify(own.family)}, ${usual}` : usual,
    size: own.size || under?.size || 15,
  };
}
export const setFont = (zone: Zone, change: Partial<Font>) =>
  setPreferences({ fonts: { ...current.fonts, [zone]: { ...current.fonts[zone], ...change } } });

const LOOK = ["theme", "light", "dark", "fonts", "zoom", "width", "still"] as const;
export const isUsualLook = () =>
  LOOK.every((key) => JSON.stringify(current[key]) === JSON.stringify(DEFAULT[key]));
export const resetLook = () =>
  setPreferences(Object.fromEntries(LOOK.map((key) => [key, DEFAULT[key]])));

export function apply() {
  const { style, classList } = document.documentElement;
  for (const zone of ZONES) {
    const { family, size } = fontOf(zone);
    style.setProperty(`--${zone}-font`, family);
    style.setProperty(`--${zone}-size`, `${size}px`);
  }
  style.setProperty("--column", `${WIDTHS[current.width] ?? WIDTHS.wide}rem`);
  classList.toggle("still", current.still);
  // WebView2 has the language of Windows.
  document.documentElement.lang = speak(
    current.language === "system" ? navigator.languages : [current.language],
  );
  paint(current.light, current.dark);
  // The title bar, the interface and the web pages beside the chat follow.
  const theme = current.theme === "system" ? null : current.theme;
  void getCurrentWindow().setTheme(theme).catch(console.warn);
}
