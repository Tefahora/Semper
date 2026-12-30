import type { Column, Diagram } from "./api";
import { letters } from "./flow";

/** Places tables: those that point to each other are side by side, in columns from left to right. Many
 *  arrangements are tried, and the one that reads best is kept. */

export const HEAD = 38;
export const LINE = 26;
const FOOT = 8;
/** Between the columns, and between two tables of a column. */
const ACROSS = 92;
const DOWN = 28;
const EDGE = 12;
/** Where a line goes through a column. */
const THROUGH = 14;
/** The sign of a key, before the name of a column. */
export const KEY = 34;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface PlacedReference {
  from: number;
  to: number;
  path: string;
  /** Its two ends, beside the tables: `side` is where the table is. */
  ends: { x: number; y: number; side: -1 | 1; many: boolean }[];
}
interface PlacedTables {
  width: number;
  height: number;
  tables: Box[];
  references: PlacedReference[];
}

interface Edge {
  from: number;
  to: number;
  /** Where it leaves and arrives, from the top of each table. */
  out: number;
  in: number;
  many: boolean;
}

const middle = (row: number) => HEAD + LINE * (row + 0.5);
/** One line of the other table at most has this value. */
const alone = (column: Column, all: Column[]) =>
  column.key === "unique" || (column.key === "primary" && all.filter(({ key }) => key === "primary").length === 1);

export function placeTables({ blocks, tables = [] }: Pick<Diagram, "blocks" | "tables">): PlacedTables {
  const sizes = tables.map(({ columns, left_out }, at) => ({
    width: Math.max(
      168,
      letters(blocks[at]!.title, 15) + KEY + 20,
      ...columns.map(({ name, type }) => KEY + letters(name, 13) + 20 + letters(type, 12.5) + 14),
    ),
    height: HEAD + LINE * (columns.length + (left_out > 0 ? 1 : 0)) + FOOT,
  }));
  const edges = tables.flatMap(({ columns }, from): Edge[] =>
    columns.flatMap((column, row) => {
      if (column.to === null) return [];
      const key = tables[column.to]!.columns.findIndex((item) => item.key === "primary");
      return [{ from, to: column.to, out: middle(row), in: key < 0 ? HEAD / 2 : middle(key), many: !alone(column, columns) }];
    }),
  );
  // What has nothing to do with the rest is placed apart, then put beside it.
  const group = tables.map((_, at) => at);
  for (const _ of tables)
    for (const { from, to } of edges) group[from] = group[to] = Math.min(group[from]!, group[to]!);
  const parts = [...new Set(group)].map((id) => {
    const inside = group.flatMap((other, at) => (other === id ? [at] : []));
    return arrange(inside, sizes, edges.filter(({ from }) => group[from] === id));
  });
  parts.sort((a, b) => b.height - a.height);
  const widest = Math.max(980, ...parts.map(({ width }) => width));
  const placed: Box[] = [];
  const references: PlacedReference[] = [];
  let [x, y, high, width] = [0, 0, 0, 0];
  for (const part of parts) {
    if (x > 0 && x + part.width > widest) [x, y, high] = [0, y + high + DOWN, 0];
    for (const [at, box] of part.boxes) placed[at] = { ...box, x: box.x + x + EDGE, y: box.y + y + EDGE };
    references.push(...part.draw(x + EDGE, y + EDGE));
    width = Math.max(width, x + part.width);
    x += part.width + ACROSS / 2;
    high = Math.max(high, part.height);
  }
  return { width: width + EDGE * 2, height: y + high + EDGE * 2, tables: placed, references };
}

type Sizes = { width: number; height: number }[];
interface Part {
  width: number;
  height: number;
  boxes: Map<number, Box>;
  draw: (x: number, y: number) => PlacedReference[];
  score: number;
}

/** Tables that are all linked, one way or another. */
function arrange(inside: number[], sizes: Sizes, edges: Edge[]): Part {
  const near = new Map(inside.map((at) => [at, new Set<number>()]));
  for (const { from, to } of edges)
    if (from !== to) {
      near.get(from)!.add(to);
      near.get(to)!.add(from);
    }
  let best: { part: Part; ranks: Map<number, number> } | undefined;
  const attempt = (ranks: Map<number, number>) => {
    const part = stand(inside, sizes, edges, ranks);
    const better = !best || part.score < best.part.score;
    if (better) best = { part, ranks };
    return better;
  };
  for (const middle of inside) {
    // From this one, what it is linked to on one side, or on both.
    attempt(around(middle, near, () => 1));
    let [left, right] = [0, 0];
    attempt(
      around(middle, near, (first) => {
        const side = left < right ? -1 : 1;
        if (side < 0) left += sizes[first]!.height;
        else right += sizes[first]!.height;
        return side;
      }),
    );
  }
  // Then each table is tried one column further, as long as it reads better.
  for (let round = 0, better = true; better && round < 4; round++) {
    better = false;
    for (const at of inside)
      for (const by of [-1, 1]) better = attempt(moved(best!.ranks, at, by)) || better;
  }
  return best!.part;
}

/** Without a column that is left empty. */
function moved(ranks: Map<number, number>, at: number, by: number) {
  const changed = new Map(ranks).set(at, ranks.get(at)! + by);
  const used = [...new Set(changed.values())].sort((a, b) => a - b);
  return new Map([...changed].map(([table, rank]) => [table, used.indexOf(rank)]));
}

function around(middle: number, near: Map<number, Set<number>>, sideOf: (first: number) => 1 | -1) {
  const ranks = new Map([[middle, 0]]);
  const sides = new Map<number, 1 | -1>();
  const queue = [middle];
  for (const at of queue)
    for (const next of near.get(at)!) {
      if (ranks.has(next)) continue;
      const side = at === middle ? sideOf(next) : sides.get(at)!;
      sides.set(next, side);
      ranks.set(next, ranks.get(at)! + side);
      queue.push(next);
    }
  return ranks;
}

/** Something that takes room in a column: a table, or a line that goes through. */
interface Item {
  table: number | null;
  height: number;
  y: number;
}
/** From an item to one of the next column, each from its top. */
interface Step {
  /** The column on its left. */
  gap: number;
  left: Item;
  right: Item;
  leftAt: number;
  rightAt: number;
}

function stand(inside: number[], sizes: Sizes, edges: Edge[], ranks: Map<number, number>): Part {
  const first = Math.min(...ranks.values());
  const count = Math.max(...ranks.values()) - first + 1;
  const columns = Array.from({ length: count }, (): Item[] => []);
  const items = new Map<number, Item>();
  for (const at of inside) {
    const item = { table: at, height: sizes[at]!.height, y: 0 };
    items.set(at, item);
    columns[ranks.get(at)! - first]!.push(item);
  }
  const steps: Step[] = [];
  const ways = edges.map((edge) => {
    const [a, b] = [ranks.get(edge.from)! - first, ranks.get(edge.to)! - first];
    if (a === b) return { edge, turned: false, through: [] as { item: Item; column: number }[], beside: a };
    const turned = b < a;
    const through: { item: Item; column: number }[] = [];
    let left = items.get(turned ? edge.to : edge.from)!;
    let leftAt = turned ? edge.in : edge.out;
    for (let column = Math.min(a, b) + 1; column < Math.max(a, b); column++) {
      const item = { table: null, height: THROUGH, y: 0 };
      columns[column]!.push(item);
      through.push({ item, column });
      steps.push({ gap: column - 1, left, right: item, leftAt, rightAt: THROUGH / 2 });
      [left, leftAt] = [item, THROUGH / 2];
    }
    steps.push({
      gap: Math.max(a, b) - 1,
      left,
      right: items.get(turned ? edge.from : edge.to)!,
      leftAt,
      rightAt: turned ? edge.out : edge.in,
    });
    return { edge, turned, through, beside: null };
  });

  for (const column of columns) stack(column);
  let kept: { crossed: number; order: Item[][] } | undefined;
  for (let turn = 0; turn < 8; turn++) {
    const crossed = crossings(steps);
    if (!kept || crossed < kept.crossed) kept = { crossed, order: columns.map((column) => [...column]) };
    for (const column of turn % 2 ? [...columns].reverse() : columns) {
      const wanted = new Map(column.map((item) => [item, wish(item, steps)]));
      column.sort((a, b) => wanted.get(a)! + a.height / 2 - wanted.get(b)! - b.height / 2);
      stack(column);
    }
  }
  const { crossed, order } = kept!;
  for (const column of order) stack(column);
  for (let turn = 0; turn < 12; turn++) for (const column of turn % 2 ? [...order].reverse() : order) settle(column, steps);
  const all = order.flat();
  const top = Math.min(...all.map(({ y }) => y));
  for (const item of all) item.y -= top;
  const height = Math.max(...all.map((item) => item.y + item.height));

  const widths = order.map((column) => Math.max(...column.map(({ table }) => (table === null ? 0 : sizes[table]!.width))));
  const lefts: number[] = [];
  let width = 0;
  for (const wide of widths) {
    lefts.push(width);
    width += wide + ACROSS;
  }
  width -= ways.some(({ beside }) => beside === count - 1) ? ACROSS / 3 : ACROSS;
  const boxes = new Map(
    inside.map((at) => {
      const column = ranks.get(at)! - first;
      return [at, { x: lefts[column]!, y: items.get(at)!.y, width: widths[column]!, height: sizes[at]!.height }];
    }),
  );
  const draw = (x: number, y: number) =>
    ways.map(({ edge, turned, through, beside }): PlacedReference => {
      const [from, to] = [boxes.get(edge.from)!, boxes.get(edge.to)!];
      const start = { x: x + from.x + (turned ? 0 : from.width), y: y + from.y + edge.out };
      const end = { x: x + to.x + (turned || beside !== null ? to.width : 0), y: y + to.y + edge.in };
      const ends: PlacedReference["ends"] = [
        { ...start, side: turned ? 1 : -1, many: edge.many },
        { ...end, side: turned || beside !== null ? -1 : 1, many: false },
      ];
      if (beside !== null) {
        const out = Math.max(start.x, end.x) + ACROSS / 2.4;
        return { from: edge.from, to: edge.to, ends, path: `M${start.x} ${start.y}C${out} ${start.y} ${out} ${end.y} ${end.x} ${end.y}` };
      }
      let path = `M${start.x} ${start.y}`;
      let at = start;
      const go = (next: { x: number; y: number }) => {
        const half = (at.x + next.x) / 2;
        path += `C${half} ${at.y} ${half} ${next.y} ${next.x} ${next.y}`;
        at = next;
      };
      for (const { item, column } of turned ? [...through].reverse() : through) {
        const line = y + item.y + THROUGH / 2;
        const sides = [x + lefts[column]!, x + lefts[column]! + widths[column]!];
        if (turned) sides.reverse();
        go({ x: sides[0]!, y: line });
        path += `H${sides[1]}`;
        at = { x: sides[1]!, y: line };
      }
      go(end);
      return { from: edge.from, to: edge.to, path, ends };
    });
  const bent = steps.reduce((sum, { left, right, leftAt, rightAt }) => sum + Math.abs(left.y + leftAt - right.y - rightAt), 0);
  const beside = ways.filter((way) => way.beside !== null && way.edge.from !== way.edge.to).length;
  const score = crossed * 260 + bent * 0.6 + beside * 320 + Math.max(width, height * 1.7);
  return { width, height, boxes, draw, score };
}

function stack(column: Item[]) {
  let y = 0;
  for (const item of column) {
    item.y = y;
    y += item.height + DOWN;
  }
}

/** Where its lines would be straight. */
function wish(item: Item, steps: Step[]): number {
  let [sum, count] = [0, 0];
  for (const { left, right, leftAt, rightAt } of steps) {
    if (left === item) [sum, count] = [sum + right.y + rightAt - leftAt, count + 1];
    if (right === item) [sum, count] = [sum + left.y + leftAt - rightAt, count + 1];
  }
  return count ? sum / count : item.y;
}

/** Each as near as can be to where it wants to be, in the same order. */
function settle(column: Item[], steps: Step[]) {
  const runs: { items: Item[]; sum: number; before: number }[] = [];
  let before = 0;
  for (const item of column) {
    let run = { items: [item], sum: wish(item, steps) - before, before };
    while (runs.length && runs.at(-1)!.sum / runs.at(-1)!.items.length > run.sum / run.items.length) {
      const last = runs.pop()!;
      run = { items: [...last.items, ...run.items], sum: last.sum + run.sum, before: last.before };
    }
    runs.push(run);
    before += item.height + DOWN;
  }
  for (const { items, sum, before } of runs) {
    let y = sum / items.length + before;
    for (const item of items) {
      item.y = y;
      y += item.height + DOWN;
    }
  }
}

function crossings(steps: Step[]): number {
  let count = 0;
  for (const [at, a] of steps.entries())
    for (const b of steps.slice(at + 1)) {
      const left = a.left.y + a.leftAt - b.left.y - b.leftAt;
      const right = a.right.y + a.rightAt - b.right.y - b.rightAt;
      if (a.gap === b.gap && left * right < 0) count++;
    }
  return count;
}
