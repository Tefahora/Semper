import { expect, test } from "vitest";
import { colouring, learn } from "./code";
import { between, colour, count, hunks } from "./Diff";

test("each line knows its number in the file it is in", () => {
  const old = "a\nb\nc\nd\ne\nf\ng\nh\ni\nj\n";
  const diff = { path: "x", old, new: old.replace("b\n", "B\nB2\n").replace("j\n", "") };
  const lines = hunks(diff).flatMap((hunk) => hunk.lines);
  const numberOf = (text: string) => lines.find((line) => line.text === text)?.number;
  expect([numberOf(" a"), numberOf("-b"), numberOf("+B"), numberOf("+B2")]).toEqual([1, 2, 2, 3]);
  // After one more line, the rest moved down. What is gone keeps its place.
  expect([numberOf(" c"), numberOf(" i"), numberOf("-j")]).toEqual([4, 10, 10]);
  expect(count([diff])).toEqual({ added: 2, removed: 2 });
});

test("a line that only ends another way is the same one", () => {
  const diff = { path: "x", old: "a\r\nb\r\nc\r\n", new: "a\nB\nc\n" };
  expect(hunks(diff)[0]!.lines.map(({ text }) => text)).toEqual([" a", "-b", "+B", " c"]);
  expect(hunks({ ...diff, new: "a\nb\nc\n" })).toEqual([]);
});

test("a file of Windows has its colours too", async () => {
  await learn("a.py");
  const diff = { path: "a.py", old: "x = 1\r\nreturn x\r\n", new: "x = 2\r\nreturn x\r\n" };
  const { lines } = hunks(diff)[0]!;
  colour(lines, diff, colouring("a.py"));
  expect(lines.length).toBe(3);
  expect(lines.every(({ code }) => code !== undefined)).toBe(true);
});

test("each piece knows its place before and after, and which words changed", () => {
  const lines = Array.from({ length: 20 }, (_, at) => `line ${at + 1}`);
  const after = lines.with(1, "line two").toSpliced(17, 0, "new");
  const [first, second] = hunks({ path: "x", old: `${lines.join("\n")}\n`, new: `${after.join("\n")}\n` });
  expect(first!.range).toEqual({ old_start: 1, old_count: 5, new_start: 1, new_count: 5 });
  expect(second!.range).toEqual({ old_start: 15, old_count: 6, new_start: 15, new_count: 7 });
  expect(first!.lines.find(({ text }) => text === "+line two")?.words).toEqual([
    { text: "line ", changed: false },
    { text: "two", changed: true },
  ]);
  // Another line is not the same one changed.
  const other = hunks({ path: "x", old: "const a = 1;\n", new: "return list;\n" });
  expect(other[0]!.lines.every(({ words }) => words === undefined)).toBe(true);
});

test("with what is around them, the pieces make the whole file again", () => {
  const lines = Array.from({ length: 40 }, (_, at) => `line ${at + 1}`);
  const made = (old: string[], after: string[], end = "\n") => {
    const diff = { path: "x", old: old.join("\r\n") + end, new: after.join("\n") + end };
    const parts = hunks(diff);
    const gaps = between(diff, parts);
    const all = parts.flatMap((part, at) => [...gaps[at]!, ...part.lines]).concat(gaps.at(-1)!);
    const now = all.filter(({ text }) => text[0] !== "-");
    expect(now.map(({ number }) => number)).toEqual(after.map((_, at) => at + 1));
    expect(now.map(({ text }) => text.slice(1))).toEqual(after);
    return gaps.map(({ length }) => length);
  };
  expect(made(lines, lines.with(9, "ten").toSpliced(29, 1))).toEqual([6, 13, 7]);
  expect(made(lines, ["new", ...lines], "")).toEqual([0, 37]);
  expect(made(lines, lines.slice(0, -1), "")).toEqual([35, 0]);
  expect(made([], lines)).toEqual([0, 0]);
});
