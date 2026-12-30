/** Something the user can go to or do, found by its name. */
export interface Item {
  id: string;
  group: Group;
  label: string;
  /** Tells it from others with the same name. Searched too. */
  hint?: string;
  run: () => void;
}
export const GROUPS = ["conversations", "files", "commands", "projects"] as const;
export type Group = (typeof GROUPS)[number];

/** Whatever the case and the accents. */
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The smallest is the best. null when a word is nowhere. */
export function rank(label: string, hint: string, query: string): number | null {
  if (label.startsWith(query)) return 0;
  const words = query.split(/\s+/);
  // "word" also begins in "my-word" and "my/word".
  const names = label.split(/[^\p{L}\p{N}]+/u);
  if (words.every((word) => names.some((name) => name.startsWith(word)))) return 1;
  if (words.every((word) => label.includes(word))) return 2;
  return words.every((word) => label.includes(word) || hint.includes(word)) ? 3 : null;
}

type Folded<T> = { item: T; label: string; hint: string };
/** Once for many searches: a project can have thousands of files. */
export const prepare = <T extends Item>(items: T[]): Folded<T>[] =>
  items.map((item) => ({ item, label: fold(item.label), hint: fold(item.hint ?? "") }));

/** Those that match, by group. The group with the best match comes first. */
export function find<T extends Item>(items: Folded<T>[], text: string, limit = 7) {
  const query = fold(text.trim());
  const groups = GROUPS.map((group) => ({ group, ranks: [[], [], [], []] as T[][] }));
  for (const { item, label, hint } of items) {
    const at = rank(label, hint, query);
    if (at !== null) groups.find(({ group }) => group === item.group)!.ranks[at]!.push(item);
  }
  const best = (ranks: T[][]) => ranks.findIndex((list) => list.length > 0);
  return groups
    .filter(({ ranks }) => best(ranks) >= 0)
    .sort((a, b) => best(a.ranks) - best(b.ranks))
    .map(({ group, ranks }) => ({ group, items: ranks.flat().slice(0, limit) }));
}
