/** The colours of code, the same in the files, in the messages and in the changes. */
import { useEffect, useSyncExternalStore } from "react";
import type { Piece } from "./grammar";
import { told } from "./told";

export type { Piece };
/** Each line of a text in pieces. */
export type Colouring = (text: string) => Piece[][] | null;

/** Longer, the window would stop while it is read. */
const LONG = 200_000;
/** By name of a file or of a language. Null: being read, or not known. */
const known = new Map<string, Colouring | null>();
const { subscribe, tell } = told();

/** Gets a language ready. */
export async function learn(name: string): Promise<void> {
  if (!name || known.has(name)) return;
  known.set(name, null);
  const { find, pieces } = await import("./grammar");
  const found = find(name);
  if (!found) return;
  const { language } = await found.load();
  known.set(name, (text) => (text && text.length <= LONG ? pieces(text, language, found.name) : null));
  tell();
}


/** `name`: of a file, or of a language. Null until it is ready, and when it is not known: the text is shown as it is. */
export function useColouring(name: string): Colouring | null {
  useEffect(() => void learn(name).catch(console.warn), [name]);
  return useSyncExternalStore(subscribe, () => known.get(name) ?? null);
}

/** Outside of what is drawn. */
export const colouring = (name: string): Colouring | null => known.get(name) ?? null;

/** What stands between two places of a line. */
export function between(pieces: Piece[], from: number, to: number): Piece[] {
  const found: Piece[] = [];
  let at = 0;
  for (const { text, kind } of pieces) {
    const part = text.slice(Math.max(0, from - at), Math.max(0, to - at));
    if (part) found.push({ text: part, kind });
    at += text.length;
  }
  return found;
}
