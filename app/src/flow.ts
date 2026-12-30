/** Places a flow: who acts in bands from top to bottom, time from left to
 *  right. The agent only names blocks and links; every position is found here.
 *  Many arrangements are tried, and the one that reads best is kept. */

export interface Block {
  id: string;
  /** Index of its band. */
  lane: number;
  title: string;
  detail: string;
}

export interface Link {
  from: string;
  to: string;
  label: string;
  /** `main` is the path to read first, `wait` is where the user is waited for. */
  kind: "main" | "side" | "wait";
}

export interface Flow {
  lanes: string[];
  blocks: Block[];
  links: Link[];
}

interface Point {
  x: number;
  y: number;
}

interface Rect extends Point {
  width: number;
  height: number;
}

interface PlacedLink {
  link: Link;
  points: Point[];
  /** Of an SVG path. */
  path: string;
  /** Null without a label. */
  label: Rect | null;
}

export interface Placed {
  width: number;
  height: number;
  lanes: { y: number; height: number }[];
  /** In the order of the flow. */
  blocks: Rect[];
  /** Without those to a block that is not there, or to itself. */
  links: PlacedLink[];
}

export const BLOCK = { height: 58, text: 51 };
const MARGIN = 24;
/** From a band to the next, and from its top to its blocks. */
const PITCH = 122;
const TOP = 40;
const LANE_GAP = 8;
const GAP = 60;
/** What a common screen shows at once. Wider, the reader must scroll. */
const ROOM = 1500;
const RADIUS = 14;
/** The least distance between two lines side by side. */
const NEAR = 9;

/** Chinese, Japanese and Korean letters, and their marks: each fills a square. */
const SQUARE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\uff00-\uffef]/u;
/** A little more than the width of a text in the font of the app. */
export function letters(text: string, size: number): number {
  let width = 0;
  for (const letter of text) {
    if (/[iljtfrI.,:;'’|!() ]/.test(letter)) width += 0.36;
    else if (/[mwMW…@%]/.test(letter)) width += 0.92;
    else if (SQUARE.test(letter)) width += 1;
    else if (/[\p{Lu}\p{Lo}]/u.test(letter)) width += 0.72;
    else width += 0.59;
  }
  return Math.ceil(width * size);
}
const labelWidth = (text: string) => letters(text, 12.5) + 12;

/** The column of each block, by index. */
type Columns = number[];

interface Edge extends Omit<Link, "from" | "to"> {
  link: Link;
  from: number;
  to: number;
  /** Another link goes the other way: 1 or -1, to stand side by side. */
  side: number;
}

interface Graph {
  lanes: string[];
  blocks: Block[];
  edges: Edge[];
}

/** Each arrangement is routed in full only if the quick look ranks it here. */
const FINALISTS = 8;

export function arrange(flow: Flow): Placed {
  const graph = read(flow);
  if (!graph.blocks.length) return { width: 0, height: 0, lanes: [], blocks: [], links: [] };
  let best: { cost: number; placed: Placed } | null = null;
  for (const columns of candidates(graph)) {
    const drawn = draw(graph, columns);
    if (!best || drawn.cost < best.cost) best = drawn;
  }
  return best!.placed;
}

function read({ lanes, blocks, links }: Flow): Graph {
  const index = new Map(blocks.map((block, at) => [block.id, at]));
  const edges: Edge[] = [];
  for (const link of links) {
    const { from, to, label, kind } = link;
    const [a, b] = [index.get(from), index.get(to)];
    if (a === undefined || b === undefined || a === b) continue;
    const back = edges.find((edge) => edge.from === b && edge.to === a);
    if (back) back.side = 1;
    edges.push({ link, from: a, to: b, label, kind, side: back ? -1 : 0 });
  }
  return { lanes, blocks, edges };
}

// --- Which column each block takes ---

function candidates(graph: Graph): Columns[] {
  const seen = new Map<string, { columns: Columns; cost: number }>();
  const look = (columns: Columns) => {
    const tidy = compact(columns);
    const key = tidy.join();
    let found = seen.get(key);
    if (!found) seen.set(key, (found = { columns: tidy, cost: guess(graph, tidy) }));
    return found;
  };
  for (const start of starts(graph)) {
    let current = look(start);
    for (;;) {
      let next = current;
      for (const columns of moves(graph, current.columns)) {
        const tried = look(columns);
        if (tried.cost < next.cost) next = tried;
      }
      if (next === current) break;
      current = next;
    }
  }
  return [...seen.values()]
    .sort((a, b) => a.cost - b.cost)
    .slice(0, FINALISTS)
    .map(({ columns }) => columns);
}

/** Without empty columns. */
function compact(columns: Columns): Columns {
  const used = [...new Set(columns)].sort((a, b) => a - b);
  return columns.map((column) => used.indexOf(column));
}

/** One start in the order told, one that follows the links. */
function starts({ blocks, edges }: Graph): Columns[] {
  const told = blocks.map((_, at) => at);
  const depth = blocks.map(() => 0);
  // Links that go back in the order told close a circle: they do not count.
  for (let at = 0; at < blocks.length; at++) {
    for (const edge of edges) {
      if (edge.from !== at || edge.to <= at) continue;
      const step = blocks[at]!.lane === blocks[edge.to]!.lane ? 1 : 0;
      depth[edge.to] = Math.max(depth[edge.to]!, depth[at]! + step);
    }
  }
  const taken = new Set<string>();
  const followed = blocks.map(({ lane }, at) => {
    let column = depth[at]!;
    while (taken.has(`${lane},${column}`)) column++;
    taken.add(`${lane},${column}`);
    return column;
  });
  return [followed, told];
}

function* moves({ blocks }: Graph, columns: Columns): Generator<Columns> {
  const last = Math.max(...columns);
  const free = (moved: Columns) => {
    const cells = new Set<number>();
    for (const [at, column] of moved.entries()) cells.add(column * 100 + blocks[at]!.lane);
    return cells.size === moved.length;
  };
  for (let at = 0; at < columns.length; at++) {
    for (let column = 0; column <= last + 1; column++) {
      if (column === columns[at]) continue;
      const moved = columns.with(at, column);
      if (free(moved)) yield moved;
      // In a new column before this one.
      yield columns.map((other, index) =>
        index === at ? column : other >= column ? other + 1 : other,
      );
    }
    for (let other = at + 1; other < columns.length; other++) {
      const swapped = columns.with(at, columns[other]!).with(other, columns[at]!);
      if (free(swapped)) yield swapped;
    }
    // With all that comes after it.
    for (const shift of [1, -1]) {
      const from = columns[at]!;
      const moved = columns.map((column) => (column >= from ? column + shift : column));
      if (Math.min(...moved) >= 0 && free(moved)) yield moved;
    }
  }
}

/** What an arrangement costs to the reader, without routing its links. */
function guess({ lanes, blocks, edges }: Graph, columns: Columns): number {
  const wide = Math.max(...columns) + 1;
  const taken = new Uint8Array(wide * lanes.length);
  for (const [at, column] of columns.entries()) taken[blocks[at]!.lane * wide + column] = 1;
  const inLane = (lane: number, a: number, b: number) => {
    let count = 0;
    for (let at = Math.min(a, b) + 1; at < Math.max(a, b); at++) count += taken[lane * wide + at]!;
    return count;
  };
  const inColumn = (column: number, a: number, b: number) => {
    let count = 0;
    for (let at = Math.min(a, b) + 1; at < Math.max(a, b); at++) count += taken[at * wide + column]!;
    return count;
  };

  let cost = (wide - 1) * 7;
  for (const { from, to, kind } of edges) {
    const [ax, bx] = [columns[from]!, columns[to]!];
    const [ay, by] = [blocks[from]!.lane, blocks[to]!.lane];
    const [across, down] = [bx - ax, Math.abs(by - ay)];
    const weight = kind === "main" ? 1.6 : 1;
    // Time goes to the right, except to come back to something told before.
    if (across < 0) cost += weight * (10 - across * 3) + (to > from ? (kind === "main" ? 60 : 15) : 0);
    if (!down) {
      cost += weight * (Math.abs(across) - 1) * 3 + inLane(ay, ax, bx) * 10;
    } else if (!across) {
      cost += weight * down * 2 + inColumn(ax, ay, by) * 14;
    } else {
      const first = inColumn(ax, ay, by) + inLane(by, ax, bx) + taken[by * wide + ax]!;
      const second = inLane(ay, ax, bx) + inColumn(bx, ay, by) + taken[ay * wide + bx]!;
      cost += weight * (4 + Math.abs(across) * 3 + down * 2) + Math.min(first, second, 1) * 7;
    }
  }
  return cost;
}

// --- Where things stand ---

interface Sheet {
  blocks: Rect[];
  /** Names of the bands. */
  names: Rect[];
  /** Middle of each space between columns, the outer ones included. */
  gutters: number[];
  /** Middle of each space between bands, the outer ones included. */
  channels: number[];
  width: number;
  height: number;
}

function sheet({ lanes, blocks, edges }: Graph, columns: Columns): Sheet {
  const count = Math.max(...columns) + 1;
  // Each column is as wide as it needs: the whole diagram fits a screen more often.
  const widths = Array.from({ length: count }, () => 136);
  for (const [at, { title, detail }] of blocks.entries()) {
    const wide = Math.max(letters(title, 15), letters(detail, 12.5)) + BLOCK.text + 14;
    widths[columns[at]!] = Math.min(300, Math.max(widths[columns[at]!]!, wide));
  }
  const gaps = Array.from({ length: Math.max(0, count - 1) }, () => GAP);
  for (const { from, to, label } of edges) {
    const [a, b] = [columns[from]!, columns[to]!];
    if (!label || Math.abs(a - b) !== 1 || blocks[from]!.lane !== blocks[to]!.lane) continue;
    const gap = Math.min(a, b);
    gaps[gap] = Math.max(gaps[gap]!, labelWidth(label) + 40);
  }
  const lefts = [MARGIN];
  for (const [at, gap] of gaps.entries()) lefts.push(lefts[at]! + widths[at]! + gap);
  const right = lefts.at(-1)! + widths.at(-1)!;
  return {
    blocks: blocks.map(({ lane }, at) => ({
      x: lefts[columns[at]!]!,
      y: lane * PITCH + TOP,
      width: widths[columns[at]!]!,
      height: BLOCK.height,
    })),
    names: lanes.map((name, lane) => ({
      x: MARGIN,
      y: lane * PITCH + 12,
      width: letters(name, 13),
      height: 20,
    })),
    gutters: [MARGIN / 2, ...gaps.map((gap, at) => lefts[at + 1]! - gap / 2), right + MARGIN / 2],
    channels: [
      TOP - 18,
      ...lanes.slice(1).map((_, at) => at * PITCH + (TOP + BLOCK.height + PITCH + TOP) / 2),
      (lanes.length - 1) * PITCH + TOP + BLOCK.height + 12,
    ],
    width: right + MARGIN,
    height: lanes.length * PITCH,
  };
}

// --- The links ---

/** Drawn from `a` to `b`, straight up, down or across. */
interface Segment {
  a: Point;
  b: Point;
}

const segments = (points: Point[]): Segment[] =>
  points.slice(1).map((b, at) => ({ a: points[at]!, b }));
const length = ({ a, b }: Segment) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** Whether a segment goes through a rectangle grown by `room`. */
function hits({ a, b }: Segment, { x, y, width, height }: Rect, room: number): boolean {
  return (
    Math.max(a.x, b.x) > x - room &&
    Math.min(a.x, b.x) < x + width + room &&
    Math.max(a.y, b.y) > y - room &&
    Math.min(a.y, b.y) < y + height + room
  );
}

function overlap(a: number, b: number, c: number, d: number): number {
  return Math.min(Math.max(a, b), Math.max(c, d)) - Math.max(Math.min(a, b), Math.min(c, d));
}

/** What two lines cost when they meet: a crossing is read, a shared line is not. */
function clash(one: Segment, other: Segment): number {
  const flat = one.a.y === one.b.y;
  if (flat === (other.a.y === other.b.y)) {
    const apart = flat ? Math.abs(one.a.y - other.a.y) : Math.abs(one.a.x - other.a.x);
    if (apart >= NEAR) return 0;
    const shared = flat
      ? overlap(one.a.x, one.b.x, other.a.x, other.b.x)
      : overlap(one.a.y, one.b.y, other.a.y, other.b.y);
    return shared > -NEAR ? 80 : 0;
  }
  const [across, down] = flat ? [one, other] : [other, one];
  const [x, y] = [down.a.x, across.a.y];
  const inside = overlap(across.a.x, across.b.x, x, x) >= -3 && overlap(down.a.y, down.b.y, y, y) >= -3;
  return inside ? 14 : 0;
}

type Side = "left" | "right" | "top" | "bottom";
const SIDES: Side[] = ["right", "bottom", "top", "left"];
const upright = (side: Side) => side === "top" || side === "bottom";

function port({ x, y, width, height }: Rect, side: Side, shift: number): Point {
  if (upright(side)) return { x: x + width / 2 + shift, y: side === "top" ? y : y + height };
  return { x: side === "left" ? x : x + width, y: y + height / 2 + shift };
}

/** Whether going from `from` to `to` leaves a block by this side. */
function leaves(side: Side, from: Point, to: Point, least: number): boolean {
  if (side === "left") return from.x - to.x >= least;
  if (side === "right") return to.x - from.x >= least;
  if (side === "top") return from.y - to.y >= least;
  return to.y - from.y >= least;
}

const TRACKS = [0, -12, 12];

function* routes(
  from: Rect,
  to: Rect,
  side: number,
  simple: boolean,
  sheet: Sheet,
): Generator<[number, Point[]]> {
  // Room for the arrow, and for a turn.
  const [START, END] = [12, 18];
  const across = side ? [side * 30, side * 44] : [0, -30, 30];
  const along = side ? [side * 12] : [0, -13, 13];
  for (const out of SIDES) {
    for (const into of SIDES) {
      const sidePrice = (out === "left" ? 5 : 0) + (into === "right" ? 5 : 0);
      for (const [i, first] of (upright(out) ? across : along).entries()) {
        for (const [j, second] of (upright(into) ? across : along).entries()) {
          const start = port(from, out, first);
          const end = port(to, into, second);
          const price = sidePrice + (i ? 2 : 0) + (j ? 2 : 0);
          for (const [more, middle] of turns(
            start,
            end,
            upright(out),
            upright(into),
            simple,
            sheet,
          )) {
            const points = [start, ...middle, end];
            if (
              leaves(out, start, points[1]!, START) &&
              leaves(into, end, points.at(-2)!, END) &&
              segments(points).every((segment) => length(segment) > 0)
            )
              yield [price + more, points];
          }
        }
      }
    }
  }
}

/** The corners between two points, with what an unusual track costs. The simple
 *  ones turn twice at most. */
function* turns(
  start: Point,
  end: Point,
  outUp: boolean,
  inUp: boolean,
  simple: boolean,
  { gutters, channels, width, height }: Sheet,
): Generator<[number, Point[]]> {
  const columns = gutters
    .flatMap((x) => TRACKS.map((track) => x + track))
    .filter((x) => x >= 8 && x <= width - 8);
  const rows = channels
    .flatMap((y) => TRACKS.map((track) => y + track))
    .filter((y) => y >= 8 && y <= height - 8);
  // Just above or below a block, where a line can always turn.
  const beside = ({ y }: Point) => (row: number) => Math.abs(row - y) < PITCH - BLOCK.height;
  if (outUp && inUp) {
    if (simple && start.x === end.x) yield [0, []];
    if (simple) for (const y of rows)
      yield [
        channels.includes(y) ? 0 : 1,
        [
          { x: start.x, y },
          { x: end.x, y },
        ],
      ];
    // Around: always free of blocks.
    if (!simple) for (const y of channels.filter(beside(start)))
      for (const x of gutters)
        for (const last of channels.filter(beside(end)))
          if (y !== last)
            yield [
              0,
              [
                { x: start.x, y },
                { x, y },
                { x, y: last },
                { x: end.x, y: last },
              ],
            ];
  } else if (!outUp && !inUp) {
    if (!simple) return;
    if (start.y === end.y) yield [0, []];
    for (const x of columns)
      yield [
        gutters.includes(x) ? 0 : 1,
        [
          { x, y: start.y },
          { x, y: end.y },
        ],
      ];
  } else if (outUp) {
    if (simple) return yield [0, [{ x: start.x, y: end.y }]];
    for (const y of rows.filter(beside(start)))
      for (const x of gutters)
        yield [
          1,
          [
            { x: start.x, y },
            { x, y },
            { x, y: end.y },
          ],
        ];
  } else {
    if (simple) return yield [0, [{ x: end.x, y: start.y }]];
    for (const y of rows.filter(beside(end)))
      for (const x of gutters)
        yield [
          1,
          [
            { x, y: start.y },
            { x, y },
            { x: end.x, y },
          ],
        ];
  }
}

interface Route {
  /** Alone, without the other links. */
  cost: number;
  points: Point[];
  segments: Segment[];
}

const THROUGH = 1000;

/** Enough simple ways to avoid the other links. */
const CHOICE = 8;

/** The ways of a link, the best first. */
function ways(edge: Edge, sheet: Sheet): Route[] {
  const all: Route[] = [];
  const [from, to] = [sheet.blocks[edge.from]!, sheet.blocks[edge.to]!];
  for (const simple of [true, false]) {
    if (all.length >= CHOICE) break;
    for (const [price, points] of routes(from, to, edge.side, simple, sheet)) {
      const parts = segments(points);
      // Its own blocks are touched at the ends.
      const blocked = parts.some((part) =>
        sheet.blocks.some((block) => hits(part, block, block === from || block === to ? -1 : 8)),
      );
      if (blocked) continue;
      let cost = price + (points.length - 2) * 5;
      for (const part of parts) {
        cost += length(part) / 40;
        for (const name of sheet.names) if (hits(part, name, 3)) cost += 25;
      }
      all.push({ cost, points, segments: parts });
    }
  }
  return all.sort((a, b) => a.cost - b.cost);
}

const RANK = { main: 0, wait: 1, side: 2 };

function draw(graph: Graph, columns: Columns): { cost: number; placed: Placed } {
  const place = sheet(graph, columns);
  const { edges } = graph;
  const all = edges.map((edge) => ways(edge, place));
  const chosen: (Route | undefined)[] = edges.map(() => undefined);
  const met = (route: Route, but: number) => {
    let cost = 0;
    for (const [at, other] of chosen.entries()) {
      if (!other || at === but) continue;
      for (const one of route.segments) for (const two of other.segments) cost += clash(one, two);
    }
    return cost;
  };
  const choose = (at: number) => {
    let best = Infinity;
    for (const route of all[at]!) {
      if (route.cost >= best) break;
      const cost = route.cost + met(route, at);
      if (cost < best) {
        best = cost;
        chosen[at] = route;
      }
    }
  };
  const order = edges
    .map((_, at) => at)
    .sort(
      (a, b) =>
        RANK[edges[a]!.kind] - RANK[edges[b]!.kind] ||
        (all[a]![0]?.cost ?? 0) - (all[b]![0]?.cost ?? 0),
    );
  // The first ones could not see the last ones.
  for (let pass = 0; pass < 3; pass++) for (const at of order) choose(at);

  let cost = guess(graph, columns) / 2 + Math.max(0, place.width - ROOM) / 12;
  for (const [at, route] of chosen.entries()) {
    if (route) cost += route.cost + met(route, at) / 2;
  }
  const labels: (Rect | null)[] = edges.map(() => null);
  for (const at of order) {
    if (!edges[at]!.label || !chosen[at]) continue;
    const found = name(edges[at]!.label, at, chosen, labels, place);
    labels[at] = found.rect;
    cost += found.cost;
  }
  return {
    cost,
    placed: {
      width: place.width,
      height: place.height,
      lanes: graph.lanes.map((_, lane) => ({
        y: lane * PITCH + LANE_GAP / 2,
        height: PITCH - LANE_GAP,
      })),
      blocks: place.blocks,
      links: chosen.map((route, at) => ({
        link: edges[at]!.link,
        points: route?.points ?? [],
        path: route ? round(route.points) : "",
        label: labels[at]!,
      })),
    },
  };
}

/** Where the label of a link stands on its line. */
function name(
  text: string,
  at: number,
  routes: (Route | undefined)[],
  labels: (Rect | null)[],
  { blocks, names, height }: Sheet,
): { cost: number; rect: Rect | null } {
  const [width, tall] = [labelWidth(text), 18];
  let best: { cost: number; rect: Rect | null } = { cost: Infinity, rect: null };
  for (const segment of routes[at]!.segments) {
    const flat = segment.a.y === segment.b.y;
    const room = length(segment) - (flat ? width : tall);
    for (let part = 0.1; part < 0.95; part += 0.1) {
      const x = segment.a.x + (segment.b.x - segment.a.x) * part;
      const y = segment.a.y + (segment.b.y - segment.a.y) * part;
      const rect = { x: x - width / 2, y: y - tall / 2, width, height: tall };
      let cost = Math.abs(part - 0.5) * 4 + (room < 24 ? 30 - room : 0);
      // Too near an end, it hides the arrow or a turn.
      const reach = (flat ? width : tall) / 2 + 9;
      if (Math.min(part, 1 - part) * length(segment) < reach) cost += 20;
      for (const block of blocks) if (touch(rect, block, 2)) cost += THROUGH;
      for (const other of names) if (touch(rect, other, 2)) cost += 60;
      for (const other of labels) if (other && touch(rect, other, 3)) cost += THROUGH;
      for (const [index, route] of routes.entries()) {
        if (index === at || !route) continue;
        for (const other of route.segments) if (hits(other, rect, 2)) cost += 60;
      }
      // Across the edge of a band, it would cut it.
      const border = Math.round(y / PITCH) * PITCH;
      if (Math.abs(y - border) < tall / 2 + LANE_GAP / 2 && border > 0 && border < height) cost += 6;
      if (cost < best.cost) best = { cost, rect };
    }
  }
  return best;
}

function touch(one: Rect, other: Rect, room: number): boolean {
  return (
    one.x < other.x + other.width + room &&
    other.x < one.x + one.width + room &&
    one.y < other.y + other.height + room &&
    other.y < one.y + one.height + room
  );
}

/** The line with round corners. */
function round(points: Point[]): string {
  const to = ({ x, y }: Point) => `${+x.toFixed(1)} ${+y.toFixed(1)}`;
  let path = `M${to(points[0]!)}`;
  for (let at = 1; at < points.length - 1; at++) {
    const [before, corner, after] = [points[at - 1]!, points[at]!, points[at + 1]!];
    const reach = (other: Point) => {
      const full = length({ a: corner, b: other });
      const part = Math.min(RADIUS, full / 2) / full;
      return {
        x: corner.x + (other.x - corner.x) * part,
        y: corner.y + (other.y - corner.y) * part,
      };
    };
    path += `L${to(reach(before))}Q${to(corner)} ${to(reach(after))}`;
  }
  return `${path}L${to(points.at(-1)!)}`;
}
