import { expect, test, vi } from "vitest";

vi.mock("./api", () => ({ api: {} }));
vi.mock("./Diff", () => ({ Diff: () => null }));

test("a settings file that an agent could not read is not saved", async () => {
  const { jsonProblem } = await import("./OwnFile");
  const good = ['{"a": 1}', "", '// why\n{ "u": "https://a.b/*c*/", /* x */ "l": [1, 2,], }', '{"a": ",}"}'];
  for (const text of good) expect(jsonProblem(text), text).toBeNull();
  for (const text of ['{"a": 1', "{a: 1}", '{"a": 1 "b": 2}']) expect(jsonProblem(text), text).not.toBeNull();
});
