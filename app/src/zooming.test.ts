import { expect, test } from "vitest";
import { bounded, STEP, turned, USUAL, whole } from "./zooming";

test("a notch of the wheel is a press of the button, two fingers go gently", () => {
  expect(turned(-100)).toBeCloseTo(STEP);
  expect(turned(100)).toBeCloseTo(1 / STEP);
  expect(turned(-1000)).toBeCloseTo(STEP);
  expect(turned(-2)).toBeLessThan(1.03);
});

test("all of the picture is seen, by its longest side", () => {
  expect(whole({ width: 1000, height: 200 }, { width: 500, height: 500 })).toBe(0.5);
  expect(whole({ width: 200, height: 1000 }, { width: 500, height: 500 })).toBe(0.5);
  expect(whole({ width: 100, height: 100 }, { width: 500, height: 500 })).toBe(USUAL);
  expect(bounded(100)).toBe(4);
  expect(bounded(0)).toBe(0.25);
});
