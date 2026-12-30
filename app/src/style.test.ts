import { expect, test } from "vitest";
import source from "./style.css?raw";

const css = source.replace(/\/\*[^]*?\*\//g, "");
const values = (property: string) =>
  [...css.matchAll(new RegExp(`[\\n;{]\\s*(?:${property}):\\s*([^;]+);`, "g"))].map((found) => found[1]!);

/** A value off the scale is how two things that should look the same start to differ. */
const strangers = (property: string, allowed: RegExp) =>
  values(property).flatMap((value) => value.split(/\s+/).filter((part) => /\d/.test(part) && !allowed.test(part)));

test("the styles are read", () => expect(values("font-size").length).toBeGreaterThan(20));

test("sizes of text, corners, weights and spaces come from the scales", () => {
  // The text of a diagram is in the pixels of the drawing: `flow.ts` measures it.
  expect(strangers("font-size", /^(var\(--(text-\d|code-size).*|13px|15px)$/)).toEqual([]);
  // Drawings aside, whose words are measured. In a sentence, the code has the size of a block of code beside a text of 15 px.
  const short = values("font").filter((value) => /\d/.test(value) && !/var\(--(text-\d|code-size|interface-size|drawn)|^0\.86667em /.test(value));
  expect(short).toEqual([]);
  expect(strangers("font-weight", /^[456]00$/)).toEqual([]);
  expect(strangers("border-radius", /^(0|1px|2px|50%|99px|var\(--round-\d\))$/)).toEqual([]);
  // Beyond 24 px a space is made for one place.
  const spaces = "(?:padding|margin|gap)(?:-[a-z]+)?";
  expect(strangers(spaces, /^-?(0|1px|2px|4px|6px|8px|12px|16px|20px|24px|(2[5-9]|[3-9]\d|\d{3})px\)?|[\d.]+(em|vh|vw)[,)]?|clamp\(.*)$/)).toEqual([]);
});

test("a card has a line around it, not the ground of a button", () => {
  const cards = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, , body]) => /background: var\(--fill\)/.test(body!) && /round-[45]/.test(body!));
  expect(cards.map(([, selector]) => selector!.trim())).toEqual([]);
});

test("what moves without end moves by steps", () => {
  const endless = values("animation").filter((value) => value.includes("infinite"));
  expect(endless.length).toBeGreaterThan(0);
  expect(endless.filter((value) => !value.includes("steps("))).toEqual([]);
});
