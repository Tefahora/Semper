import { expect, test } from "vitest";
import { PALETTES } from "./palettes";
import { giveColours, projectKey } from "./projectColour";
import { apart, colours, contrast, PROJECT_COLOURS, projectColours } from "./theme";

test("projects have different colours as long as there are some left, and keep them", () => {
  const names = Array.from({ length: PROJECT_COLOURS + 2 }, (_, at) => `D:\\p${at}`);
  const first = giveColours({}, names.slice(0, 3));
  const all = giveColours(first, names);
  expect(all).toMatchObject(first);
  expect(new Set(names.slice(0, PROJECT_COLOURS).map((name) => all[projectKey(name)])).size).toBe(PROJECT_COLOURS);
  expect(Math.max(...Object.values(all))).toBe(PROJECT_COLOURS);
  // The same folder, written in another way.
  expect(giveColours(all, ["d:/P1"])).toBe(all);
  // One that is no longer there leaves its colour to others.
  expect(giveColours({ "d:/gone": 1 }, ["D:\\new"])["d:/new"]).toBe(1);
});

test("in every palette, their names are read and not taken for each other, nor for what waits", () => {
  for (const item of PALETTES) {
    const { asks } = colours(item);
    const all = projectColours(item);
    const plain = Array.from({ length: PROJECT_COLOURS }, (_, at) => all[`project-${at + 1}`]!);
    for (const [at, colour] of plain.entries()) {
      for (const under of [item.colours.main, item.colours.side])
        expect(contrast(all[`project-${at + 1}-ink`]!, under), `${item.name} ${at + 1}`).toBeGreaterThanOrEqual(4.5);
      for (const other of [...plain.slice(at + 1), asks]) expect(apart(colour, other), `${item.name} ${colour} ${other}`).toBeGreaterThan(24);
    }
  }
});
