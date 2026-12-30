import { de } from "./languages/de";
import { en } from "./languages/en";
import { es } from "./languages/es";
import { fr } from "./languages/fr";
import { it } from "./languages/it";
import { ja } from "./languages/ja";
import { ko } from "./languages/ko";
import { nl } from "./languages/nl";
import { pl } from "./languages/pl";
import { pt } from "./languages/pt";
import { zh } from "./languages/zh";

/** What a language must say. The compiler finds what is missing. */
export type Texts = typeof fr;
/** A new language: one file in `languages`, and one line here and in `NAMES`. */
const LANGUAGES = { de, en, es, fr, it, ja, ko, nl, pl, pt, zh };
export type Language = keyof typeof LANGUAGES;
/** As their speakers write them, and in the order of the settings. */
export const NAMES: Record<Language, string> = {
  de: "Deutsch",
  en: "English",
  es: "Español",
  fr: "Français",
  it: "Italiano",
  nl: "Nederlands",
  pl: "Polski",
  pt: "Português (Brasil)",
  ja: "日本語",
  ko: "한국어",
  zh: "简体中文",
};

/** Every text of the interface. Read when shown, never kept: the language can change. */
export let t: Texts = en;

/** Speaks the first of these languages that exists, or English. Returns it. */
export function speak(wanted: readonly string[]): Language {
  const known = wanted
    .map((name) => name.split("-")[0]!.toLowerCase())
    .find((name): name is Language => Object.hasOwn(LANGUAGES, name));
  t = LANGUAGES[known ?? "en"];
  return known ?? "en";
}
