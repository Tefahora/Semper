import { expect, test } from "vitest";
import { isLong, pack, unpack } from "./pasted";

test("a message comes back as it was written, with its long texts apart", () => {
  const long = ["a\n\nb\n", "with ``` inside", "last"];
  expect(unpack(pack("see this", long))).toEqual({ text: "see this", pasted: long });
  expect(unpack(pack("", long))).toEqual({ text: "", pasted: long });
  expect(unpack(pack("plain\n\n```js\nx\n```", []))).toEqual({ text: "plain\n\n```js\nx\n```", pasted: [] });
});

test("only a long text is put apart", () => {
  expect(isLong("one line")).toBe(false);
  expect(isLong("x\n".repeat(26))).toBe(true);
  expect(isLong("x".repeat(2001))).toBe(true);
});
