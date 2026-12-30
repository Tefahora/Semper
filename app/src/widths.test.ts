import { expect, test } from "vitest";
import { scaleOf } from "./widths";

test("a page is made smaller to be seen whole, and never larger by itself", () => {
  expect(scaleOf("fit", 500, 1)).toBe(1);
  expect(scaleOf("computer", 640, 1)).toBe(0.5);
  expect(scaleOf("phone", 640, 1)).toBe(1);
  expect(scaleOf("computer", 640, 2)).toBe(1);
});
