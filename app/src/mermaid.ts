import { useEffect, useState, useSyncExternalStore } from "react";
import { preferences, subscribe } from "./preferences";

const night = () => window.matchMedia("(prefers-color-scheme: dark)");
function onTheme(listener: () => void) {
  const stop = subscribe(listener);
  const mode = night();
  mode.addEventListener("change", listener);
  return () => {
    stop();
    mode.removeEventListener("change", listener);
  };
}
const themeNow = () => {
  const { light, dark } = preferences();
  return night().matches ? `dark ${dark}` : `light ${light}`;
};

/** The colours of the theme. Those of the parts only tell them apart. */
function colours() {
  const style = getComputedStyle(document.documentElement);
  const of = (name: string) => style.getPropertyValue(`--${name}`).trim();
  const [main, raised, fill, line, ink, muted] = ["main", "raised", "fill", "line", "ink", "muted"].map(of) as string[];
  const parts = ["accent", "string", "number", "name", "muted", "line"].map(of);
  return {
    darkMode: night().matches,
    background: main,
    mainBkg: raised,
    primaryColor: raised,
    primaryTextColor: ink,
    primaryBorderColor: muted,
    secondaryColor: fill,
    tertiaryColor: raised,
    lineColor: muted,
    textColor: ink,
    titleColor: ink,
    edgeLabelBackground: main,
    clusterBkg: main,
    clusterBorder: line,
    noteBkgColor: fill,
    noteTextColor: ink,
    noteBorderColor: line,
    pieStrokeColor: main,
    pieOuterStrokeColor: line,
    pieSectionTextColor: main,
    pieOpacity: "1",
    ...Object.fromEntries(Array.from({ length: 12 }, (_, at) => [`pie${at + 1}`, parts[at % parts.length]])),
  };
}

let count = 0;
/** The address of an image: nothing inside it can run, or load anything. */
async function draw(text: string): Promise<string> {
  const { default: mermaid } = await import("mermaid");
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "base",
    fontFamily: '"Segoe UI", sans-serif',
    themeVariables: colours(),
  });
  const { svg } = await mermaid.render(`mermaid-${count++}`, text);
  const [width, height] = /viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/.exec(svg)!.slice(1).map(Number) as [number, number];
  // Alone, an image has only the size it says.
  const sized = svg.replace('width="100%"', `width="${width}" height="${height}"`);
  return `data:image/svg+xml,${encodeURIComponent(sized)}`;
}

/** The drawing of a Mermaid text, in the colours of the theme. Null while there is none: not finished, or not right. */
export function useDrawing(text: string | null): string | null {
  const theme = useSyncExternalStore(onTheme, themeNow);
  const [drawn, setDrawn] = useState<string | null>(null);
  useEffect(() => {
    if (text === null) return;
    let current = true;
    // While it is being written, it waits for a pause.
    const timer = setTimeout(
      () =>
        draw(text).then(
          (made) => current && setDrawn(made),
          () => current && setDrawn(null),
        ),
      drawn ? 300 : 50,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [text, theme]);
  return text === null ? null : drawn;
}
