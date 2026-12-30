import { expect, test } from "vitest";
import { letters, arrange, type Flow, type Placed } from "./flow";
import { samples } from "./flow.samples";

type Rect = Placed["blocks"][number];
const touch = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The straight parts of a link, as thin rectangles. */
const parts = ({ points }: Placed["links"][number]): Rect[] =>
  points.slice(1).map((b, at) => {
    const a = points[at]!;
    return {
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      width: Math.abs(a.x - b.x) || 0.1,
      height: Math.abs(a.y - b.y) || 0.1,
    };
  });

/** What must hold whatever an agent tells. */
function check(flow: Flow, placed: Placed) {
  const rects = [...placed.blocks, ...placed.links.flatMap(({ label }) => label ?? [])];
  for (const [at, one] of rects.entries()) {
    expect(one.x).toBeGreaterThanOrEqual(0);
    expect(one.y).toBeGreaterThanOrEqual(0);
    expect(one.x + one.width).toBeLessThanOrEqual(placed.width);
    expect(one.y + one.height).toBeLessThanOrEqual(placed.height);
    if (at < placed.blocks.length) {
      const lane = placed.lanes[flow.blocks[at]!.lane]!;
      expect(one.y).toBeGreaterThan(lane.y);
      expect(one.y + one.height).toBeLessThan(lane.y + lane.height);
      for (const other of placed.blocks.slice(at + 1)) expect(touch(one, other)).toBe(false);
    }
  }
  expect(placed.links).toHaveLength(flow.links.length);
  for (const [at, link] of placed.links.entries()) {
    expect(link.path).toMatch(/^M[-\d. LQ]+$/);
    const ends = [flow.links[at]!.from, flow.links[at]!.to];
    for (const [index, block] of placed.blocks.entries()) {
      if (ends.includes(flow.blocks[index]!.id)) continue;
      for (const part of parts(link)) expect(touch(part, block)).toBe(false);
    }
  }
}

for (const [name, flow] of Object.entries(samples)) {
  test(`${name}: nothing hides anything, and the main path goes to the right`, () => {
    const placed = arrange(flow);
    check(flow, placed);
    const labels = placed.links.map(({ label }) => label);
    for (const [at, label] of labels.entries()) {
      expect(label !== null).toBe(flow.links[at]!.label !== "");
      if (!label) continue;
      for (const block of placed.blocks) expect(touch(label, block)).toBe(false);
      for (const other of labels.slice(at + 1)) expect(other && touch(label, other)).toBeFalsy();
      for (const [index, other] of placed.links.entries())
        if (index !== at) for (const part of parts(other)) expect(touch(label, part)).toBe(false);
    }
    const place = (id: string) => flow.blocks.findIndex((block) => block.id === id);
    for (const { from, to, kind } of flow.links) {
      if (kind !== "main" || place(from) > place(to)) continue;
      expect(placed.blocks[place(to)]!.x).toBeGreaterThanOrEqual(placed.blocks[place(from)]!.x);
    }
    expect(arrange(flow)).toEqual(placed);
  });
}

test("a flow drawn at random never sends a link through a block", () => {
  let seed = 7;
  const random = (below: number) => {
    seed = (seed * 16807) % 2147483647;
    return seed % below;
  };
  for (let round = 0; round < 40; round++) {
    const lanes = Array.from({ length: 1 + random(6) }, (_, at) => `Bande ${at}`);
    const blocks = Array.from({ length: 1 + random(14) }, (_, at) => ({
      id: `b${at}`,
      lane: random(lanes.length),
      title: "Un bloc",
      detail: "son détail",
    }));
    const links: Flow["links"] = [];
    for (let at = 0; at < blocks.length * 1.5; at++) {
      const [from, to] = [`b${random(blocks.length)}`, `b${random(blocks.length)}`];
      if (from === to || links.some((link) => link.from === from && link.to === to)) continue;
      links.push({ from, to, label: random(2) ? "fait" : "", kind: random(2) ? "main" : "side" });
    }
    const flow = { lanes, blocks, links };
    check(flow, arrange(flow));
  }
  // It takes two seconds alone, and more on a busy computer.
}, 30_000);

test("a link to nothing or to itself is left out", () => {
  const { pair } = samples;
  const wrong: Flow["links"] = [
    { from: "a", to: "gone", label: "", kind: "side" },
    { from: "a", to: "a", label: "", kind: "side" },
  ];
  const placed = arrange({ ...pair!, links: [...wrong, ...pair!.links] });
  expect(placed.links.map(({ link }) => link)).toEqual(pair!.links);
});

test("an empty flow draws nothing", () => {
  expect(arrange({ lanes: ["A"], blocks: [], links: [] }).blocks).toEqual([]);
});

test("the letters of East Asia fill a square", () => {
  expect(letters("注文する。", 10)).toBe(50);
  expect(letters("주문", 10)).toBe(20);
});
