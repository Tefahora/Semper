import { expect, test } from "vitest";
import type { Diagram } from "./api";
import { hues, uncoded } from "./hues";
import { PALETTES } from "./palettes";
import { apart, colours } from "./theme";

const lane = (kind: "person" | "code" | "outside" | "storage") => ({ name: kind, kind });

test("each group of the code has its colour, and the rest the one of its kind", () => {
  expect(hues([lane("person"), lane("code"), lane("storage"), lane("code"), lane("outside")])).toEqual([
    "hue-person", "hue-1", "hue-3", "hue-2", "hue-4",
  ]);
});

test("a second service or store has a colour of its own", () => {
  const all = [lane("code"), lane("outside"), lane("outside"), lane("storage"), lane("storage"), lane("outside")];
  expect(hues(all).slice(0, 4)).toEqual(["hue-1", "hue-4", "hue-5", "hue-3"]);
  expect(new Set(hues(all)).size).toBe(6);
});

test("an idea tells what has code already", () => {
  const block = (id: string, lane: number, sources: unknown[]) => ({ id, lane, sources });
  const idea = (first: unknown[]) =>
    ({ planned: true, lanes: [lane("person"), lane("code"), lane("outside")], blocks: [block("you", 0, []), block("bank", 2, []), block("old", 1, first), block("new", 1, [])] }) as unknown as Diagram;
  expect([...uncoded(idea([{}]))]).toEqual(["new"]);
  // All of it is an idea: nothing to tell apart.
  expect(uncoded(idea([])).size).toBe(0);
  expect(uncoded({ ...idea([{}]), planned: false }).size).toBe(0);
});

test("no two colours of a diagram are alike, in any palette", () => {
  for (const palette of PALETTES) {
    const all = colours(palette);
    const own = ([1, 2, 3, 4, 5, 6] as const).map((at) => all[`hue-${at}`]);
    for (const [at, one] of own.entries())
      for (const other of own.slice(at + 1)) expect(apart(one, other), `${palette.name}: ${one} ${other}`).toBeGreaterThan(50);
  }
});
