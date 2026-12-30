import { expect, test } from "vitest";
import { find, type Group, prepare } from "./find";

const item = (group: Group, label: string, hint?: string) => ({ id: label, group, label, hint, run: () => {} });
const items = prepare([
  item("conversations", "Réparer le modèle"),
  item("files", "model.ts", "src/model.ts"),
  item("files", "data-model.ts", "src/data-model.ts"),
  item("files", "index.ts", "models/index.ts"),
  item("commands", "Choisir le modèle"),
]);
const found = (text: string, limit?: number) =>
  find(items, text, limit).map(({ group, items }) => [group, ...items.map(({ label }) => label)]);

test("the best match comes first, whatever the case and the accents", () => {
  expect(found("MODEL")).toEqual([
    ["files", "model.ts", "data-model.ts", "index.ts"],
    ["conversations", "Réparer le modèle"],
    ["commands", "Choisir le modèle"],
  ]);
  expect(found("model", 1)[0]).toEqual(["files", "model.ts"]);
});

test("words match in any order, and all of them", () => {
  expect(found("mod choi")).toEqual([["commands", "Choisir le modèle"]]);
  expect(found("models index")).toEqual([["files", "index.ts"]]);
  expect(found("modèle bleu")).toEqual([]);
});
