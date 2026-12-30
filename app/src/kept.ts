import { useState } from "react";

/** What the user writes in answer to an agent, by what was asked: another conversation on the screen does not lose it. */
const kept = new Map<string, unknown>();

export function useKept<T>(asked: string, first: T): [T, (next: T) => void] {
  const [value, setValue] = useState(() => (kept.get(asked) as T | undefined) ?? first);
  const change = (next: T) => {
    kept.set(asked, next);
    setValue(next);
  };
  return [value, change];
}

export const forgetKept = (asked: string) => void kept.delete(asked);
