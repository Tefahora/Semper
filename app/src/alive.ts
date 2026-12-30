/**
 * What the flower of Semper becomes while an agent works. Its four petals unlock, travel and lock again into an object that says
 * what the agent does: always four pieces, that the eye can follow. Pure functions of time: `Scene.tsx` draws them.
 */

/** What an agent can be seen doing. */
export type Move = "think" | "search" | "read" | "write" | "run" | "wait";

export type Point = [x: number, y: number];
/** A closed outline of `N` points, all turning the same way, in a square of 100 around the middle, y down. */
export interface Piece {
  points: Point[];
  /** The higher is in front. */
  z: number;
}
/** What each petal becomes: which part, how much it turns on the way, from which point, and when it leaves. */
type Plan = { part: number; turn: number; shift: number; wait: number }[];
export interface Step {
  state: Move;
  at: number;
  /** Since when this object lives: the same one goes on for another sentence. */
  born: number;
  plan?: Plan;
}
interface Disc {
  x: number;
  y: number;
  r: number;
}
interface Track {
  length: number;
  at(s: number): [x: number, y: number, dx: number, dy: number];
}

const N = 128, TAU = Math.PI * 2, RAD = Math.PI / 180;
/** The logo itself. `Logo.tsx` shows it. */
export const LOGO = { distance: 21.5, radius: 27, gap: 5, hole: 19, corner: 2 };
/** The four discs, at rest: the first one is at the top. */
export const DISCS: Disc[] = [0, 1, 2, 3].map((i) => {
  const angle = (i - 1) * Math.PI / 2;
  return { x: LOGO.distance * Math.cos(angle), y: LOGO.distance * Math.sin(angle), r: LOGO.radius };
});
const GAP = LOGO.gap, CORNER = 3.5;

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, p: number) => a + (b - a) * p;
export const smooth = (p: number) => { p = clamp(p); return p * p * p * (p * (6 * p - 15) + 10); };
/** Leaves gently, arrives a little too far and comes back. */
const settle = (p: number) => { p = clamp(p); return smooth(p * 1.25) + 0.07 * Math.sin(Math.PI * clamp((p - 0.55) / 0.45)) ** 2; };
/** 0, 1, then 0 again, without any corner. */
export const bump = (p: number) => Math.sin(Math.PI * clamp(p)) ** 2;
const hash = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const WAVES: [number, number, number][] = [[0.7, 0.071, 2.1], [1.13, 0.053, 5.3], [0.31, 0.037, 0.9]];
/** Between -1 and 1, never the same way twice. */
const drift = (t: number, lane: number) => WAVES.reduce((all, [f, by, at]) => all + Math.sin(t * (f + lane * by) + lane * at), 0) / 3;
/** Cuts time in beats of unequal length: which one it is, and the seconds since it began. */
function beat(t: number, short: number, long: number, seed: number) {
  const size = 16, length = (n: number) => mix(short, long, hash(n % size + seed));
  let whole = 0;
  for (let n = 0; n < size; n++) whole += length(n);
  let n = Math.floor(t / whole) * size, left = t - Math.floor(t / whole) * whole;
  while (left >= length(n)) left -= length(n++);
  return { n, at: left, length: length(n) };
}

/** A line known by its length. */
function track(points: Point[]): Track {
  const far = [0];
  for (let i = 1; i < points.length; i++) far.push(far[i - 1]! + Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]));
  const length = far.at(-1)!;
  return {
    length,
    at(s) {
      let i = 1;
      while (i < points.length - 1 && far[i]! < s) i++;
      const [a, b] = [points[i - 1]!, points[i]!] as const, d = far[i]! - far[i - 1]! || 1, u = (s - far[i - 1]!) / d;
      return [mix(a[0], b[0], u), mix(a[1], b[1], u), (b[0] - a[0]) / d, (b[1] - a[1]) / d];
    },
  };
}
const arc = (x: number, y: number, r: number, from: number, to: number, count = 40) => Array.from({ length: count + 1 }, (_, i): Point => {
  const a = mix(from, to, i / count) * RAD; return [x + r * Math.cos(a), y + r * Math.sin(a)];
});
/** N points at equal distance along a closed outline. */
function even(outline: Point[]) {
  const closed = track([...outline, outline[0]!]);
  return Array.from({ length: N }, (_, i): Point => { const [x, y] = closed.at(closed.length * i / N); return [x, y]; });
}
/** The places along a way of this length, closer to each other in the soft corners. */
function stops(long: number, first: number, last: number) {
  const all: number[] = [];
  for (let i = 0; i <= 8; i++) all.push(first * (1 - Math.cos(i / 8 * Math.PI / 2)));
  for (let i = 1; i < 28; i++) all.push(mix(first, long - last, i / 28));
  for (let i = 8; i >= 0; i--) all.push(long - last * (1 - Math.cos(i / 8 * Math.PI / 2)));
  return all;
}
/** How much a soft corner takes, at a distance from the end. */
const inset = (end: number, r: number) => (end < r ? r - Math.sqrt(Math.max(0, r * r - (r - end) ** 2)) : 0);
/** The one brick of all objects: a thick line with soft corners. `half`: half its width, at each part of the way. */
function ribbon(line: Track, from: number, to: number, half: number | ((part: number) => number), corner = CORNER) {
  const width = typeof half === "function" ? half : () => half, long = to - from;
  const [first, last] = [Math.min(corner, width(0), long / 2), Math.min(corner, width(1), long / 2)];
  const side = (sign: number) => stops(long, first, last).map((s): Point => {
    const [x, y, dx, dy] = line.at(from + s);
    const off = sign * (width(s / long) - (s < long / 2 ? inset(s, first) : inset(long - s, last)));
    return [x - dy * off, y + dx * off];
  });
  return even([...side(-1), ...side(1).reverse()]);
}
const bar = (x0: number, y0: number, x1: number, y1: number, half: number, corner?: number) => { const line = track([[x0, y0], [x1, y1]]); return ribbon(line, 0, line.length, half, corner); };
const placed = (points: Point[], x: number, y: number, angle = 0, ox = 0, oy = 0) => {
  const c = Math.cos(angle * RAD), s = Math.sin(angle * RAD);
  return points.map(([px, py]): Point => [ox + x + c * (px - ox) - s * (py - oy), oy + y + s * (px - ox) + c * (py - oy)]);
};

/** A part of a circle, from one angle to another. */
interface Arc extends Disc {
  from: number;
  by: number;
}
/**
 * The petals of the logo: each disc is cut by the next one and by the empty centre, then every corner is a small circle that
 * touches both sides, so that nothing is sharp however large it is shown.
 */
export function petals(discs: Disc[], hole: number): Arc[][] {
  const centre = { x: 0, y: 0, r: hole }, far = (a: Disc, b: Disc) => Math.hypot(a.x - b.x, a.y - b.y);
  /** The two places for a circle of radius `r` that touches both. The nearest to the centre comes first. */
  const corners = (a: Disc, b: Disc, r: number) => {
    const [x, y] = [b.x - a.x, b.y - a.y], apart = Math.hypot(x, y);
    const along = (a.r ** 2 - b.r ** 2 + apart ** 2) / (2 * apart), aside = Math.sqrt(Math.max(0, a.r ** 2 - along ** 2));
    const at = (s: number): Disc => ({ x: a.x + (x * along - y * aside * s) / apart, y: a.y + (y * along + x * aside * s) / apart, r });
    return [at(1), at(-1)].sort((p, q) => far(p, centre) - far(q, centre));
  };
  const near = (all: Disc[], to: Disc) => all.sort((a, b) => far(a, to) - far(b, to))[0]!;
  const wider = (disc: Disc, by: number) => ({ ...disc, r: disc.r + by });
  return discs.map((own, i) => {
    const next = wider(discs[(i + 1) % 4]!, GAP), { corner: r } = LOGO;
    const tip = corners(wider(own, -r), wider(next, r), r)[1]!;
    const start = near(corners(wider(own, -r), wider(centre, r), r), discs[(i + 3) % 4]!);
    const end = near(corners(wider(next, r), wider(centre, r), r), own);
    const angle = (of: Disc, to: Disc) => Math.atan2(to.y - of.y, to.x - of.x);
    const arc = (disc: Disc, from: number, to: number, way: number): Arc => ({ ...disc, from, by: way * ((((to - from) * way) % TAU + TAU) % TAU) });
    // The long way round its disc, back along the centre, then along the next petal.
    return [
      arc(own, angle(own, tip), angle(own, start), -1),
      arc(start, angle(own, start), angle(start, centre), -1),
      arc(centre, angle(centre, start), angle(centre, end), 1),
      arc(end, angle(end, centre), angle(end, next), -1),
      arc(next, angle(next, end), angle(next, tip), 1),
      arc(tip, angle(tip, next), angle(own, tip), -1),
    ];
  });
}
/** Where an arc is, at a part of its way. */
export const along = ({ x, y, r, from, by }: Arc, part: number): Point => [x + r * Math.cos(from + by * part), y + r * Math.sin(from + by * part)];
/** How many points on each arc of a petal: N in all. Reversed: all pieces turn alike. */
const SHARES = [68, 5, 14, 8, 28, 5];
const outline = (arcs: Arc[]) => arcs.flatMap((arc, i) => Array.from({ length: SHARES[i]! }, (_, at) => along(arc, at / SHARES[i]!))).reverse();

/** From 0 to 1 as a real spring: how many swings a second, and how fast it calms down. */
export function swing(t: number, swings: number, damping: number) {
  if (t <= 0) return 0;
  const speed = TAU * swings, rest = Math.sqrt(1 - damping * damping);
  return 1 - Math.exp(-damping * speed * t) * (Math.cos(speed * rest * t) + damping / rest * Math.sin(speed * rest * t));
}
/** The flower at work, large or small: it tightens, then opens by a quarter of a turn. Degrees, and units of the logo.
 * `depth`: how much it tightens. */
export function iris(t: number, depth = 1) {
  const LENGTH = 2.3, turns = Math.floor(t / LENGTH), at = t - turns * LENGTH;
  const shut = (time: number) => depth * smooth(time / 0.8) * (1 - swing(time - 0.86, 1.35, 0.58));
  return {
    turn: 90 * turns - 12 * smooth(at / 0.8) + 102 * swing(at - 0.84, 1.05, 0.72),
    hole: LOGO.hole - 12.5 * shut(at),
    petals: DISCS.map((_, i) => { const closed = shut(at - i * 0.02); return { distance: LOGO.distance - 5.2 * closed, radius: LOGO.radius - 2 * closed }; }),
  };
}

/* Objects
 * `t`: seconds of its own life. `life`: 0 when nothing may move. `end`: where the sentence ends, for what goes there. */
const RING = { x: -9, y: -9, r: 28, half: 6.5 };
const bend = (a: Point, b: Point, c: Point, d: Point) => Array.from({ length: 30 }, (_, i): Point => {
  const u = (i + 1) / 30, v = 1 - u; const along = (k: 0 | 1) => v ** 3 * a[k] + 3 * v * v * u * b[k] + 3 * v * u * u * c[k] + u ** 3 * d[k];
  return [along(0), along(1)];
});
const HOOK = track([...arc(0, -20, 20, 186, 402, 60), ...bend([14.86, -6.62], [10.18, -1.42], [0, 4.5], [0, 17]), [0, 21]]);
/** Half of the frame of a window: from the gap at the top to the gap at the bottom. */
const FRAME = track([[-9, -33], ...arc(-30, -22, 11, 270, 180, 14), ...arc(-30, 22, 11, 180, 90, 14), [3, 33]]);
/** Where the tip of the pencil is when it begins. */
export const NIB = -30;

export const OBJECTS: Record<Move, (t: number, life: number, end?: number) => Piece[]> = {
  // The logo, as an iris. In a line its centre is a few dots wide: closed more, it would be blurred.
  think(t, life) {
    const { turn, hole, petals: own } = iris(life * t, 0.55);
    const discs = own.map(({ distance, radius }, i) => { const a = (i * 90 - 90) * RAD; return { x: Math.cos(a) * distance, y: Math.sin(a) * distance, r: radius }; });
    return petals(discs, hole).map((arcs) => ({ points: placed(outline(arcs), 0, 0, turn), z: 0 }));
  },

  // A magnifying glass: three petals make the ring, one the handle. It looks here, then there, and the ring focuses.
  search(t, life) {
    const { n, at } = beat(t, 0.75, 1.5, 3), go = settle(at / 0.55), late = settle((at - 0.07) / 0.55);
    const spot = (k: number): Point => { const a = k * 2.4 + 1.3 * hash(k); return k < 1 ? [0, 0] : [6.5 * Math.cos(a), 5.5 * Math.sin(a)]; };
    const [a, b] = [spot(n), spot(n + 1)];
    const [x, y] = [life * mix(a[0], b[0], go), life * mix(a[1], b[1], go)], lean = life * mix(a[0], b[0], late) * 1.5;
    const focus = life * 40 * (n + settle((at - 0.1) / 0.6));
    const { x: cx, y: cy, r, half } = RING, open = (GAP + 1) / r / RAD;
    const pieces = [0, 1, 2].map((i) => {
      const line = track(arc(cx, cy, r, i * 120 - 15 + open / 2, i * 120 + 105 - open / 2));
      return { points: placed(ribbon(line, 0, line.length, half), x, y, focus, cx, cy), z: 0 };
    });
    const from = (r + half + GAP - 0.5) * Math.SQRT1_2;
    pieces.push({ points: placed(bar(cx + from, cy + from, 41, 41, 8.5, 5), x, y, lean, cx, cy), z: 1 });
    return pieces;
  },

  // An open book, two sheets on each side. One turns over, the lowest passes under to the other side.
  read(t, life) {
    const { n, at } = beat(t, 1.25, 2.3, 11), p = life * clamp((at - 0.45) / 0.78), turned = life ? n : 0;
    const [IN, OUT, H, UNDER, LESS] = [GAP / 2, 46, 47, 15, 3] as const;
    const valley = (x: number) => -24 - 11 * Math.sin(Math.min(Math.abs(x) / OUT * 2.1, 2));
    /** From x0 to x1, `down` below the top sheet. `lift`: how high its edge goes, `tip`: on which side this edge is. */
    const sheet = (x0: number, x1: number, down: number, lift = 0, tip = 1) => {
      const long = x1 - x0, r = Math.min(CORNER, long / 2);
      const side = (low: boolean) => stops(long, r, r).map((s): Point => {
        const soft = inset(Math.min(s, long - s), r), high = lift * (0.6 + 0.4 * tip * (2 * s / long - 1));
        return [x0 + s, valley(x0 + s) + down - high + (low ? H - soft : soft)];
      });
      return even([...side(false), ...side(true).reverse()]);
    };
    const e = smooth(p), rest = settle((p - 0.12) / 0.88);
    const roles: (() => Piece)[] = [
      () => { // The sheet that turns: never thinner than a finger, it stands up and falls on the other side.
        const angle = Math.PI * e, x = OUT * Math.cos(angle), inner = IN * Math.cos(angle);
        const middle = (x + inner) / 2, half = Math.hypot((x - inner) / 2, 6 * bump(p));
        return { points: sheet(middle - half, middle + half, 0, 22 * Math.sin(angle), Math.cos(angle)), z: 3 };
      },
      () => ({ points: sheet(IN, OUT - LESS * (1 - e), UNDER * (1 - rest)), z: 2 }),
      () => ({ points: sheet(mix(LESS - OUT, IN, e), mix(-IN, OUT - LESS, e), UNDER), z: 1 }),
      () => ({ points: sheet(LESS * e - OUT, -IN, UNDER * rest), z: 2 }),
    ];
    // After a turn, the sheets of the right are 1 (top) and 2, those of the left 0 (top) and 3.
    return [0, 1, 2, 3].map((i) => roles[(((i - turned) % 4) + 4) % 4]!());
  },

  // A pencil (rubber, body, tip) and the line it writes. Word after word, then it starts again.
  write(t, life) {
    const { n, at, length } = beat(t, 2.3, 3.2, 23), back = 0.62, home = clamp((at - (length - back)) / back);
    const words = 3, w = clamp(at / (length - back)) * words, word = Math.min(words - 1, Math.floor(w)), on = w - word;
    const LEFT = -44, first = 14, start = NIB, end = start + 18 + 4 * hash(n + 40);
    const way = (word + smooth(on / 0.86)) / words, busy = home > 0 ? 0 : bump(on / 0.86);
    const tip = life ? mix(mix(start, end, way), start, smooth((home - 0.3) / 0.7)) : start + 12;
    const left = life ? mix(mix(LEFT, end - first, smooth(home / 0.6)), LEFT, smooth((home - 0.3) / 0.7)) : LEFT;
    const lift = life * (7 * bump(home) + 1.6 * busy * (1 + Math.sin(t * 21 + 1.2)));
    const lean = -50 + life * (3.2 * busy * Math.sin(t * 21) + 5 * way * (1 - smooth(home)) + 2 * drift(t, 3)), y = 28.5 - lift;
    const along = track([[tip, y], [tip + 100 * Math.cos(lean * RAD), y + 100 * Math.sin(lean * RAD)]]);
    const nib = 22, wide = 14, body = nib + GAP, rubber = body + 37 + GAP;
    return [
      { points: ribbon(along, 0, nib, (u) => mix(2.4, wide, Math.min(1, u * 1.04)), 4), z: 2 },
      { points: ribbon(along, body, body + 37, wide), z: 1 },
      { points: ribbon(along, rubber, rubber + 11, wide, 5), z: 1 },
      { points: bar(left, 40.5, Math.max(tip + 1, left + first), 40.5, 5.5, 5.5), z: 0 },
    ];
  },

  // A terminal: two petals make the window, one the prompt, one the cursor. In a line, the cursor goes to the sentence.
  run(t, life, end) {
    const { n, at, length } = beat(t, 1.7, 2.6, 31), typed = clamp((at - 0.25) / (length - 0.95)), keys = 3 + Math.floor(hash(n + 7) * 2);
    const k = Math.min(keys - 1, Math.floor(typed * keys)), done = life * (k + smooth((typed * keys - k) / 0.55)) / keys;
    const send = (at - (length - 0.62)) / 0.62, push = life * bump(send), reach = done * (1 - life * settle(send));
    const away = end !== undefined, wide = mix(19, 11, reach), frame = ribbon(FRAME, 0, FRAME.length, 5.5);
    const cx = (away ? -9 : -23) + 5 * push, cy = away ? 0 : -4;
    const prompt = track([[cx, cy - 13], [cx + 11.2, cy - 1.6], ...arc(cx + 9.6, cy, 2.2, -45, 45, 6), [cx + 11.2, cy + 1.6], [cx, cy + 13]]);
    const left = away ? end : 1 + 13 * reach, low = away ? 19 : 12;
    return [
      { points: placed(frame, -1.6 * push, 0), z: 0 },
      { points: placed(frame, 1.6 * push, 0, 180), z: 0 },
      { points: ribbon(prompt, 0, prompt.length, 5.5), z: 1 },
      { points: bar(left, low, left + wide + (away ? 9 : 0), low, 5.5), z: 1 },
    ];
  },

  // A question mark: it waits, then rises on its toes to be seen.
  wait(t, life) {
    const { n, at } = beat(t, 1.9, 3.2, 47), call = (from: number, long: number) => bump((at - from) / long) * life * (n % 3 === 2 ? 1.35 : 1);
    const crouch = call(0.55, 0.34), jump = call(0.76, 0.5), dot = call(0.84, 0.46), again = call(1.2, 0.36);
    const tilt = life * 2.2 * drift(t, 4) + (n % 2 ? 7 : -7) * call(0.8, 0.8);
    const up = -7 * jump + 2.4 * crouch - 2 * again + life * 0.7 * drift(t * 1.5, 1), tall = 1 + 0.045 * (jump - 1.5 * crouch);
    const body = (from: number, to: number) => placed(ribbon(HOOK, from, to, 7.5).map(([x, y]): Point => [x / tall, 20 + (y - 20) * tall]), 0, up, tilt, 0, 30);
    const L = HOOK.length, cut = GAP + 0.5, a = L * 0.33, b = L * 0.81;
    return [
      { points: body(0, a - cut / 2), z: 0 },
      { points: body(a + cut / 2, b - cut / 2), z: 0 },
      { points: body(b + cut / 2, L), z: 0 },
      { points: placed(bar(-8.5, 38, 8.5, 38, 8.5, 8.5).map(([x, y]): Point => [x * (1 + 0.1 * crouch), 46 + (y - 46) * (1 - 0.1 * crouch)]), 0, -4.5 * dot), z: 0 },
    ];
  },
};

/* Transformation
 * A step lies over what was there before, which goes on living under it: so a new one can begin at any moment without a
 * jump. Its plan says which petal becomes which part, and how much it turns on the way. */
export const middle = (points: Point[]): Point => { let x = 0, y = 0; for (const p of points) { x += p[0]; y += p[1]; } return [x / points.length, y / points.length]; };
const ORDERS = (() => { const all: number[][] = [], go = (o: number[]): void => void (o.length === 4 ? all.push(o) : [0, 1, 2, 3].forEach((i) => o.includes(i) || go([...o, i]))); go([]); return all; })();

/** The turn and the first point that make one outline look the most like another. */
function match(A: Point[], B: Point[]) {
  const [ca, cb] = [middle(A), middle(B)];
  let best = { cost: Infinity, turn: 0, shift: 0 }, sizes = 0;
  for (let i = 0; i < N; i++) sizes += (A[i]![0] - ca[0]) ** 2 + (A[i]![1] - ca[1]) ** 2 + (B[i]![0] - cb[0]) ** 2 + (B[i]![1] - cb[1]) ** 2;
  for (let shift = 0; shift < N; shift++) {
    let dot = 0, cross = 0;
    for (let i = 0; i < N; i += 2) {
      const a = A[i]!, b = B[(i + shift) % N]!, ax = a[0] - ca[0], ay = a[1] - ca[1], bx = b[0] - cb[0], by = b[1] - cb[1];
      dot += ax * bx + ay * by; cross += ax * by - ay * bx;
    }
    const turn = Math.atan2(cross, dot), off = Math.max(0, sizes - 4 * Math.hypot(dot, cross)) / N;
    // Clockwise is the way of the flower: a little cheaper.
    const cost = off + 55 * (turn / Math.PI) ** 2 * (turn < 0 ? 1.5 : 1);
    if (cost < best.cost) best = { cost, turn, shift };
  }
  best.cost += 0.22 * Math.hypot(ca[0] - cb[0], ca[1] - cb[1]) ** 2;
  return best;
}
export function planned(from: Piece[], to: Piece[]): Plan {
  const pairs = from.map((a) => to.map((b) => match(a.points, b.points)));
  const centres = (all: Piece[]) => all.map(({ points }) => middle(points)), starts = centres(from), ends = centres(to);
  /** Petals that would meet on the way: another order is better. */
  const crowd = (order: number[]) => {
    let all = 0;
    for (const u of [0.3, 0.5, 0.7]) {
      const at = order.map((part, i): Point => [mix(starts[i]![0], ends[part]![0], u), mix(starts[i]![1], ends[part]![1], u)]);
      for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) all += Math.max(0, 34 - Math.hypot(at[i]![0] - at[j]![0], at[i]![1] - at[j]![1])) ** 2;
    }
    return all;
  };
  const cost = (order: number[]) => order.reduce((all, part, i) => all + pairs[i]![part]!.cost, 0.8 * crowd(order));
  const order = ORDERS.reduce((best, o) => (cost(o) < cost(best) ? o : best));
  // They leave one after the other: first the one that goes the furthest out, so it makes room.
  const far = order.map((part) => Math.hypot(...ends[part]!));
  return order.map((part, i) => ({ part, turn: pairs[i]![part]!.turn, shift: pairs[i]![part]!.shift, wait: far.filter((b) => b > far[i]!).length * 0.032 }));
}

/** The answer of a spring at rest, to a step. */
function spring(t: number, speed: number, damp: number) {
  if (t <= 0) return 0;
  t = t * t / (t + 0.06);
  const w = speed * Math.sqrt(1 - damp * damp);
  return 1 - Math.exp(-damp * speed * t) * (Math.cos(w * t) + damp * speed / w * Math.sin(w * t));
}
/** After this, nothing of a transformation is left. */
export const DONE = 1.5;
const TRAVEL = 0.54;

function become(from: Piece[], to: Piece[], plan: Plan, t: number): Piece[] {
  return from.map(({ points: A, z }, i) => {
    const { part, turn, shift, wait } = plan[i]!, B = to[part]!.points, own = t - wait;
    const spin = spring(own - 0.01, 13.5, 0.7), morph = spring(own - 0.015, 15.5, 0.86);
    const go = bump(own / TRAVEL), ready = bump(own / 0.2);
    const [ca, cb] = [middle(A), middle(B)], [dx, dy] = [cb[0] - ca[0], cb[1] - ca[1]], way = Math.hypot(dx, dy) || 1;
    // Too far is a few units, however long the way.
    const near = spring(own, 14.5, 0.74), move = near > 1 ? 1 + (near - 1) * Math.min(1, 40 / way) : near;
    // On an arc, the way the flower turns, and a little outside: the pieces unlock before they travel.
    const bend = Math.min(0.2, 9 / way) * go;
    let [x, y] = [ca[0] + dx * move + dy * bend, ca[1] + dy * move - dx * bend];
    const far = Math.hypot(x, y) || 1, push = (6 * go - 2 * ready) * Math.min(1, far / 12);
    x += x / far * push; y += y / far * push;
    const angle = turn * spin - 0.1 * Math.sign(turn) * ready, [c, s] = [Math.cos(angle), Math.sin(angle)], [bc, bs] = [Math.cos(turn), Math.sin(turn)];
    // It folds on the way, and stretches along it.
    const fold = 1 - 0.12 * go, long = 1 + 0.14 * go * Math.min(1, way / 40), [ux, uy] = dx || dy ? [dx / way, dy / way] : [1, 0];
    const points = A.map((a, k): Point => {
      const b = B[(k + shift) % N]!, bx = b[0] - cb[0], by = b[1] - cb[1];
      const px = mix(a[0] - ca[0], bc * bx + bs * by, morph), py = mix(a[1] - ca[1], bc * by - bs * bx, morph);
      const qx = (c * px - s * py) * fold, qy = (s * px + c * py) * fold, l = (qx * ux + qy * uy) * long, w = (qy * ux - qx * uy) / long;
      return [x + l * ux - w * uy, y + l * uy + w * ux];
    });
    return { points, z: mix(z, to[part]!.z, clamp(own / TRAVEL)) };
  });
}

/** Its own life begins slowly, once it is recognised. */
const lived = (t: number) => { t = Math.max(0, t); return t * t / (t + 0.6); };
/** What is seen at a moment: four pieces, always in the same order. `end(index)`: where the sentence of a step ends. */
export function look(steps: Step[], now: number, end: (index: number) => number | undefined = () => undefined): Piece[] {
  let pieces: Piece[] | null = null;
  steps.forEach(({ state, at, born, plan }, i) => {
    const own = OBJECTS[state](lived(now - born), 1, end(i));
    if (pieces) pieces = become(pieces, own, plan!, now - at);
    else pieces = plan ? plan.map(({ part, shift }) => ({ z: own[part]!.z, points: own[part]!.points.map((_, k, all) => all[(k + shift) % N]!) })) : own;
  });
  return pieces!;
}
