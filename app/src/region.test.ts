import { expect, test } from "vitest";
import { ago } from "./languages/region";

test("a moment is said as people say it", () => {
  const now = new Date(2026, 11, 23, 9, 0).getTime();
  const at = (...when: [number, number, number, number]) => ago("fr", new Date(when[0], when[1], when[2], when[3]).getTime(), now);
  expect(at(2026, 11, 23, 7)).toBe("il y a 2 heures");
  // Ten hours ago, and still yesterday.
  expect(at(2026, 11, 22, 23)).toBe("hier");
  expect(at(2026, 11, 20, 12)).toBe("il y a 3 jours");
  expect(at(2026, 10, 2, 12)).toBe("2 novembre");
  expect(at(2025, 10, 2, 12)).toBe("2 novembre 2025");
});
