import { expect, test } from "vitest";
import type { Permission } from "./api";
import { asked, toolOf } from "./asking";

const request = (part: Partial<Permission>): Permission => ({
  id: 1, title: "", input: null, diffs: [], plan: null, site: null, note: null, child: null, letter: null, agent: null, choices: [], ...part,
});
const diff = (path: string, old: string | null = "a") => ({ path, old, new: "b" });

test("a request is said in one sentence", () => {
  expect(asked(request({ kind: "execute", title: "npm test" }))).toBe("Run this command?");
  // One word is still a command.
  expect(asked(request({ kind: "execute", title: "ls" }))).toBe("Run this command?");
  expect(asked(request({ kind: "edit", diffs: [diff("C:\\a\\b.js"), diff("C:\\a\\b.js")] }))).toBe("Change b.js?");
  expect(asked(request({ kind: "edit", diffs: [diff("a.js", null)] }))).toBe("Create a.js?");
  expect(asked(request({ kind: "edit", diffs: [diff("a.js"), diff("b.js")] }))).toBe("Change 2 files?");
  expect(asked(request({ kind: "fetch", title: "Fetch https://a.b" }))).toBe("Look on the web?");
  expect(asked(request({ title: "mcp__tracker__create_issue" }))).toBe("Use create_issue?");
  expect(asked(request({ title: "Something of its own" }))).toBe("Allow this action?");
});

test("the server of a tool is known", () => {
  expect(toolOf({ title: "mcp__my_server__do_it" })).toEqual({ name: "do_it", server: "my_server" });
  expect(toolOf({ title: "two words" })).toBeNull();
});
