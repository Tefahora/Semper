/** A document as it is given to others: black on white, whatever the colours of the app. */
const STYLE = `
:root { color-scheme: light }
body { margin: 0 auto; max-width: 760px; font: 15px/1.6 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; color: #1f2328 }
@media screen { body { padding: 48px } }
h1, h2, h3, h4 { margin: 1.5em 0 .5em; line-height: 1.25; break-after: avoid }
h1 { margin-top: 0; font-size: 28px }
h2 { padding-bottom: 6px; font-size: 21px; border-bottom: 1px solid #d8dee4 }
h3 { font-size: 17px }
p, ul, ol, table, pre, blockquote, .framed { margin: 0 0 1em }
a { color: #0969da }
code { font: .9em/1.5 Consolas, "Cascadia Mono", monospace; background: #eff2f5; border-radius: 4px; padding: 2px 4px }
pre { padding: 12px 16px; background: #f6f8fa; border: 1px solid #d8dee4; border-radius: 8px; white-space: pre-wrap; overflow-wrap: anywhere }
pre code { padding: 0; background: none }
table { width: 100%; border-collapse: collapse; font-size: 14px }
th, td { padding: 6px 12px; text-align: left; vertical-align: top; border: 1px solid #d8dee4 }
th { background: #f6f8fa }
tr, img, pre, .framed { break-inside: avoid }
.task-list-item { list-style: none; margin-left: -20px }
blockquote, .framed { padding: 2px 16px; border-left: 3px solid #d8dee4 }
.framed strong { display: block }
img { max-width: 100% }
hr { border: 0; border-top: 1px solid #d8dee4 }
.code > header, svg.icon, svg.chevron { display: none }
button { padding: 0; font: inherit; background: none; border: 0 }
`;

/** What the interface shows of it, alone and with its own look. */
export function paper(shown: Element, title: string): string {
  const copy = shown.cloneNode(true) as Element;
  // On paper, nothing opens.
  for (const fold of copy.querySelectorAll("details")) fold.open = true;
  const name = document.createElement("title");
  name.textContent = title;
  return `<!DOCTYPE html><meta charset="utf-8">${name.outerHTML}<style>${STYLE}</style>${copy.outerHTML}`;
}
