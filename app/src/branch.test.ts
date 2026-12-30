import { expect, test } from "vitest";
import { branchName, sought } from "./Branch";

const branch = (name: string, more = {}) => ({ name, elsewhere: false, online: false, ...more });
const all = [
  branch("bugfix"),
  branch("main"),
  branch("fix"),
  branch("semper/5", { elsewhere: true }),
  branch("origin/old", { online: true }),
];
const names = (words: string) => sought(all, words).found.map(({ name }) => name);

test("the branch with this very name comes first, and one open elsewhere not at all", () => {
  expect(names("")).toEqual(["bugfix", "main", "fix", "origin/old"]);
  expect(names("Fix")).toEqual(["fix", "bugfix"]);
  expect(names("semper")).toEqual([]);
});

test("a new branch never has a name that is taken, even online or in a copy", () => {
  expect(sought(all, "semper/5").elsewhere).toBe(true);
  expect(sought(all, "main").elsewhere).toBe(false);
  expect(branchName("  mon  essai ")).toBe("mon-essai");
  expect(sought(all, "mon essai").free).toBe(true);
  for (const words of ["", "  ", "MAIN", "semper/5", "old"]) expect(sought(all, words).free).toBe(false);
});
