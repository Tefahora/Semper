import { indentWithTab } from "@codemirror/commands";
import { HighlightStyle, indentUnit, syntaxHighlighting, syntaxTree } from "@codemirror/language";
import {
  Annotation,
  Compartment,
  EditorState,
  Facet,
  Prec,
  RangeSetBuilder,
  type StateEffect,
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  keymap,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import type { Tree } from "@lezer/common";
import { basicSetup } from "codemirror";
import { useEffect, useRef, useState } from "react";
import { find, walk } from "./grammar";
import { guides } from "./guides";
import { baseName } from "./state";
import { t } from "./strings";

/** The colours of the code everywhere else in the app, for what is on the screen. */
const colours = ViewPlugin.fromClass(
  class {
    marks: DecorationSet;
    tree: Tree;
    constructor(view: EditorView) {
      this.tree = syntaxTree(view.state);
      this.marks = this.draw(view);
    }
    update({ view, docChanged, viewportChanged }: ViewUpdate) {
      const tree = syntaxTree(view.state);
      if (!docChanged && !viewportChanged && tree === this.tree) return;
      this.tree = tree;
      this.marks = this.draw(view);
    }
    draw({ state, visibleRanges }: EditorView) {
      const builder = new RangeSetBuilder<Decoration>();
      const name = state.facet(languageName);
      for (const { from, to } of visibleRanges)
        walk(this.tree, name, (a, b) => state.sliceDoc(a, b), from, to, (start, end, role) =>
          builder.add(start, end, markOf(role)),
        );
      return builder.finish();
    }
  },
  { decorations: ({ marks }) => marks },
);
const languageName = Facet.define<string, string>({ combine: ([name = ""]) => name });
const marks = new Map<string, Decoration>();
function markOf(role: string): Decoration {
  let mark = marks.get(role);
  if (!mark) marks.set(role, (mark = Decoration.mark({ class: `code-${role}` })));
  return mark;
}

/** Tab writes what the file already uses. */
function indentOf(text: string): string {
  const first = /^(\t| {2,8})(?=\S)/m.exec(text)?.[1];
  return first ?? "    ";
}

/** What the file became on the disk: not something that the user wrote. */
const outside = Annotation.define<boolean>();
/** Where the user was in each file, until the app closes. */
const places = new Map<string, StateEffect<unknown>>();

export default function Editor(props: {
  path: string;
  text: string;
  /** The line to show. A new object shows it again. */
  go?: { line: number } | undefined;
  /** It is only read. */
  locked?: boolean;
  /** A long line goes on under itself. */
  wrap?: boolean;
  /** Comes back where the user was, and leaves the keyboard where it is. */
  keepsPlace?: boolean;
  onChange: (text: string) => void;
  onSave: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const editor = useRef<EditorView | null>(null);
  const [lock, wrapping] = useState(() => [new Compartment(), new Compartment()] as const)[0];

  useEffect(() => {
    const { path, text, go, keepsPlace } = latest.current;
    const language = new Compartment();
    const place = keepsPlace && !go ? places.get(path) : undefined;
    const view = new EditorView({
      ...(place && { scrollTo: place }),
      parent: box.current!,
      state: EditorState.create({
        doc: text,
        extensions: [
          Prec.highest(
            keymap.of([
              {
                key: "Mod-s",
                run: () => {
                  latest.current.onSave();
                  return true;
                },
              },
            ]),
          ),
          basicSetup,
          keymap.of([indentWithTab]),
          indentUnit.of(indentOf(text)),
          EditorState.tabSize.of(4),
          EditorState.phrases.of(t.editorPhrases),
          EditorView.contentAttributes.of({ "aria-label": baseName(path) }),
          colours,
          // Without one, the editor adds its own colours to ours.
          syntaxHighlighting(HighlightStyle.define([])),
          guides,
          language.of([]),
          lock.of([]),
          wrapping.of([]),
          EditorView.updateListener.of((update) => {
            const written = !update.transactions.some((change) => change.annotation(outside));
            if (update.docChanged && written) latest.current.onChange(update.state.doc.toString());
          }),
        ],
      }),
    });
    editor.current = view;
    if (!keepsPlace) view.focus();
    let current = true;
    const known = find(baseName(path));
    known?.load().then(
      (support) =>
        current && view.dispatch({ effects: language.reconfigure([support, languageName.of(known.name)]) }),
      console.warn,
    );
    return () => {
      current = false;
      if (keepsPlace) places.set(path, view.scrollSnapshot());
      editor.current = null;
      view.destroy();
    };
  }, []);

  const { text, go, locked = false, wrap = false } = props;
  useEffect(() => {
    editor.current?.dispatch({
      effects: [
        lock.reconfigure(locked ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : []),
        wrapping.reconfigure(wrap ? EditorView.lineWrapping : []),
      ],
    });
  }, [locked, wrap]);
  // The file changed on the disk, or the user gave up what they wrote: only that part moves.
  useEffect(() => {
    const view = editor.current!;
    const before = view.state.doc.toString();
    if (before === text) return;
    const least = Math.min(before.length, text.length);
    let from = 0;
    while (from < least && before[from] === text[from]) from += 1;
    let end = 0;
    while (end < least - from && before.at(-1 - end) === text.at(-1 - end)) end += 1;
    view.dispatch({
      changes: { from, to: before.length - end, insert: text.slice(from, text.length - end) },
      annotations: outside.of(true),
    });
  }, [text]);
  useEffect(() => {
    const view = editor.current!;
    if (!go || go.line > view.state.doc.lines) return;
    const at = view.state.doc.line(go.line).from;
    view.dispatch({ selection: { anchor: at }, effects: EditorView.scrollIntoView(at, { y: "center" }) });
  }, [go]);

  return <div className="editor" ref={box} />;
}
