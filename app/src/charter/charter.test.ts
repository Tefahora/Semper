import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import * as icons from "../icons";
import source from "../style.css?raw";
import * as rules from "./rules";

const css = source.replace(/\/\*[^]*?\*\//g, "");
/** Every part of the interface but the colours themselves. */
const parts = import.meta.glob<string>(["../*.tsx", "../*.ts", "!../*.test.ts", "!../palettes.ts", "!../theme.ts", "!../paper.ts", "!../written.ts"], {
  eager: true,
  import: "default",
  query: "?raw",
});

test("every step of a scale has a meaning, and the other way round", () => {
  for (const [scale, said] of [["text", rules.TEXTS], ["round", rules.ROUNDS], ["lift", rules.LIFTS]] as const) {
    // One may be said again, for a text that has its own size.
    const steps = new Set([...css.matchAll(new RegExp(`--(${scale}-\\d):`, "g"))].map((found) => found[1]));
    expect([...steps]).toEqual(Object.keys(said));
  }
});

test("a drawing has one meaning", () => {
  const said = new Map<string, string>();
  const all = [
    ...Object.entries(rules.ICONS).map(([name, sense]) => [icons[name as keyof typeof rules.ICONS], sense] as const),
    ...Object.entries(rules.PANEL_ICONS).map(([name, sense]) => [icons.panelIcon[name as keyof typeof rules.PANEL_ICONS], sense] as const),
    ...Object.entries(rules.PAGE_ICONS).map(([name, sense]) => [icons.pageIcon[name as keyof typeof rules.PAGE_ICONS], sense] as const),
    ...Object.entries(rules.NOTE_ICONS).map(([name, sense]) => [icons.noteIcon[name as keyof typeof rules.NOTE_ICONS], sense] as const),
    ...Object.entries(rules.KIND_ICONS).map(([name, sense]) => [icons.kindIcon[name as keyof typeof rules.KIND_ICONS], sense] as const),
  ];
  for (const [Icon, sense] of all) {
    const drawing = renderToStaticMarkup(createElement(Icon)).replace(/ class="[^"]*"/, "");
    expect(said.get(drawing) ?? sense, "the same drawing").toBe(sense);
    said.set(drawing, sense);
  }
  expect(said.size).toBeGreaterThan(50);
});

test("violet is only where it means something", () => {
  for (const [colour, where] of Object.entries(rules.ONLY)) {
    const users = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((rule) => rule[2]!.includes(`var(--${colour})`))
      .map((rule) => rule[1]!.trim());
    expect(users.length, colour).toBeGreaterThan(0);
    expect(users.filter((user) => !where.test(user)), colour).toEqual([]);
  }
});

test("a colour comes from the theme, a shadow from the scale", () => {
  const raw = /#[\da-f]{3,8}\b|\b(?:rgb|hsl|oklch)a?\((?!from)/i;
  // A web page that sets no colour is black on white, whatever the theme.
  const styles = css.replace(/\.artifact iframe \{[^}]+\}/, "").replace(/--lift-\d:[^;]+;/g, "").replace(/::backdrop \{[^}]+\}/g, "");
  expect(styles.split("\n").filter((line) => raw.test(line))).toEqual([]);
  const written = Object.entries(parts).flatMap(([name, text]) =>
    text.split("\n").filter((line) => /["'`:]\s*(?:#[\da-f]{6}\b|(?:rgb|hsl|oklch)a?\()/i.test(line)).map((line) => `${name}: ${line.trim()}`),
  );
  expect(written).toEqual([]);
  expect([...css.matchAll(/box-shadow:\s*([^;]+);/g)].map((found) => found[1]!).filter((one) => !/^(var\(--lift-\d\)|inset .*)$/.test(one))).toEqual([]);
});
