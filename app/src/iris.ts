/**
 * The large flower of the home page, that speaks for all the agents. At work it is an iris, as in a conversation.
 * To ask, its petals become dots, and these the question mark of `alive.ts`: the one of every agent that waits. Pure functions of time: `Flower.tsx` shows them.
 */
import { clamp, DISCS, iris, LOGO, look, middle, mix, OBJECTS, type Piece, type Point, smooth, swing } from "./alive";

export type Mood = "open" | "calm" | "work" | "wait";
/** One picture. Degrees, and units of the logo. */
export interface Pose {
  turn: number;
  /** From the middle, and as a disc. */
  petals: { distance: number; radius: number }[];
  hole: number;
  /** From the flower, 0, to the question mark, 1. */
  ask: number;
  /** The parts of the question mark, while there is something of it. */
  sign?: Point[][];
}
type Colour = number[];

const TAU = Math.PI * 2;
/** How many units a picture shows, from side to side: more than the flower, that goes a little too far. */
export const VIEW = 116;
/** After this, an opening or a return to calm moves no more. */
export const SETTLED = 2.4;

const pose = (change: Partial<Omit<Pose, "petals">>, petal = (_: number) => ({ distance: LOGO.distance, radius: LOGO.radius })): Pose => ({
  turn: 0,
  hole: LOGO.hole,
  ask: 0,
  ...change,
  petals: DISCS.map((_, index) => petal(index)),
});

/** Where the petal at the top goes, then the next ones clockwise. */
const parts = (pieces: Piece[]) => [0, 1, 3, 2].map((part) => pieces[part]!.points);

const MOODS: Record<Mood, (t: number) => Pose> = {
  open(t) {
    const grown = clamp(swing(t - 0.05, 1.25, 0.62), 0, 1.04);
    return pose(
      { turn: -150 * (1 - clamp(t / 1.15)) ** 4, hole: mix(-3, LOGO.hole, swing(t - 0.2, 1.25, 0.7)) },
      (index) => ({ distance: LOGO.distance * swing(t - 0.05 - index * 0.025, 1.25, 0.6), radius: LOGO.radius * grown }),
    );
  },
  calm(t) {
    const wave = Math.exp(-5 * t) * Math.sin(TAU * 1.5 * t);
    return pose({ hole: LOGO.hole + 2.6 * wave }, () => ({ distance: LOGO.distance + 3.2 * wave, radius: LOGO.radius + 0.5 * wave }));
  },
  work: (t) => ({ ask: 0, ...iris(t) }),
  wait: (t) => pose({ ask: 1, sign: parts(look([{ state: "wait", at: 0, born: 0 }], t)) }),
};

/** As it is when nothing may move. */
export const still = (mood: Mood) => (mood === "wait" ? pose({ ask: 1, sign: parts(OBJECTS.wait(0, 0)) }) : pose({}));

function between(a: Pose, b: Pose, part: number, base: number): Pose {
  return {
    turn: mix(a.turn, b.turn + base, part),
    hole: mix(a.hole, b.hole, part),
    ask: mix(a.ask, b.ask, part),
    sign: b.sign ?? a.sign,
    petals: a.petals.map((petal, index) => ({
      distance: mix(petal.distance, b.petals[index]!.distance, part),
      radius: mix(petal.radius, b.petals[index]!.radius, part),
    })),
  };
}

/** From one mood to another: both go on living while one gives way, so that nothing ever jumps. */
export class Life {
  private acts: { mood: Mood; at: number; base: number }[] = [];

  go(mood: Mood, now: number) {
    // It arrives on a quarter of a turn that is ahead: there the flower looks as at rest.
    const base = this.acts.length ? Math.ceil((this.at(now).turn + (mood === "work" ? 0 : 12)) / 90) * 90 : 0;
    this.acts.push({ mood, at: now, base });
  }

  at(now: number): Pose {
    let seen: Pose | null = null;
    let before: Mood | null = null;
    for (const { mood, at, base } of this.acts) {
      const own = MOODS[mood](Math.max(0, now - at));
      const asks = mood === "wait" || before === "wait";
      const part = (now - at) / (asks ? 1 : mood === "calm" ? 0.8 : 0.55);
      // To the question mark and back, each stage has its own ease, in `paint`.
      seen = seen ? between(seen, own, asks ? clamp(part) : smooth(part), base) : { ...own, turn: own.turn + base };
      before = mood;
    }
    while (this.acts.length > 1 && now - this.acts.at(-1)!.at > 1) this.acts.shift();
    return seen!;
  }
}

/** How far a point is from an edge, less than 0 inside. This one is where two shapes meet, with a round corner. */
function meet(a: number, b: number) {
  const [u, v] = [Math.max(LOGO.corner + a, 0), Math.max(LOGO.corner + b, 0)];
  return Math.min(-LOGO.corner, Math.max(a, b)) + Math.sqrt(u * u + v * v);
}
/** The same for an outline of straight lines. */
function outside(x: number, y: number, points: Point[]) {
  let [nearest, inside] = [Infinity, false];
  let [ax, ay] = points.at(-1)!;
  for (const [bx, by] of points) {
    const [dx, dy, px, py] = [bx - ax, by - ay, x - ax, y - ay];
    const part = clamp((px * dx + py * dy) / (dx * dx + dy * dy || 1));
    nearest = Math.min(nearest, (px - part * dx) ** 2 + (py - part * dy) ** 2);
    if (ay > y !== by > y && px < (dx * py) / dy) inside = !inside;
    [ax, ay] = [bx, by];
  }
  return Math.sqrt(nearest) * (inside ? -1 : 1);
}
const DOT = 8.2;

/** Fills a square picture, dot by dot from the distance to the edges: they are sharp at any size, whatever the shape. */
export function paint(data: Uint8ClampedArray, size: number, { turn, petals, hole: open, ask, sign: outlines }: Pose, ink: Colour, asking: Colour) {
  const scale = size / VIEW;
  // Each petal becomes a dot, the dot goes to its place, and there it becomes a part of the sign.
  const [small, gone, sign] = [smooth(ask / 0.5), smooth((ask - 0.25) / 0.6), smooth((ask - 0.6) / 0.4)];
  const hole = mix(open, -6, smooth((ask - 0.3) / 0.2));
  const quarter = ((Math.round(turn / 90) % 4) + 4) % 4;
  const discs = petals.map(({ distance, radius }, index) => {
    const angle = ((turn + index * 90 - 90) * Math.PI) / 180;
    const outline = outlines?.[(index + quarter) % 4] ?? [];
    const [px, py] = outline.length ? middle(outline) : [0, 0];
    const reach = Math.max(0, ...outline.map(([x, y]) => Math.hypot(x - px, y - py)));
    return {
      outline,
      reach,
      px,
      py,
      x: mix(distance * Math.cos(angle), px, gone),
      y: mix(distance * Math.sin(angle), py, gone),
      radius: mix(radius, DOT, small),
    };
  });
  const edge = (x: number, y: number) => {
    let nearest = Infinity;
    for (let index = 0; index < 4; index++) {
      const own = discs[index]!;
      if (own.radius <= 0) continue;
      let far = 0;
      if (sign < 1) {
        const next = discs[(index + 1) % 4]!;
        const beyond = next.radius > 0 ? next.radius + LOGO.gap - Math.sqrt((x - next.x) ** 2 + (y - next.y) ** 2) : -1000;
        far = meet(meet(Math.sqrt((x - own.x) ** 2 + (y - own.y) ** 2) - own.radius, beyond), hole - Math.sqrt(x * x + y * y));
      }
      if (sign > 0) {
        const [px, py] = [x - own.x + own.px, y - own.y + own.py];
        // Whole, it is not looked at from where another one is closer for sure.
        if (sign === 1 && Math.hypot(px - own.px, py - own.py) - own.reach > nearest) continue;
        far = mix(far, outside(px, py, own.outline), sign);
      }
      if (far < nearest) nearest = far;
    }
    return nearest * scale;
  };
  const colour = ink.map((value, index) => Math.round(255 * mix(value, asking[index]!, clamp(ask))));
  data.fill(0);
  // By squares: only those that an edge goes through are looked at dot by dot.
  const SIDE = 8;
  for (let top = 0; top < size; top += SIDE) {
    for (let left = 0; left < size; left += SIDE) {
      const far = edge((left + SIDE / 2) / scale - VIEW / 2, (top + SIDE / 2) / scale - VIEW / 2);
      const whole = Math.abs(far) > SIDE * 1.1 + 1;
      if (whole && far > 0) continue;
      for (let y = top; y < Math.min(size, top + SIDE); y++) {
        for (let x = left; x < Math.min(size, left + SIDE); x++) {
          const at = 4 * (y * size + x);
          data[at] = colour[0]!;
          data[at + 1] = colour[1]!;
          data[at + 2] = colour[2]!;
          data[at + 3] = whole ? 255 : 255 * clamp(0.5 - edge((x + 0.5) / scale - VIEW / 2, (y + 0.5) / scale - VIEW / 2));
        }
      }
    }
  }
}
