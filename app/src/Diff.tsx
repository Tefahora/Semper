import { diffWordsWithSpace, structuredPatch } from "diff";
import { type CSSProperties, Fragment, memo, type ReactNode, useMemo, useState } from "react";
import type { FileDiff, Lines } from "./api";
import { between as cutOut, type Colouring, type Piece, useColouring } from "./code";
import { Unfold } from "./icons";
import { Pieces } from "./Pieces";
import { useLanguage } from "./preferences";
import { baseName } from "./state";
import { t } from "./strings";

export interface Line {
  /** With its first character: "+", "-" or a space. */
  text: string;
  /** In the new file, or in the old one when it was removed. */
  number: number;
  /** The same in pieces, without the first character, when only some of its words changed. */
  words?: { text: string; changed: boolean }[];
  /** The same in its colours, without the first character. */
  code?: Piece[];
}

interface Hunk {
  lines: Line[];
  /** What it covers in the file, before and after. */
  range: Lines;
}

// A line that only ends another way is the same one: the engine counts so too.
const compare = (diff: FileDiff) =>
  structuredPatch("", "", diff.old ?? "", diff.new, "", "", { context: 3, stripTrailingCr: true }).hunks;

export function hunks(diff: FileDiff): Hunk[] {
  return compare(diff).map(({ lines, oldStart, oldLines, newStart, newLines }) => {
    let [before, after] = [oldStart, newStart];
    const numbered: Line[] = [];
    for (const text of lines) {
      // Agents often send fragments, so "no newline at end of file" means nothing.
      if (text.startsWith("\\")) continue;
      numbered.push({ text, number: text.startsWith("-") ? before : after });
      if (!text.startsWith("+")) before++;
      if (!text.startsWith("-")) after++;
    }
    findWords(numbered);
    const range = { old_start: oldStart, old_count: oldLines, new_start: newStart, new_count: newLines };
    return { lines: numbered, range };
  });
}

/** What did not change: the lines before each piece, then those after the last one. */
export function between(diff: FileDiff, parts: Hunk[]): Line[][] {
  const all = diff.new.split(/\r?\n/);
  if (all.at(-1) === "") all.pop();
  let from = 0;
  const gaps = parts.map(({ range }) => {
    const gap = all.slice(from, Math.max(from, range.new_start - 1));
    const lines = gap.map((text, at) => ({ text: ` ${text}`, number: from + at + 1 }));
    from = range.new_start - 1 + range.new_count;
    return lines;
  });
  const rest = parts.length > 0 ? all.slice(Math.max(0, from)) : [];
  return [...gaps, rest.map((text, at) => ({ text: ` ${text}`, number: from + at + 1 }))];
}

/** Longer, comparing words is slow and says nothing. */
const [MANY_LINES, LONG_LINE] = [40, 400];

/** Lines replaced one for one: which of their words changed. */
function findWords(lines: Line[]) {
  const run = (from: number, sign: string) => {
    let end = from;
    while (lines[end]?.text[0] === sign) end++;
    return end;
  };
  for (let at = 0; at < lines.length; at++) {
    const middle = run(at, "-");
    const end = run(middle, "+");
    const count = middle - at;
    if (count > 0 && count === end - middle && count <= MANY_LINES) {
      for (let row = at; row < middle; row++) {
        const [before, after] = [lines[row]!, lines[row + count]!];
        if (Math.max(before.text.length, after.text.length) > LONG_LINE) continue;
        const pieces = diffWordsWithSpace(before.text.slice(1), after.text.slice(1));
        const same = pieces.reduce((sum, { added, removed, value }) => sum + (added || removed ? 0 : value.trim().length), 0);
        // Another line rather than the same one changed.
        if (same * 2 < Math.min(before.text.trim().length, after.text.trim().length)) continue;
        const words = (other: "added" | "removed", own: "added" | "removed") =>
          pieces.filter((piece) => !piece[other]).map((piece) => ({ text: piece.value, changed: !!piece[own] }));
        before.words = words("added", "removed");
        after.words = words("removed", "added");
      }
    }
    at = Math.max(at, end - 1);
  }
}

export function colour(lines: Line[], diff: FileDiff, colouring: Colouring | null) {
  // The lines of `hunks` have lost the ends of Windows.
  const read = (text: string) => colouring?.(text.replaceAll("\r\n", "\n"));
  const before = read(diff.old ?? "");
  const after = read(diff.new);
  for (const line of lines) {
    const code = (line.text.startsWith("-") ? before : after)?.[line.number - 1];
    // A colour never changes what is read.
    if (code?.map(({ text }) => text).join("") === line.text.slice(1)) line.code = code;
  }
}

/** A click on what is hidden shows this many lines more. */
const MORE = 100;

/** Lines that did not change. They unfold from the change that is beside them. */
function Gap(props: { lines: Line[]; first: boolean; row: (line: Line, key: string) => ReactNode }) {
  const { lines, first, row } = props;
  const [seen, setSeen] = useState(0);
  if (lines.length === 0) return null;
  const hidden = Math.max(0, lines.length - seen);
  const button = hidden > 0 && (
    <button className="gap" title={t.showLines} onClick={() => setSeen(seen + MORE)}>
      <Unfold />
      {t.unchanged(hidden)}
    </button>
  );
  const shown = seen === 0 ? [] : first ? lines.slice(-seen) : lines.slice(0, seen);
  return (
    <>
      {first && button}
      {shown.length > 0 && <div className="hunk">{shown.map((line) => row(line, `same ${line.number}`))}</div>}
      {!first && button}
    </>
  );
}

function Words({ words, code }: Line) {
  let end = 0;
  return words!.map(({ text, changed }, at) => {
    const from = end;
    end += text.length;
    const shown = code ? <Pieces pieces={cutOut(code, from, end)} /> : text;
    return changed ? <mark key={at}>{shown}</mark> : <Fragment key={at}>{shown}</Fragment>;
  });
}

/** An action and its turn both count the same changes. */
const counts = new WeakMap<FileDiff, { added: number; removed: number }>();

function amount(diff: FileDiff) {
  const known = counts.get(diff);
  if (known) return known;
  const lines = compare(diff).flatMap(({ lines }) => lines);
  const of = (sign: string) => lines.filter((text) => text.startsWith(sign)).length;
  const found = { added: of("+"), removed: of("-") };
  counts.set(diff, found);
  return found;
}

export function count(diffs: FileDiff[]) {
  const sum = (part: "added" | "removed") => diffs.reduce((total, diff) => total + amount(diff)[part], 0);
  return { added: sum("added"), removed: sum("removed") };
}

export const Amount = ({ added, removed }: { added: number; removed: number }) => (
  <span className="counts">
    {added > 0 && <ins>+{added}</ins>}
    {removed > 0 && <del>−{removed}</del>}
  </span>
);

export function Counts({ diffs }: { diffs: FileDiff[] }) {
  return <Amount {...useMemo(() => count(diffs), [diffs])} />;
}

export const Diff = memo(function Diff(props: {
  diff: FileDiff;
  /** Lets the user comment a line. Only for whole files: a fragment has no line numbers, nor lines around it. */
  onComment?: (line: Line, comment: string) => void;
  /** Puts one of several pieces back as it was. */
  onUndo?: (range: Lines) => void;
}) {
  useLanguage();
  const { diff, onComment, onUndo } = props;
  const whole = onComment !== undefined;
  const colouring = useColouring(baseName(diff.path));
  const latest = useMemo(() => {
    const parts = hunks(diff);
    const gaps = whole ? between(diff, parts) : [];
    colour([...parts.flatMap(({ lines }) => lines), ...gaps.flat()], diff, colouring);
    return { parts, gaps };
  }, [diff, whole, colouring]);
  /** The line being commented. The lines stay as the user sees them meanwhile. */
  const [open, setOpen] = useState<{ key: string; seen: typeof latest } | null>(null);
  const { parts, gaps } = open?.seen ?? latest;
  const last = Math.max(0, ...[...parts.map(({ lines }) => lines), ...gaps].map((lines) => lines.at(-1)?.number ?? 0));

  const row = (line: Line, key: string) => {
    const kind = { "+": "added", "-": "removed" }[line.text[0]!] ?? "same";
    return (
      <Fragment key={key}>
        <div className={kind}>
          {onComment && (
            <button
              title={t.commentLine(line.number)}
              aria-label={t.commentLine(line.number)}
              onClick={() => setOpen(open?.key === key ? null : { key, seen: { parts, gaps } })}
            >
              {line.number}
            </button>
          )}
          {line.words || line.code ? (
            <>
              {line.text[0]}
              {line.words ? <Words {...line} /> : <Pieces pieces={line.code!} />}
            </>
          ) : (
            line.text
          )}
        </div>
        {onComment && open?.key === key && (
          <Comment
            line={line}
            onClose={() => setOpen(null)}
            onAdd={(comment) => {
              setOpen(null);
              onComment(line, comment);
            }}
          />
        )}
      </Fragment>
    );
  };

  return (
    <pre
      className={`diff ${whole ? "open" : ""}`}
      style={whole ? ({ "--digits": String(last).length } as CSSProperties) : undefined}
    >
      {parts.map(({ lines, range }, index) => (
        <Fragment key={index}>
          {whole && <Gap lines={gaps[index]!} first={index === 0} row={row} />}
          <div className="hunk">
            {onUndo && parts.length > 1 && (
              <button className="undo-part" disabled={open !== null} onClick={() => onUndo(range)}>
                {t.undoPart}
              </button>
            )}
            {lines.map((line, at) => row(line, `${index} ${at}`))}
          </div>
        </Fragment>
      ))}
      {whole && <Gap lines={gaps.at(-1)!} first={false} row={row} />}
    </pre>
  );
});

function Comment(props: { line: Line; onAdd: (comment: string) => void; onClose: () => void }) {
  const { line, onAdd, onClose } = props;
  const [text, setText] = useState("");
  return (
    <form
      className="comment"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) onAdd(text.trim());
      }}
    >
      <textarea
        autoFocus
        rows={2}
        value={text}
        placeholder={t.comment}
        aria-label={t.commentLine(line.number)}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Escape") onClose();
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }}
      />
      <div>
        <button type="button" onClick={onClose}>
          {t.cancel}
        </button>
        <button className="primary" disabled={!text.trim()}>
          {t.addComment}
        </button>
      </div>
    </form>
  );
}
