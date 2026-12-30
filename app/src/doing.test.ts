import { expect, test } from "vitest";
import type { Entry, Tool } from "./api";
import { after, say, THINKS } from "./doing";

const tool = (more: Partial<Tool>): Tool => ({ title: "", status: "in_progress", diffs: [], output: "", ...more });
const entry = (seq: number, more: Partial<Tool>): Entry => ({ seq, kind: "tool", text: "", tool: tool(more) });

test("what the agent does is said, with its own words first", () => {
  const said = (more: Partial<Tool>) => say(after(THINKS, entry(1, more)));
  expect(said({ kind: "read", title: "Read src/a.ts", file: "a.ts" })).toBe("I’m reading a.ts");
  expect(said({ kind: "execute", title: "npm test -- --run", about: "Checks the totals" })).toBe("Checks the totals");
  expect(said({ kind: "execute", title: "npm test" })).toBe("I’m running a command");
  expect(said({ kind: "search", title: "grep x", about: "x" })).toBe("I’m looking for “x”");
  expect(said({ title: "ToolSearch" })).toBe("I’m using ToolSearch");
});

test("an action that ends leaves its place, unless another one goes on", () => {
  const reads = after(THINKS, entry(1, { kind: "read" }));
  const runs = after(reads, entry(2, { kind: "execute" }));
  expect(after(runs, entry(1, { kind: "read", status: "completed" }))).toBe(runs);
  expect(after(runs, entry(2, { kind: "execute", status: "completed" }))).toMatchObject({ move: "think", was: { seq: 2 } });
  expect(say(after(THINKS, { seq: 3, kind: "assistant", text: "" }))).toBe("I’m writing my answer");
});
