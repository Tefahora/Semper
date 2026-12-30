import { renderToStaticMarkup } from "react-dom/server";
import font from "../brand.ttf?inline";
import { PALETTES } from "../palettes";
import styles from "../style.css?raw";
import { variables } from "../theme";
import { Charter } from "./Charter";
import own from "./charter.css?raw";

const themes = PALETTES.map(
  (item) =>
    `:root[data-theme="${item.name}"]{color-scheme:${item.mode};${variables(item).map(([name, value]) => `--${name}:${value}`).join(";")}}`,
).join("\n");

/** The first of each mode is the usual one, as in the app. */
const usual = Object.fromEntries((["dark", "light"] as const).map((mode) => [mode, PALETTES.find((item) => item.mode === mode)!.name]));
const script = `
const usual = ${JSON.stringify(usual)}, root = document.documentElement;
const wear = (name) => {
  root.dataset.theme = name;
  for (const one of document.querySelectorAll("[data-palette]")) one.setAttribute("aria-pressed", one.dataset.palette === name);
};
wear(matchMedia("(prefers-color-scheme: light)").matches ? usual.light : usual.dark);
document.addEventListener("click", ({ target }) => {
  const one = target.closest("[data-palette]");
  if (one) wear(one.dataset.palette);
  else if (target.closest("[data-mode]")) wear(getComputedStyle(root).colorScheme === "dark" ? usual.light : usual.dark);
});`;

/** One page, that needs nothing else. */
export const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Semper : la charte</title><style>${themes}
${styles.replace("./brand.ttf", font)}
${own}</style></head><body>${renderToStaticMarkup(<Charter />)}<script>${script}</script></body></html>`;
