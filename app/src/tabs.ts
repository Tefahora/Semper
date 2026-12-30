import type { FileLink } from "./links";
import { relative } from "./state";

/** A file on the screen of a conversation. */
export interface Tab {
  /** From the first folder of the project, or whole in the others, with `/`. */
  path: string;
  /** False for one that is only looked at: the next file takes its place. */
  kept: boolean;
  /** The line that was asked for. */
  go?: { line: number } | undefined;
}

export interface Tabs {
  list: Tab[];
  /** The path of the one that is read. */
  now: string | null;
}

export const NO_TABS: Tabs = { list: [], now: null };

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const find = (tabs: Tabs, path: string) => tabs.list.findIndex((tab) => same(tab.path, path));

/** One way to write the path of a file, whoever gives it. */
export const nameIn = (folder: string, path: string) =>
  relative(path, folder).replaceAll("\\", "/").replace(/^(\.\/)+/, "");

export function show(tabs: Tabs, folder: string, link: FileLink, kept = false): Tabs {
  const path = nameIn(folder, link.path);
  const go = link.line ? { line: link.line } : undefined;
  const at = find(tabs, path);
  if (at >= 0) {
    const old = tabs.list[at]!;
    const tab = { ...old, kept: old.kept || kept, go: go ?? old.go };
    return { list: tabs.list.with(at, tab), now: old.path };
  }
  const tab: Tab = { path, kept, go };
  const looked = tabs.list.findIndex((other) => !other.kept);
  const list =
    looked >= 0
      ? tabs.list.with(looked, tab)
      : tabs.list.toSpliced(find(tabs, tabs.now ?? "") + 1 || tabs.list.length, 0, tab);
  return { list, now: path };
}

export function keep(tabs: Tabs, path: string): Tabs {
  const at = find(tabs, path);
  const tab = tabs.list[at];
  return tab && !tab.kept ? { ...tabs, list: tabs.list.with(at, { ...tab, kept: true }) } : tabs;
}

/** The one beside it is read then. */
export function close(tabs: Tabs, path: string): Tabs {
  const at = find(tabs, path);
  if (at < 0) return tabs;
  const list = tabs.list.toSpliced(at, 1);
  const read = tabs.now !== null && same(tabs.now, path);
  return { list, now: read ? (list[Math.min(at, list.length - 1)]?.path ?? null) : tabs.now };
}
