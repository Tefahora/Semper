import { useSyncExternalStore } from "react";
import { keeper, stored } from "./storage";
import { told } from "./told";

/** What the user wrote in a file and did not save. It survives everything but
    a decision of the user: another file, another conversation, a restart. */
export interface Edit {
  path: string;
  text: string;
  /** The file they started from. null: there was none. */
  version: string | null;
}

const KEY = "edits";
const keyOf = (path: string) => path.toLowerCase();

let edits = stored<Record<string, Edit>>(KEY) as Record<string, Edit>;
const write = keeper(KEY, () => edits);
const { subscribe, tell } = told();

export function setEdit(path: string, edit: Omit<Edit, "path"> | null) {
  const { [keyOf(path)]: _, ...others } = edits;
  edits = edit ? { ...others, [keyOf(path)]: { path, ...edit } } : others;
  write();
  tell();
}

export const editOf = (path: string): Edit | undefined => edits[keyOf(path)];

export const useEdits = (): Record<string, Edit> => useSyncExternalStore(subscribe, () => edits);
