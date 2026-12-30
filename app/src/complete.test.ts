import { expect, test } from "vitest";
import { complete, insert, mention, mentioned, search, trigger } from "./complete";

test("a command only starts a message, a file can come anywhere", () => {
  expect(trigger("/rev", 4)).toMatchObject({ kind: "command", query: "rev" });
  expect(trigger("see /rev", 8)).toBeNull();
  expect(trigger("see @src/a", 10)).toMatchObject({ kind: "file", query: "src/a", start: 4 });
  expect(trigger("me@host", 7)).toBeNull();
});

test("completing keeps the rest of the message", () => {
  const at = trigger("fix @ma please", 7)!;
  expect(complete("fix @ma please", 7, at, "src/main.rs")).toEqual({
    text: "fix @src/main.rs please",
    caret: 17,
  });
});

test("names that start with the query come first", () => {
  const files = ["domain/x.ts", "remain.ts", "src/main.ts"];
  const name = (path: string) => path.split("/").at(-1)!;
  expect(search(files, "main", name)).toEqual(["src/main.ts", "remain.ts", "domain/x.ts"]);
});

test("only real files are sent as mentions", () => {
  const files = ["a.ts", "my file.txt"];
  expect(mentioned('look at @a.ts, @"my file.txt" and @nobody', files)).toEqual(files);
});

test("a dropped file goes where the caret is", () => {
  expect(insert("look please", 4, mention("a.ts"))).toEqual({ text: "look @a.ts please", caret: 11 });
  expect(insert("", 0, mention("C:/my file.txt"))).toEqual({ text: '@"C:/my file.txt" ', caret: 18 });
});
