import { expect, test } from "vitest";
import { PALETTES } from "./palettes";
import { colours, contrast, palette } from "./theme";

test("every palette can be read", () => {
  for (const item of PALETTES) {
    const c: Record<string, string> = colours(item);
    const least = (text: string, on: string[], value: number) => {
      for (const under of on)
        expect(contrast(c[text]!, c[under]!), `${item.name}: ${text} on ${under}`).toBeGreaterThanOrEqual(value);
    };
    least("ink", ["main", "side", "ground", "raised", "code", "bubble"], 7);
    least("muted", ["main", "side", "ground", "raised", "frame", "fill"], 4.5);
    for (const text of ["muted-selected", "accent-selected", "asks-selected"]) least(text, ["selected"], 4.5);
    least("ground", ["side"], 1.07);
    least("on-primary", ["primary"], 4.5);
    least("primary", ["main", "side"], 3);
    least("on-asks", ["asks"], 4.5);
    least("asks", ["main", "side", "ground", "raised", "fill"], 4.5);
    least("accent", ["main", "side", "ground", "raised", "fill"], 4.5);
    least("added-ink", ["main", "side", "raised", "fill", "added"], 4.5);
    least("removed-ink", ["main", "side", "raised", "fill", "removed"], 4.5);
    for (const text of ["keyword", "string", "number", "name", "type", "property", "operator", "comment", "word", "constant", "parameter", "punctuation", "attribute", "tag", "regex", "escape", "doc"]) least(text, ["main", "code", "added", "removed"], 4.5);
  }
});

test("an unknown palette gives one of the same mode", () => {
  expect(palette("Ayu Mirage", "dark").name).toBe("Ayu Mirage");
  expect(palette("Ayu Mirage", "light").mode).toBe("light");
  expect(palette("", "dark").mode).toBe("dark");
});
