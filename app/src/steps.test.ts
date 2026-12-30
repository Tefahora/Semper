import { expect, test } from "vitest";
import type { Field } from "./api";
import { steps } from "./steps";

const field = (id: string, kind: Field["kind"]): Field => ({ id, kind, label: null, description: null, required: false, options: [] });
const ids = (fields: Field[]) => steps(fields).map((step) => step.map(({ id }) => id).join("+"));

test("each choice is a step, with the free text that goes with it", () => {
  expect(ids([field("a", "one"), field("a2", "text"), field("b", "many"), field("b2", "text")])).toEqual(["a+a2", "b+b2"]);
  expect(ids([field("name", "text"), field("a", "one"), field("b", "one")])).toEqual(["name+a", "b"]);
});

test("one choice, or only fields to fill in, is one form", () => {
  expect(ids([field("a", "one"), field("a2", "text")])).toEqual(["a+a2"]);
  expect(ids([field("name", "text"), field("size", "number")])).toEqual(["name+size"]);
  expect(ids([])).toEqual([""]);
});
