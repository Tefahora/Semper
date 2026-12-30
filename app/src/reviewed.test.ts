import { expect, test } from "vitest";
import { mark, readReviewed } from "./reviewed";

test("a file is read as it was: other contents are not", () => {
  const read = mark(mark({}, "1 a.ts", "x"), "1 b.ts", "y");
  expect(read).toEqual({ "1 a.ts": "x", "1 b.ts": "y" });
  expect(mark(read, "1 a.ts", "z")["1 a.ts"]).toBe("z");
  expect(mark(read, "1 a.ts", null)).toEqual({ "1 b.ts": "y" });
});

test("what cannot be read is nothing, and the oldest go first", () => {
  expect([readReviewed(null), readReviewed("{"), readReviewed("[1]")]).toEqual([{}, {}, {}]);
  let read = {};
  for (let at = 0; at < 2001; at++) read = mark(read, `f${at}`, "x");
  expect(Object.keys(read)).toHaveLength(2000);
  expect(read).not.toHaveProperty("f0");
});
