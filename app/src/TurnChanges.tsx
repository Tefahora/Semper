import { memo, useMemo, useState } from "react";
import type { Entry, TurnFiles } from "./api";
import { Amount, count } from "./Diff";
import { FileIcon } from "./FileIcon";
import { useOpenFile } from "./FilePanel";
import { useOtherFolders } from "./Folders";
import { Changed } from "./icons";
import { useLanguage } from "./preferences";
import { changedFiles, relative, shown } from "./state";
import { t } from "./strings";

/** How many files show at first. */
const FEW = 3;

export function turnFiles(entry: Entry): TurnFiles | null {
  const read = turns.get(entry);
  if (read !== undefined) return read;
  let found: TurnFiles | null = null;
  try {
    found = JSON.parse(entry.text) as TurnFiles;
  } catch {
    // An entry that says nothing.
  }
  turns.set(entry, found);
  return found;
}
/** Read once: the same turn must stay the same, or all of them are drawn again at each word of the agent. */
const turns = new WeakMap<Entry, TurnFiles | null>();

/** The files that changed while the agent answered a message. */
export const TurnChanges = memo(
  function TurnChanges(props: {
    entries: Entry[];
    /** Those of its commands too. Before that, only what the agent says it edited. */
    known: TurnFiles | undefined;
    folder: string;
    /** Shows all the changes, at a file. Only for the last message: they are those of now. */
    onChanges: ((path?: string) => void) | undefined;
  }) {
    useLanguage();
    const { entries, known, folder, onChanges } = props;
    const openFile = useOpenFile();
    const others = useOtherFolders();
    const [all, setAll] = useState(false);
    const files = useMemo(
      // In the order of the work.
      () => {
        const said = changedFiles(entries).reverse();
        const outside = ({ path }: { path: string }) => [folder, ...others].every((root) => relative(path, root) === path);
        const counted = (known ? said.filter(outside) : said).map(({ path, edits }) => ({ path, ...count(edits) }));
        return known ? [...known.files, ...counted] : counted;
      },
      [entries, known, folder, others],
    );
    if (files.length === 0) return null;
    const sum = (part: "added" | "removed") => files.reduce((total, file) => total + file[part], 0);
    const seen = all || files.length === FEW + 1 ? files : files.slice(0, FEW);
    return (
      <section className="turn-changes">
        <header>
          <Changed />
          <strong>{t.filesChanged(files.length + (known?.more ?? 0))}</strong>
          <Amount added={sum("added")} removed={sum("removed")} />
          {onChanges && (
            <button className="quiet" onClick={() => onChanges()}>
              {t.seeChanges}
            </button>
          )}
        </header>
        {seen.map((file) => (
          <button
            key={file.path}
            className="file"
            title={file.path}
            onClick={() => (onChanges ? onChanges(file.path) : openFile({ path: file.path }))}
          >
            <FileIcon path={file.path} />
            <span>{shown(relative(file.path, folder), others).replaceAll("\\", "/")}</span>
            <Amount added={file.added} removed={file.removed} />
          </button>
        ))}
        {seen.length < files.length && (
          <button className="quiet" onClick={() => setAll(true)}>
            {t.showMore(files.length - seen.length)}
          </button>
        )}
      </section>
    );
  },
  (before, now) =>
    before.folder === now.folder &&
    before.known === now.known &&
    !before.onChanges === !now.onChanges &&
    before.entries.length === now.entries.length &&
    before.entries.every((entry, index) => entry === now.entries[index]),
);
