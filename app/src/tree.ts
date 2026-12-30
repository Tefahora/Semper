import type { Change, FolderEntry } from "./api";
import { baseName } from "./state";
import { keep, stored } from "./storage";

/** A file or a folder of a project. */
export interface Node {
  name: string;
  /** From the first folder of the project, or whole in the others, with `/`. */
  path: string;
  /** Git does not follow it. */
  ignored: boolean;
  /** Only for a folder. */
  children?: Node[];
}

export interface Row {
  node: Node;
  /** Several names when a folder only holds another one. */
  label: string;
  depth: number;
  open: boolean;
}

interface Building extends Omit<Node, "children"> {
  inside?: Map<string, Building>;
}

const order = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const under = (path: string, name: string) => (path ? `${path}/${name}` : name);

/**
 * `files`: those that Git follows. `folders`: the other folders of the project.
 * `listed`: all that some folders hold, by their path.
 */
export function tree(files: string[], folders: string[], listed: Record<string, FolderEntry[]> = {}): Node[] {
  const top: Building = { name: "", path: "", ignored: false, inside: new Map() };
  const roots = folders.map((folder) => folder.replaceAll("\\", "/").replace(/\/+$/, ""));
  const all = new Map<string, Building>([["", top]]);
  const put = (parent: Building, name: string, path: string, folder: boolean, ignored: boolean) => {
    const known = parent.inside!.get(name);
    if (known) return known;
    const made: Building = { name, path, ignored, ...(folder && { inside: new Map() }) };
    parent.inside!.set(name, made);
    all.set(path, made);
    return made;
  };
  for (const root of roots) put(top, root, root, true, false).name = baseName(root);
  for (const file of files) {
    const root = roots.find((other) => file.startsWith(`${other}/`));
    let at = root === undefined ? top : all.get(root)!;
    const names = (root === undefined ? file : file.slice(root.length + 1)).split("/");
    names.forEach((name, index) => {
      at = put(at, name, under(at.path, name), index < names.length - 1, false);
    });
  }
  // What holds comes before what is held.
  const shortest = Object.entries(listed).sort(([a], [b]) => a.length - b.length);
  for (const [path, entries] of shortest) {
    const parent = all.get(path);
    if (!parent?.inside) continue;
    for (const { name, folder } of entries) put(parent, name, under(path, name), folder, true);
  }
  const done = ({ inside, ...node }: Building): Node =>
    inside
      ? {
          ...node,
          children: [...inside.values()]
            .map(done)
            .sort((a, b) => Number(!a.children) - Number(!b.children) || order.compare(a.name, b.name)),
        }
      : node;
  return done(top).children!;
}

/** What is on the screen, from top to bottom. */
export function rows(nodes: Node[], open: ReadonlySet<string>, depth = 0): Row[] {
  return nodes.flatMap((first) => {
    let node = first;
    let label = node.name;
    // Another folder of the project stays apart: its name says where one is.
    const root = depth === 0 && node.path.includes(":");
    while (!root) {
      const only = node.children?.length === 1 ? node.children[0]! : undefined;
      if (!only?.children) break;
      node = only;
      label += `/${node.name}`;
    }
    const isOpen = !!node.children && open.has(node.path);
    return [{ node, label, depth, open: isOpen }, ...(isOpen ? rows(node.children!, open, depth + 1) : [])];
  });
}

/** The folders around a file. */
export function around(path: string): string[] {
  const names = path.split("/");
  return names.slice(1).map((_, index) => names.slice(0, index + 1).join("/"));
}

/** The lines that changed, for each file and all that holds it. */
export function amounts(changes: Change[]): Map<string, { added: number; removed: number }> {
  const all = new Map<string, { added: number; removed: number }>();
  for (const { path, added, removed } of changes) {
    for (const name of [path, ...around(path)]) {
      const before = all.get(name) ?? { added: 0, removed: 0 };
      all.set(name, { added: before.added + added, removed: before.removed + removed });
    }
  }
  return all;
}

const KEY = "explorer";
const MOST = 40;

const saved = () => stored<Record<string, string[]>>(KEY);

/** The folders that the user left open in a project. */
export const openIn = (project: string): string[] => saved()[project] ?? [];

export function keepOpen(project: string, open: Iterable<string>) {
  const { [project]: _, ...others } = saved();
  const last = Object.entries(others).slice(-MOST);
  keep(KEY, Object.fromEntries([...last, [project, [...open]]]));
}
