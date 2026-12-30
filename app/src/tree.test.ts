import { expect, test } from "vitest";
import type { Change } from "./api";
import { amounts, around, rows, tree } from "./tree";

const draw = (nodes: ReturnType<typeof tree>, ...open: string[]) =>
  rows(nodes, new Set(open)).map(
    ({ node, label, depth }) => `${"  ".repeat(depth)}${label}${node.children ? "/" : ""}${node.ignored ? " ?" : ""}`,
  );

test("folders first, and one that only holds another is on the same line", () => {
  const nodes = tree(["b.ts", "a10.ts", "a2.ts", "src/deep/er/x.ts", "src/deep/er/y.ts", "lib/z.ts"], []);
  expect(draw(nodes)).toEqual(["lib/", "src/deep/er/", "a2.ts", "a10.ts", "b.ts"]);
  expect(draw(nodes, ...around("src/deep/er/x.ts"))).toEqual([
    "lib/",
    "src/deep/er/",
    "  x.ts",
    "  y.ts",
    "a2.ts",
    "a10.ts",
    "b.ts",
  ]);
});

test("another folder of the project has its own place, with whole paths", () => {
  const nodes = tree(["a.ts", "D:/other/src/b.ts"], ["D:\\other"]);
  expect(draw(nodes)).toEqual(["other/", "a.ts"]);
  expect(draw(nodes, ...around("D:/other/src/b.ts"))).toEqual(["other/", "  src/", "    b.ts", "a.ts"]);
  expect(nodes[0]!.path).toBe("D:/other");
});

test("what Git ignores is only added where it was read", () => {
  const nodes = tree(["src/a.ts"], [], {
    target: [{ name: "debug", folder: true }],
    "": [
      { name: "src", folder: true },
      { name: "target", folder: true },
      { name: "x.log", folder: false },
    ],
  });
  expect(draw(nodes, "target")).toEqual(["src/", "target/debug/ ?", "x.log ?"]);
});

test("a folder says how much changed in it", () => {
  const change = (path: string, added: number, removed: number) => ({ path, added, removed }) as Change;
  const all = amounts([change("src/a.ts", 2, 1), change("src/in/b.ts", 3, 0)]);
  expect(all.get("src")).toEqual({ added: 5, removed: 1 });
  expect(all.get("src/in")).toEqual({ added: 3, removed: 0 });
  expect(all.get("src/a.ts")).toEqual({ added: 2, removed: 1 });
});
