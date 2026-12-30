import { type Palette, PALETTES } from "./palettes";

type Rgb = [number, number, number];
const rgb = (hex: string) =>
  [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as Rgb;
const hex = (colour: Rgb) =>
  `#${colour.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
/** `share` of the first colour in the second one. */
const mix = (a: string, b: string, share: number) => {
  const under = rgb(b);
  return hex(rgb(a).map((value, at) => value * share + under[at]! * (1 - share)) as Rgb);
};

const light = (colour: string) => {
  const [r, g, b] = rgb(colour)
    .map((value) => value / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** How well one is read on the other, from 1 to 21, as WCAG counts it. */
export function contrast(a: string, b: string): number {
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

/** Some palettes have texts that are hard to read: moves one toward black or white until it is not. */
function readable(colour: string, on: string[], dark: boolean, least: number): string {
  let shown = colour;
  for (let step = 0; step < 40 && on.some((under) => contrast(shown, under) < least); step++)
    shown = mix(dark ? "#ffffff" : "#000000", shown, 0.06);
  return shown;
}

/** How far a colour is from another: from 0 to 441. */
export const apart = (a: string, b: string) => {
  const other = rgb(b);
  return Math.hypot(...rgb(a).map((value, at) => value - other[at]!));
};

/** Six colours that cannot be taken for each other: those of the terminal, or usual ones when two are alike. */
function huesOf({ ansi, mode }: Palette, shown: (colour: string) => string): string[] {
  const [red, green, yellow, blue, magenta, cyan] = ansi.slice(1, 7) as [string, string, string, string, string, string];
  const own = [blue, green, magenta, yellow, cyan, red];
  const usual = USUAL[mode];
  const taken: string[] = [];
  for (const [at, colour] of own.entries()) {
    const choices = [colour, usual[at]!, ...usual].map(shown);
    taken.push(choices.find((choice) => taken.every((other) => apart(choice, other) > ALIKE)) ?? choices[0]!);
  }
  return taken;
}
const ALIKE = 60;
/** Blue, green, violet, yellow, cyan, red. */
const USUAL = {
  dark: ["#61afef", "#8fd07a", "#c39bff", "#ecc06a", "#3fd6c0", "#f2858d"],
  light: ["#2f6fe0", "#3c8a3c", "#8a45d1", "#a06a00", "#0a8594", "#cc3a44"],
};

/** The ground under what belongs together in the list: from the panel toward the page, and always enough to be seen. */
function groundOf({ colours: { main, side }, mode }: Palette): string {
  const lighter = light(main) === light(side) ? mode === "light" : light(main) > light(side);
  const toward = lighter && contrast("#ffffff", side) > SEEN ? "#ffffff" : "#000000";
  let ground = lighter === (toward === "#ffffff") ? mix(main, side, mode === "dark" ? 0.4 : 0.55) : side;
  for (let step = 0; step < 40 && contrast(ground, side) < SEEN; step++) ground = mix(toward, ground, 0.02);
  return ground;
}
const SEEN = 1.07;

/** What `style.css` uses. */
export function colours(palette: Palette) {
  const { colours: own, mode } = palette;
  const ground = groundOf(palette);
  const dark = mode === "dark";
  const under = [own.main, own.side, own.raised, own.frame, ground];
  const text = (colour: string, least: number, on = under) => readable(colour, on, dark, least);
  const onto = (colour: string) =>
    contrast("#ffffff", colour) >= 3.6 ? "#ffffff" : mix(colour, "#000000", 0.12);
  /** The ground of a button: what is written on it is read as well as any text. */
  const solid = (colour: string) => {
    let shown = colour;
    while (contrast(onto(shown), shown) < 4.5) shown = mix(onto(shown) === "#ffffff" ? "#000000" : "#ffffff", shown, 0.04);
    return shown;
  };
  // Has one meaning only, the same in every palette: the agent waits for the user.
  const asks = solid(text(dark ? "#c792f5" : "#8a45d1", 4.5, [...under, own.fill]));
  const primary = solid(text(own.accent, 3, [own.main, own.side]));
  const added = mix(own.added, own.main, 0.18);
  const removed = mix(own.removed, own.main, 0.18);
  const bubble = mix(own.accent, own.main, 0.18);
  const code = mix(own.side, own.main, 0.6);
  const written = [code, own.main, added, removed];
  const hue = huesOf(palette, (colour) => text(colour, 4.5, [own.main, own.side]));
  return {
    frame: own.frame,
    side: own.side,
    main: own.main,
    ground,
    raised: own.raised,
    fill: own.fill,
    selected: own.selected,
    line: own.line,
    // What parts the lines of one list must not weigh as much as the edge of a panel.
    "line-soft": own.fill,
    ink: text(own.ink, 7, [own.main, own.side, own.raised, code, bubble]),
    muted: text(own.muted, 4.5, [...under, own.fill]),
    "muted-selected": text(own.muted, 4.5, [own.selected]),
    bubble,
    accent: text(own.accent, 4.5, [...under, own.fill]),
    "accent-selected": text(own.accent, 4.5, [own.selected]),
    primary,
    "on-primary": onto(primary),
    asks,
    "asks-selected": text(asks, 4.5, [own.selected]),
    "asks-soft": mix(asks, own.main, 0.1),
    "on-asks": onto(asks),
    added,
    "added-ink": text(own.added, 4.5, [own.main, own.side, own.raised, own.fill, added]),
    removed,
    "removed-ink": text(own.removed, 4.5, [own.main, own.side, own.raised, own.fill, removed]),
    code,
    keyword: text(own.keyword, 4.5, written),
    string: text(own.string, 4.5, written),
    number: text(own.number, 4.5, written),
    name: text(own.name, 4.5, written),
    type: text(own.type, 4.5, written),
    property: text(own.property, 4.5, written),
    operator: text(own.operator, 4.5, written),
    comment: text(own.comment, 4.5, written),
    word: text(own.word, 4.5, written),
    constant: text(own.constant, 4.5, written),
    parameter: text(own.parameter, 4.5, written),
    punctuation: text(own.punctuation, 4.5, written),
    attribute: text(own.attribute, 4.5, written),
    tag: text(own.tag, 4.5, written),
    regex: text(own.regex, 4.5, written),
    escape: text(own.escape, 4.5, written),
    doc: text(own.doc, 4.5, written),
    "hue-1": hue[0]!,
    "hue-2": hue[1]!,
    "hue-3": hue[2]!,
    "hue-4": hue[3]!,
    "hue-5": hue[4]!,
    "hue-6": hue[5]!,
  };
}

/** The colours a project can have, as soft in every palette: blue, orange, green, pink, yellow, teal, red, lime, indigo, sky. */
const PROJECTS = {
  dark: ["#7ba8de", "#e2986a", "#74c488", "#e28ab5", "#d5bd6a", "#64c2bc", "#df807d", "#aac66c", "#959cdd", "#66b9db"],
  light: ["#4579c6", "#d98054", "#519b61", "#ce6599", "#cea75c", "#55a197", "#ca5956", "#8dae59", "#6e6fcd", "#59a2ca"],
};
export const PROJECT_COLOURS = PROJECTS.dark.length;
/** How much of its colour is under the name of a project. */
const UNDER = 0.16;
/** Those of a palette, and what a name is written with (`-ink`), to be read on its own colour. */
export function projectColours(palette: Palette): Record<string, string> {
  const { colours: own, mode } = palette;
  const under = [own.main, own.side, groundOf(palette)];
  const ink = (colour: string) => {
    let name = colour;
    while (under.some((one) => contrast(name, mix(colour, one, UNDER)) < 4.5)) name = mix(mode === "dark" ? "#ffffff" : "#000000", name, 0.04);
    return name;
  };
  return Object.fromEntries(
    PROJECTS[mode].flatMap((colour, at) => [[`project-${at + 1}`, colour], [`project-${at + 1}-ink`, ink(colour)]]),
  );
}
/** All that a palette gives to `style.css`. */
export const variables = (palette: Palette): [name: string, value: string][] =>
  Object.entries({ ...colours(palette), ...projectColours(palette) });

/** The palette of this name, or the first one of the mode. */
export const palette = (name: string, mode: Palette["mode"]) =>
  PALETTES.find((item) => item.name === name && item.mode === mode) ??
  PALETTES.find((item) => item.mode === mode)!;

const sheet = typeof CSSStyleSheet === "undefined" ? null : new CSSStyleSheet();
/** The window follows Windows, or the choice of the user: each mode has its palette ready. */
export function paint(forLight: string, forDark: string) {
  if (!sheet) return;
  const block = (item: Palette) =>
    `:root{${variables(item).map(([name, value]) => `--${name}:${value}`).join(";")}}`;
  sheet.replaceSync(
    `${block(palette(forLight, "light"))}@media (prefers-color-scheme:dark){${block(palette(forDark, "dark"))}}`,
  );
  if (!document.adoptedStyleSheets.includes(sheet)) document.adoptedStyleSheets.push(sheet);
}
/** For another window. */
export const themeText = () => [...(sheet?.cssRules ?? [])].map((rule) => rule.cssText).join("");
