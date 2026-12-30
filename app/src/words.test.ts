import { expect, test } from "vitest";
import { places } from "./words";

test("words are found whatever the case, the accents and the spaces, at their place", () => {
  expect(places("Été, ÉTÉ et été", "ete")).toEqual([0, 5, 12]);
  expect(places("l’agent\u00a0attend 🎉 L'Agent attend", "l'agent attend")).toEqual([0, 18]);
  expect(places("aaaa", "aa")).toEqual([0, 2]);
  expect([places("rien", "tout"), places("rien", "  ")]).toEqual([[], []]);
});
