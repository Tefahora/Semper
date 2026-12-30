import { keep } from "./storage";

/** The files the user has read, with the contents they had then: one that changes must be read again. */
const KEY = "reviewed";
const MOST = 2000;

export type Reviewed = Readonly<Record<string, string>>;

export function readReviewed(text: string | null): Reviewed {
  try {
    const read: unknown = JSON.parse(text ?? "{}");
    return read && typeof read === "object" && !Array.isArray(read) ? (read as Reviewed) : {};
  } catch {
    return {};
  }
}

/** With one more, or one less. The oldest go first when there are too many. */
export function mark(reviewed: Reviewed, file: string, contents: string | null): Reviewed {
  const others = Object.entries(reviewed).filter(([name]) => name !== file);
  if (contents !== null) others.push([file, contents]);
  return Object.fromEntries(others.slice(-MOST));
}

export const loadReviewed = () => readReviewed(localStorage.getItem(KEY));
export const saveReviewed = (reviewed: Reviewed) => keep(KEY, reviewed);
