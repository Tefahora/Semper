import { Terminal } from "@xterm/xterm";
import { expect, test } from "vitest";
import { fileFinder, named } from "./links";
import { filesAt, matches, whatRuns } from "./printed";

const find = fileFinder(["app/src/a.ts", "app/src/b.ts", "lib/b.ts", "my notes/c.py"], "C:\\p");
const names = (text: string) => named(text, find).map(({ from, to, link }) => [text.slice(from, to), link.path, link.line]);

test("the files that tools name, with their line", () => {
  expect(names("src/a.ts:12:5 - error TS1")).toEqual([["src/a.ts:12:5", "app/src/a.ts", 12]]);
  expect(names("app\\src\\a.ts(3,1): error")).toEqual([["app\\src\\a.ts(3,1)", "app/src/a.ts", 3]]);
  expect(names('  File "C:\\p\\my notes\\c.py", line 7, in x')).toEqual([['C:\\p\\my notes\\c.py", line 7', "my notes/c.py", 7]]);
  expect(names("    at run (C:\\p\\lib\\b.ts:4:2)")).toEqual([["C:\\p\\lib\\b.ts:4:2", "lib/b.ts", 4]]);
  expect(names("modified:   lib/b.ts.")).toEqual([["lib/b.ts", "lib/b.ts", undefined]]);
  // Two of them end so, and one is of no project.
  expect(names("b.ts src/zz.ts https://a.b/a.ts npm test")).toEqual([]);
});

test("words are found over the end of a row, and after wide letters", async () => {
  const term = new Terminal({ cols: 10, rows: 4, allowProposedApi: true });
  await new Promise<void>((done) => term.write("one\r\n\u65e5\u672c src/a.ts:12 one", done));
  expect(matches(term, "ONE")).toEqual([
    { col: 0, row: 0, length: 3 },
    { col: 7, row: 2, length: 3 + 0 },
  ]);
  const [file] = filesAt(term, 2, find);
  expect(file!.link).toEqual({ path: "app/src/a.ts", line: 12 });
  expect(file!.range).toEqual({ start: { x: 6, y: 2 }, end: { x: 6, y: 3 } });
  expect(matches(term, "a.ts")).toEqual([{ col: 9, row: 1, length: 4 }]);
});

test("the title of a terminal tells what runs, or nothing", () => {
  expect(whatRuns("npm run dev")).toBe("npm run dev");
  expect(whatRuns("C:\\Windows\\System32\\cmd.exe - npm run dev")).toBe("npm run dev");
  for (const title of ["C:\\Windows\\System32\\cmd.exe", "Windows PowerShell", "PowerShell 7 (x64)", "MINGW64:/d/p", "me@pc: ~/p", "~/p", ""])
    expect(whatRuns(title)).toBeNull();
});
