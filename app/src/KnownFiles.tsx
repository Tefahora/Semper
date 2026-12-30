import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "./api";
import { fileFinder, type FileLink } from "./links";

type Find = (words: string) => FileLink | null;
const Known = createContext<Find>(() => null);

/** Tells whether words name a file of the project. */
export const useKnownFile = () => useContext(Known);

/** The files that the answers of a conversation may name. They are read again when the agent stops. */
export function KnownFiles(props: { id: number; folder: string; running: boolean; children: ReactNode }) {
  const { id, folder, running, children } = props;
  const [find, setFind] = useState<{ id: number; find: Find } | null>(null);
  useEffect(() => {
    if (running) return;
    let current = true;
    api.files(id).then(
      (files) => current && setFind({ id, find: fileFinder(files, folder) }),
      // The names stay plain words.
      (problem) => console.warn(problem),
    );
    return () => {
      current = false;
    };
  }, [id, folder, running]);
  return <Known value={find?.id === id ? find.find : none}>{children}</Known>;
}

const none: Find = () => null;
