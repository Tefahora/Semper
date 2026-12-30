import { expect, it } from "vitest";
import { commandOf, laidOut, nameOf, outputOf, rawOutput } from "./deed";
import type { Tool } from "./api";

const tool = (more: Partial<Tool>): Tool => ({ title: "", status: "completed", diffs: [], output: "", ...more });

it("names an action with what the agent tells", () => {
  const run = tool({ kind: "execute", title: "ls -l", about: "List the files" });
  expect([nameOf(run), commandOf(run)]).toEqual(["List the files", "ls -l"]);
  const bare = tool({ kind: "execute", title: "bash", command: "ls\npwd" });
  expect([nameOf(bare), commandOf(bare)]).toEqual(["bash", "ls\npwd"]);
  expect(nameOf(tool({ command: "ls\npwd" }))).toBe("ls");
  expect(nameOf(tool({ kind: "search", title: "grep", about: "late" }))).toBe("grep late");
  expect(nameOf(tool({ kind: "search", title: "Find `*.py`", about: "*.py" }))).toBe("Find `*.py`");
  expect(commandOf(tool({ kind: "execute", title: "bash" }))).toBeUndefined();
});

it("puts the commands of a line one under the other", () => {
  expect(laidOut("cd a && ls | wc; echo 'b; c' \"d && e\"; pwd")).toBe("cd a &&\nls | wc;\necho 'b; c' \"d && e\";\npwd");
  expect(laidOut("find . -exec ls {} \\; -print")).toBe("find . -exec ls {} \\; -print");
  expect(laidOut("a; b\nc")).toBe("a; b\nc");
});

it("shows what a program gave back as it is", () => {
  expect(outputOf(tool({ about: "Why", output: "Why\n" }))).toBe("");
  expect(rawOutput(tool({ output: "```console\na\n  b\n```" }))).toBe("a\n  b");
  expect(rawOutput(tool({ kind: "search", output: "a.py\nb.py" }))).toBe("a.py\nb.py");
  expect(rawOutput(tool({ kind: "fetch", output: "# Title" }))).toBeNull();
  expect(rawOutput(tool({ output: "```js\n1\n```\nthen\n```js\n2\n```" }))).toBeNull();
});
