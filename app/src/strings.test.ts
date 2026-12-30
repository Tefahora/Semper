import { afterEach, expect, test } from "vitest";
import { en } from "./languages/en";
import { fr } from "./languages/fr";
import { type Language, NAMES, speak, t, type Texts } from "./strings";

afterEach(() => void speak([]));

const all = (Object.keys(NAMES) as Language[]).map((name): [Language, Texts] => {
  speak([name]);
  return [name, t];
});
const others = all.filter(([name]) => name !== "fr" && name !== "en");

/** Each text by its place. The source of a function holds its texts. */
const read = (value: unknown, place = ""): [string, string][] =>
  typeof value === "object" && value !== null
    ? Object.entries(value).flatMap(([key, one]) => read(one, `${place}.${key}`))
    : [[place, String(value)]];

test("the first known language is spoken, and English otherwise", () => {
  expect(speak(["sv-SE", "fr-CA", "en-US"])).toBe("fr");
  expect(t.settings).toBe(fr.settings);
  expect(speak(["pt-BR"])).toBe("pt");
  expect(speak(["sv"])).toBe("en");
  expect(speak(["constructor"])).toBe("en");
  expect(t.settings).toBe(en.settings);
});

/** The compiler does not see what is missing in a `Record<string, string>`. */
test.each(all)("%s has every text, and none is empty", (_, texts) => {
  // The editor speaks English by itself.
  const places = (of: Texts) => read(of).map(([place]) => place).filter((place) => texts !== en || !place.startsWith(".editorPhrases")).sort();
  expect(places(texts)).toEqual(places(fr));
  expect(read(texts).filter(([place, text]) => !text.trim() && !read(fr).some(([same, own]) => same === place && !own.trim()))).toEqual([]);
});

test("no text was left in French", () => {
  const french = /[éèêàçùôîÉÀ«»]|\b(le|la|les|une|des|est|dans|pour)\b/i;
  expect(read(en).filter(([, text]) => french.test(text))).toEqual([]);
});

/** The sentences written in the code, without the names and the words that all languages share. */
const sentences = (texts: Texts) =>
  read(texts).flatMap(([place, text]) =>
    (typeof text === "string" && /=>|function/.test(text) ? [...text.replace(/(?:===|case|includes\()\s*"[^"]*"/g, "").matchAll(/"([^"\n]+)"|`([^`]+)`/g)].map((found) => found[1] ?? found[2]!) : [text])
      .filter((one) => one.replace(/\$\{[^}]*\}/g, "").split(/\s+/).filter((word) => /^[a-zà-ÿ’']{2,}[.,:]?$/i.test(word)).length >= 3)
      .map((one) => `${place}: ${one}`),
  );
test.each(others)("%s left no sentence in another language", (_, texts) => {
  const known = new Set([...sentences(en), ...sentences(fr)]);
  expect(sentences(texts).filter((one) => known.has(one))).toEqual([]);
});

/** What is compared and what is inserted is the same in every language. */
test.each(others)("%s inserts and compares the same things", (_, texts) => {
  const asked = (value: unknown) =>
    Object.fromEntries(
      read(value)
        .filter(([, text]) => text.includes("=>"))
        .map(([place, text]) => [place, [...new Set([...text.matchAll(/(?:===|case) ("[a-z_]+")|(\/[^/\n]+\/i?)\.test/g)].map((found) => found[1] ?? found[2]))].sort()]),
    );
  expect(asked(texts)).toEqual(asked(en));
});

test("the times of the list are short", () => {
  const minute = 60_000;
  expect([0, 59 * minute, 60 * minute, 47 * 60 * minute].map(fr.short)).toEqual(["maint.", "59 min", "1 h", "1 j"]);
});
