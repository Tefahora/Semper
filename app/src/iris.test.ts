import { expect, test } from "vitest";
import { DISCS, middle, OBJECTS } from "./alive";
import { Life, type Mood, paint, still, VIEW } from "./iris";

const flat = (life: Life, now: number) => {
  const { turn, petals, hole, ask } = life.at(now);
  const discs = petals.flatMap(({ distance, radius }, index) => {
    const angle = ((turn + index * 90) * Math.PI) / 180;
    return [distance * Math.cos(angle), distance * Math.sin(angle), radius];
  });
  return [...discs, hole, ask * 30];
};

test("whatever happens to the agents, and when, the large flower never jumps", () => {
  const life = new Life();
  let old: number[] | null = null;
  let now = 0;
  const story: [Mood, number][] = [["open", 1.2], ["work", 6.1], ["wait", 5], ["work", 0.4], ["wait", 0.3], ["calm", 0.2], ["work", 1], ["calm", 3]];
  for (const [mood, length] of story) {
    life.go(mood, now);
    for (const end = now + length; now < end; now += 1 / 60) {
      const next = flat(life, now);
      expect(next.every(Number.isFinite)).toBe(true);
      if (old) expect(Math.max(...next.map((value, index) => Math.abs(value - old![index]!)))).toBeLessThan(4.5);
      old = next;
    }
  }
  const { turn, petals } = life.at(now);
  expect(Math.abs(turn / 90 - Math.round(turn / 90))).toBeLessThan(0.01);
  expect(petals[0]!.distance).toBeCloseTo(-DISCS[0]!.y, 1);
});

test("it has an empty middle, and a question mark has the colour of what waits", () => {
  const size = VIEW;
  const data = new Uint8ClampedArray(4 * size * size);
  const dot = (x: number, y: number) => [...data.slice(4 * ((y + size / 2) * size + x + size / 2)).slice(0, 4)];
  paint(data, size, still("calm"), [0, 0, 0], [1, 0, 1]);
  expect(dot(0, 0)[3]).toBe(0);
  expect(dot(0, -30)).toEqual([0, 0, 0, 255]);
  paint(data, size, still("wait"), [0, 0, 0], [1, 0, 1]);
  // The same as the one of a conversation: each of its pieces is there.
  for (const { points } of OBJECTS.wait(0, 0)) {
    const [x, y] = middle(points).map(Math.round) as [number, number];
    if (Math.hypot(x, y) > 30 || x === 0) expect(dot(x, y)).toEqual([255, 0, 255, 255]);
  }
  expect(dot(-30, 0)[3]).toBe(0);
});
