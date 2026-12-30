import type { Diagram } from "./api";

/** The colour of each lane of a diagram, as a class: it only helps to recognize who does what. People are grey. */
export function hues(lanes: Diagram["lanes"]): string[] {
  const left: Record<string, number[]> = { code: [1, 2, 5, 6], storage: [3], outside: [4] };
  const first = lanes.map(({ kind }) => left[kind]?.shift());
  // A second service or store is not the first one: it gets a colour that nothing here has.
  const free = [5, 2, 6, 4, 3, 1].filter((hue) => !first.includes(hue));
  return lanes.map(({ kind }, at) => (kind === "person" ? "hue-person" : `hue-${first[at] ?? free.shift() ?? 1}`));
}
/** In a planned diagram where some blocks have code already, those that have none.
 *  A person and an outside service are never code of the project. */
export function uncoded({ planned, exchanges, lanes, blocks }: Diagram): ReadonlySet<string> {
  if (!planned || exchanges || !blocks.some(({ sources }) => sources.length)) return new Set();
  return new Set(blocks.filter(({ lane, sources }) => !sources.length && !["person", "outside"].includes(lanes[lane]!.kind)).map(({ id }) => id));
}
/** The one of each group of tables, or of states. */
export const groupHue = (group: number) => `hue-${GROUPS[group % GROUPS.length]}`;
const GROUPS = [1, 3, 4, 2, 5, 6];
