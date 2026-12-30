import { expect, test } from "vitest";
import { close, keep, NO_TABS, show, type Tabs } from "./tabs";

const F = "C:\\p";
const names = ({ list, now }: Tabs) => [list.map(({ path, kept }) => (kept ? path : `(${path})`)).join(" "), now];

test("a file that is only looked at leaves its place to the next one", () => {
  let tabs = show(NO_TABS, F, { path: "a.ts" });
  tabs = show(tabs, F, { path: "C:\\p\\src\\b.ts" });
  expect(names(tabs)).toEqual(["(src/b.ts)", "src/b.ts"]);
  tabs = show(keep(tabs, "src/b.ts"), F, { path: "c.ts" });
  expect(names(tabs)).toEqual(["src/b.ts (c.ts)", "c.ts"]);
  // The same file, written in another way.
  tabs = show(tabs, F, { path: "SRC/b.ts", line: 3 });
  expect(names(tabs)).toEqual(["src/b.ts (c.ts)", "src/b.ts"]);
  expect(tabs.list[0]!.go).toEqual({ line: 3 });
  // Keeping a file does not go back to its line.
  expect(keep(show(tabs, F, { path: "c.ts" }), "c.ts").list[0]).toBe(tabs.list[0]);
});

test("closing a file shows the one beside it", () => {
  let tabs = NO_TABS;
  for (const path of ["a", "b", "c"]) tabs = show(tabs, F, { path }, true);
  expect(names(close(tabs, "a"))).toEqual(["b c", "c"]);
  expect(names(close(tabs, "c"))).toEqual(["a b", "b"]);
  expect(names(close(close(close(tabs, "c"), "b"), "a"))).toEqual(["", null]);
});
