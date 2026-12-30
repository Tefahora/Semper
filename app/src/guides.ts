/** The fine lines that show what is inside what: `style.css` draws them behind the spaces of each line. */
import { getIndentUnit } from "@codemirror/language";
import { type Extension, RangeSetBuilder } from "@codemirror/state";
import { Decoration, type DecorationSet, type EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";

/** Columns before the first word, or null for an empty line. */
export function depth(line: string, tab: number): number | null {
  let columns = 0;
  for (const letter of line) {
    if (letter === " ") columns += 1;
    else if (letter === "\t") columns += tab - (columns % tab);
    else return columns;
  }
  return null;
}

/** An empty line goes on with the block around it. This far, at most, to look for it. */
const FAR = 50;

function draw(view: EditorView): DecorationSet {
  const { doc, tabSize } = view.state;
  const unit = getIndentUnit(view.state);
  const builder = new RangeSetBuilder<Decoration>();
  const at = (number: number, step: number) => {
    for (let far = 0; far < FAR && number >= 1 && number <= doc.lines; far++, number += step) {
      const found = depth(doc.line(number).text, tabSize);
      if (found !== null) return found;
    }
    return 0;
  };
  for (const { from, to } of view.visibleRanges) {
    const last = doc.lineAt(to).number;
    for (let number = doc.lineAt(from).number; number <= last; number++) {
      const line = doc.line(number);
      const columns = depth(line.text, tabSize) ?? Math.min(at(number - 1, -1), at(number + 1, 1));
      const steps = Math.ceil(columns / unit);
      if (steps > 0) {
        const style = `--steps:${steps};--step:${unit}ch`;
        builder.add(line.from, line.from, Decoration.line({ attributes: { style }, class: "guides" }));
      }
    }
  }
  return builder.finish();
}

export const guides: Extension = ViewPlugin.fromClass(
  class {
    lines: DecorationSet;
    constructor(view: EditorView) {
      this.lines = draw(view);
    }
    update({ docChanged, viewportChanged, view }: ViewUpdate) {
      if (docChanged || viewportChanged) this.lines = draw(view);
    }
  },
  { decorations: ({ lines }) => lines },
);
