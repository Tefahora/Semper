import { expect, test } from "vitest";
import { placeTables } from "./placetables";

/** Each table by the ones it points to. */
function shop(points: number[][]) {
  const blocks = points.map((_, at) => ({ id: `t${at}`, lane: 0, title: `table ${at}`, detail: "", text: "", icon: "data", sources: [] }));
  const tables = points.map((all, at) => ({
    left_out: at % 2,
    columns: [
      { name: "id", type: "integer", key: "primary" as const, to: null },
      ...all.map((to) => ({ name: `t${to}_id`, type: "integer", key: "none" as const, to })),
    ],
  }));
  return { blocks, tables };
}
const SHAPES = {
  star: [[], [0], [0], [0], [0], [0], [0]],
  chain: [[], [0], [1], [2], [3]],
  circle: [[2], [0], [1]],
  itself: [[0], [0]],
  apart: [[], [], [1], []],
  shop: [[], [0], [0], [1, 2], [3, 5], [6], [], [5, 0], [1]],
};

test.each(Object.entries(SHAPES))("%s: tables do not cover each other, and every link arrives", (_, points) => {
  const told = shop(points);
  const { tables, references, width, height } = placeTables(told);
  expect(references.length).toBe(points.flat().length);
  for (const [at, a] of tables.entries()) {
    expect(a.x >= 0 && a.y >= 0 && a.x + a.width <= width && a.y + a.height <= height).toBe(true);
    for (const b of tables.slice(at + 1))
      expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
  }
  for (const { from, to, ends } of references)
    for (const [end, at] of [[ends[0]!, from], [ends[1]!, to]] as const) {
      const table = tables[at]!;
      expect([table.x, table.x + table.width]).toContain(end.x);
      expect(end.y > table.y && end.y < table.y + table.height).toBe(true);
    }
  expect(placeTables(told)).toEqual(placeTables(told));
});

test("many tables take no time", () => {
  const points = Array.from({ length: 12 }, (_, at) => (at ? [at - 1, (at * 5) % 12, 0] : []));
  const start = performance.now();
  placeTables(shop(points));
  expect(performance.now() - start).toBeLessThan(250);
});

test("a table with many others around it has them on both sides", () => {
  const { width, height } = placeTables(shop(SHAPES.star));
  expect(width).toBeGreaterThan(height);
});

test("a key alone or a value that is unique is linked to one line", () => {
  const told = shop([[], [0]]);
  expect(placeTables(told).references[0]!.ends.map(({ many }) => many)).toEqual([true, false]);
  told.tables[1]!.columns[1]!.key = "unique" as never;
  expect(placeTables(told).references[0]!.ends.map(({ many }) => many)).toEqual([false, false]);
});
