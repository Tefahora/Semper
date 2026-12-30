import { expect, test } from "vitest";
import type { Diagram } from "./api";
import { LINE, place } from "./exchange";

const lanes = ["Toi", "SEMPER", "Fichiers"].map((name) => ({ name, kind: "code" as const }));
type Told = [from: number, to: number, title: string, kind?: "main" | "wait", when?: string];
const placed = (...told: Told[]) =>
  place({
    lanes,
    blocks: told.map(([lane, , title], id) => ({ id: `${id}`, lane, title, detail: "", text: "", icon: "", sources: [] })),
    exchanges: told.map(([, to, , kind = "main", when = ""]) => ({ to, kind, case: when })),
  } satisfies Pick<Diagram, "lanes" | "blocks" | "exchanges">);

test("each step has its row, and the words their room", () => {
  const long = "Un message vraiment très long";
  const { actors, steps, width, height } = placed([0, 1, "Court"], [2, 0, long], [2, 2, long]);
  expect(steps.map(({ y }) => y)).toEqual([...steps.map(({ y }) => y)].sort((a, b) => a - b));
  // Beside who says it, not over the others.
  expect(actors[2]!.x - actors[1]!.x).toBeGreaterThan(actors[1]!.x - actors[0]!.x);
  expect(steps[1]!.label).toBe((actors[1]!.x + actors[2]!.x) / 2);
  expect(width - steps[2]!.label).toBeGreaterThan(200);
  expect(height).toBeGreaterThan(steps[2]!.y + 48);
});

test("a case holds its steps, and one waits until the answer", () => {
  const { cases, steps, waits } = placed(
    [1, 0, "Autoriser ?", "wait"],
    [0, 1, "Oui", "main", "Si oui"],
    [1, 2, "Écrit", "main", "Si oui"],
    [0, 1, "Non", "main", "Si non"],
    [1, 0, "Fin"],
  );
  expect(cases.map(({ name }) => name)).toEqual(["Si oui", "Si non"]);
  const [yes, no] = cases;
  expect(yes!.y + yes!.height).toBeLessThan(no!.y);
  expect(steps[2]!.y + 48).toBeLessThan(yes!.y + yes!.height);
  expect(steps[4]!.y).toBeGreaterThan(no!.y + no!.height);
  expect(waits).toEqual([{ x: expect.any(Number), y: steps[0]!.y + LINE, height: steps[1]!.y - steps[0]!.y }]);
});
