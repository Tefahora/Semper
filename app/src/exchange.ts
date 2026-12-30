import type { Diagram } from "./api";
import { letters } from "./flow";

/** Places exchanges: who acts side by side, time from top to bottom. Each step has its row. */

export const ROW = 48;
export const ACTOR = { height: 48, top: 8 };
/** Where the numbers are, before the first actor. */
const LEFT = 44;
const EDGE = 8;
/** The name of a case, above its steps, and the room after them. */
const HEAD = 30;
const TAIL = 14;
/** What a step by itself draws beside its actor, before its words. */
const LOOP = 34;

interface PlacedStep {
  /** The top of its row. */
  y: number;
  /** The middle of its words, or their beginning for a step by itself. */
  label: number;
}

interface PlacedExchanges {
  width: number;
  height: number;
  /** `x` is the middle. */
  actors: { x: number; width: number }[];
  steps: PlacedStep[];
  /** Steps that only happen then. */
  cases: { name: string; y: number; height: number }[];
  /** From the first to the last step of each actor. */
  busy: { y: number; height: number }[];
  /** Someone is waited for, from the question to their answer. */
  waits: { x: number; y: number; height: number }[];
}

/** Where the arrow is in its row. */
export const LINE = 34;

export function place({ lanes, blocks, exchanges = [] }: Pick<Diagram, "lanes" | "blocks" | "exchanges">): PlacedExchanges {
  const widths = lanes.map((lane) => Math.max(110, letters(lane.name, 15) + 32));
  // The room between each actor and the next, and after the last one.
  const rooms = widths.map((width, at) => (at < widths.length - 1 ? (width + widths[at + 1]!) / 2 + 24 : width / 2));
  const steps = blocks.map(({ lane, title }, at) => ({ from: lane, to: exchanges[at]!.to, words: letters(title, 13) }));
  for (const { from, to, words } of steps) {
    const at = to < from ? from - 1 : from;
    rooms[at] = Math.max(rooms[at]!, words + (from === to ? LOOP + 24 : 40));
  }
  let x = LEFT + EDGE + widths[0]! / 2;
  const actors = widths.map((width, at) => {
    const placed = { x, width };
    x += rooms[at]!;
    return placed;
  });
  const width = Math.ceil(x + EDGE * 2);

  let y = ACTOR.top + ACTOR.height + 12;
  const cases: PlacedExchanges["cases"] = [];
  let open: PlacedExchanges["cases"][number] | undefined;
  const placed = steps.map(({ from, to }, at): PlacedStep => {
    const name = exchanges[at]!.case;
    if (open?.name !== (name || undefined)) {
      if (open) y += TAIL;
      open = name ? { name, y: y + 2, height: 0 } : undefined;
      if (open) {
        cases.push(open);
        y += HEAD;
      }
    }
    const row = y;
    y += ROW;
    if (open) open.height = y + 6 - open.y;
    const own = actors[from]!.x;
    const beside = actors[to < from ? from - 1 : from + 1]?.x ?? own;
    return { y: row, label: from === to ? own + LOOP : (own + beside) / 2 };
  });
  const waits = exchanges.flatMap(({ kind, to }, at) => {
    if (kind !== "wait") return [];
    const answer = steps.findIndex(({ from }, index) => index > at && from === to);
    const top = placed[at]!.y + LINE;
    const end = answer < 0 ? placed[at]!.y + ROW : placed[answer]!.y + LINE;
    return [{ x: actors[to]!.x, y: top, height: end - top }];
  });
  const busy = lanes.map((_, lane) => {
    const own = placed.filter((_, at) => steps[at]!.from === lane || steps[at]!.to === lane);
    const top = own.length ? own[0]!.y + LINE - 10 : 0;
    return { y: top, height: own.length ? own.at(-1)!.y + LINE + 10 - top : 0 };
  });
  return { width, height: y + 12, actors, steps: placed, cases, busy, waits };
}
