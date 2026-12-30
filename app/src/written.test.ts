import { expect, test } from "vitest";
import { shares } from "./written";

test("the languages that are too small are told together", () => {
  expect(shares([])).toEqual([]);
  expect(shares([["Rust", 0]])).toEqual([]);
  expect(shares([["Rust", 3], ["CSS", 1]])).toEqual([{ name: "Rust", share: 75 }, { name: "CSS", share: 25 }]);
  const many = shares([["Rust", 990], ["CSS", 5], ["SQL", 5]]);
  expect(many.map(({ name, share }) => [name, Math.round(share)])).toEqual([["Rust", 99], ["", 1]]);
  // One that is alone keeps its name.
  expect(shares([["Rust", 995], ["CSS", 5]]).map(({ name }) => name)).toEqual(["Rust", "CSS"]);
});
