import { expect, test } from "vitest";
import { DONE, look, type Move, OBJECTS, type Piece, planned, type Step } from "./alive";
import { placeAt, type Scene, sentence, staged } from "./choreography";

const MOVES = Object.keys(OBJECTS) as Move[];
const reach = (pieces: Piece[]) => Math.max(...pieces.flatMap(({ points }) => points.flat().map(Math.abs)));
/** The longest way that a point goes between two pictures. */
const leap = (a: Piece[], b: Piece[]) =>
  Math.max(...a.flatMap(({ points }, piece) => points.map(([x, y], at) => Math.hypot(x - b[piece]!.points[at]![0], y - b[piece]!.points[at]![1]))));

test("each object is made of four pieces that stay in their place", () => {
  for (const move of MOVES) {
    for (let time = 0; time < 60; time += 0.41) {
      const pieces = OBJECTS[move](time, 1);
      expect(pieces.length).toBe(4);
      expect(pieces.flatMap(({ points }) => points.flat()).every(Number.isFinite), move).toBe(true);
      expect(reach(pieces), move).toBeLessThan(66);
    }
  }
});

test("an object becomes any other without a jump, even when it is interrupted", () => {
  for (const [index, from] of MOVES.entries()) {
    for (const to of MOVES.filter((move) => move !== from)) {
      const steps: Step[] = [{ state: from, at: 0, born: 0 }];
      const turn = (state: Move, at: number) => steps.push({ state, at, born: at, plan: planned(look(steps, at), OBJECTS[state](0, 1)) });
      const last = MOVES[(index + 3) % 6]!;
      let [before, now] = [look(steps, 2), 2];
      turn(to, 2);
      for (let frame = 0; frame < 24; frame++) {
        if (frame === 12) turn(last, now);
        now += frame === 0 || frame === 12 ? 0 : 1 / 60;
        const next = look(steps, now);
        expect(leap(before, next), `${from} ${to} ${last} ${frame}`).toBeLessThan(frame === 0 || frame === 12 ? 0.01 : 16);
        before = next;
      }
    }
  }
});

test("a sentence is whole and calm in the end, wherever its object rests", () => {
  for (const from of MOVES) {
    for (const to of MOVES) {
      const words = [{ x: 0, w: 30 }, { x: 30, w: 60 }];
      const make = (state: Move, at: number, x: number): Scene => ({ ...staged(state, x, 90, from === state && at > 0), state, at, letters: [10, 50, 90] });
      const first = make(from, 0, 12);
      const both = [first, make(to, 5, placeAt([first], 0, 5))];
      const after = 5 + DONE;
      expect(placeAt(both, 1, after)).toBeCloseTo(both[1]!.place, 1);
      expect(sentence(both, 0, after, words).opacity, `${from} ${to}`).toBeLessThan(0.01);
      const said = sentence(both, 1, after, words);
      expect(said.opacity).toBe(1);
      expect(said.right).toBeGreaterThan(1000);
      for (const word of said.words) expect([word.x, word.y, word.scale, word.opacity].map((value) => Math.round(value * 100) / 100 + 0)).toEqual([0, 0, 1, 1]);
    }
  }
});
