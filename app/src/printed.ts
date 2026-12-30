/** What a terminal has printed, read as lines of text: the search and the links to files need them whole. */
import type { IBuffer, IBufferRange, Terminal } from "@xterm/xterm";
import { type Named, named } from "./links";
import { places } from "./words";

/** One line as it was printed: it takes several rows when the terminal is too narrow. */
interface Printed {
  row: number;
  text: string;
}

function lineAt(buffer: IBuffer, row: number): Printed & { next: number } {
  let text = "";
  let next = row;
  do {
    const under = buffer.getLine(next + 1)?.isWrapped ?? false;
    text += buffer.getLine(next)?.translateToString(!under) ?? "";
    next++;
  } while (buffer.getLine(next)?.isWrapped);
  return { row, text, next };
}

/** The cells of some letters: a letter can take two, or be made of several signs. */
function cellsOf(buffer: IBuffer, cols: number, row: number, from: number, to: number) {
  let at = 0;
  let begin: [number, number] | null = null;
  for (let y = row; y === row || buffer.getLine(y)?.isWrapped; y++) {
    const line = buffer.getLine(y);
    for (let x = 0; line && x < cols; x++) {
      const cell = line.getCell(x);
      const width = cell?.getWidth() ?? 1;
      if (width === 0) continue;
      if (!begin && at >= from) begin = [x, y];
      at += cell?.getChars().length || 1;
      if (begin && at >= to) return { begin, end: [x + width - 1, y] as [number, number] };
    }
  }
  return null;
}

export interface Match {
  col: number;
  row: number;
  /** In cells. */
  length: number;
}

/** Where words are in all that can still be read, from the oldest. */
export function matches(term: Terminal, words: string): Match[] {
  const found: Match[] = [];
  if (!words.trim()) return found;
  const buffer = term.buffer.active;
  for (let row = 0; row < buffer.length; ) {
    const line = lineAt(buffer, row);
    for (const place of line.text ? places(line.text, words) : []) {
      const cells = cellsOf(buffer, term.cols, row, place, place + words.trim().length);
      if (!cells) continue;
      const { begin, end } = cells;
      found.push({ col: begin[0], row: begin[1], length: (end[1] - begin[1]) * term.cols + end[0] - begin[0] + 1 });
    }
    row = line.next;
  }
  return found;
}

/** The files that a row names. `row` begins at 0, what xterm.js gets begins at 1. */
export function filesAt(term: Terminal, row: number, find: Parameters<typeof named>[1]): (Named & { range: IBufferRange })[] {
  const buffer = term.buffer.active;
  let first = row;
  while (first > 0 && buffer.getLine(first)?.isWrapped) first--;
  const { text } = lineAt(buffer, first);
  return named(text, find).flatMap((item) => {
    const cells = cellsOf(buffer, term.cols, first, item.from, item.to);
    if (!cells) return [];
    const [start, end] = [cells.begin, cells.end].map(([x, y]) => ({ x: x + 1, y: y + 1 })) as [{ x: number; y: number }, { x: number; y: number }];
    return [{ ...item, range: { start, end } }];
  });
}

/** What runs, from the title that programs give to a terminal. Null when it only tells the shell or the folder. */
export function whatRuns(title: string): string | null {
  // "cmd.exe - npm run dev"
  const name = title.replace(/^[^-]*\.exe\s+-\s+/i, "").replace(/\s+/g, " ").trim();
  if (!name || /^(?:[a-z]:[\\/]|\\\\|[~/]|MINGW|MSYS)/i.test(name) || /\.exe$/i.test(name)) return null;
  // "me@computer: ~/folder", and the names that shells give to themselves.
  if (/^[\w.-]+@[\w.-]+:/.test(name) || /^(?:Windows )?PowerShell\b[\s\d.]*(?:\(x64\))?$/i.test(name)) return null;
  return name;
}
