import { type KeyboardEvent, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FileIcon } from "./FileIcon";
import { api, type Found } from "./api";
import { find, type Item, prepare } from "./find";
import { commandFor } from "./shortcuts";
import { baseName, shown } from "./state";
import { t } from "./strings";

export interface Entry extends Item {
  icon?: ReactNode;
  /** What happens in it. */
  state?: ReactNode;
  keys?: string;
  /** Where it is, and since when. */
  place?: string;
  /** Shown before anything is typed. */
  first?: boolean;
}

/** One field to go anywhere and do anything, without the mouse. */
export function Finder(props: {
  /** Read once: what the keyboard is on never changes while it is open. */
  entries: () => Entry[];
  /** The conversation whose files are searched. */
  id: number | null;
  /** The other folders of its project. */
  folders: string[];
  /** The entry for a conversation where the words were found. */
  within: (found: Found, words: string) => Entry | undefined;
  onFile: (path: string) => void;
  onClose: () => void;
}) {
  const { id, folders, within, onFile, onClose } = props;
  const [entries] = useState(props.entries);
  const box = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const [files, setFiles] = useState<string[]>([]);
  const said = useSaid(query);
  useEffect(() => box.current?.showModal(), []);
  useEffect(() => {
    if (id !== null) api.files(id).then(setFiles, console.warn);
  }, [id]);

  const known = useMemo(() => prepare(entries), [entries]);
  const paths = useMemo(
    () =>
      prepare(
        files.map(
          (path): Entry => ({
            id: `file ${path}`,
            group: "files",
            icon: <FileIcon path={path} />,
            label: baseName(path),
            hint: path === baseName(path) ? undefined : shown(path, folders),
            run: () => onFile(path),
          }),
        ),
      ),
    [files],
  );
  const groups = useMemo(() => {
    if (!query.trim()) {
      const first = entries.filter((entry) => entry.first);
      return (["conversations", "commands"] as const)
        .map((group) => ({ group, items: first.filter((entry) => entry.group === group) }))
        .filter(({ items }) => items.length > 0);
    }
    const found = find([...known, ...paths], query);
    const talks = found.find(({ group }) => group === "conversations")?.items ?? [];
    // Its title already matches.
    const more = said
      .map((item) => within(item, query.trim()))
      .filter((entry) => !!entry && !talks.some((other) => other.id === entry.id))
      .slice(0, 8) as Entry[];
    return more.length > 0 ? [...found, { group: "said" as const, items: more }] : found;
  }, [query, known, paths, said]);
  const list = groups.flatMap(({ items }) => items);
  const chosen = list[Math.min(at, list.length - 1)];

  useLayoutEffect(() => {
    box.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [chosen?.id]);

  const run = (entry: Entry | undefined) => {
    if (!entry) return;
    // Gives the focus back first: what runs may want it.
    box.current?.close();
    entry.run();
  };
  const press = (event: KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (by && list.length > 0) setAt((Math.min(at, list.length - 1) + by + list.length) % list.length);
    else if (event.key === "Enter" && !event.nativeEvent.isComposing) run(chosen);
    else if (commandFor(event.nativeEvent) === "search") box.current?.close();
    else return;
    event.preventDefault();
  };

  return (
    <dialog
      ref={box}
      className="finder"
      aria-label={t.find}
      onClose={onClose}
      onKeyDown={press}
      onClick={(event) => event.target === box.current && box.current.close()}
    >
      <input
        autoFocus
        value={query}
        placeholder={t.findHint}
        aria-label={t.find}
        role="combobox"
        aria-expanded="true"
        aria-controls="finder-list"
        aria-activedescendant={chosen && `finder ${chosen.id}`}
        spellCheck={false}
        autoComplete="off"
        onChange={(event) => {
          setQuery(event.target.value);
          setAt(0);
        }}
      />
      <div id="finder-list" role="listbox" aria-label={t.find}>
        {list.length === 0 && <p className="hint">{t.nothingFound}</p>}
        {groups.map(({ group, items }) => (
          <div role="group" aria-label={t.findGroups[group]} key={group}>
            <h3>{t.findGroups[group]}</h3>
            {items.map((entry) => (
              <div
                key={entry.id}
                id={`finder ${entry.id}`}
                role="option"
                aria-selected={entry === chosen}
                // Not when the list moves under a still mouse.
                onMouseMove={() => entry !== chosen && setAt(list.indexOf(entry))}
                onClick={() => run(entry)}
              >
                {entry.icon}
                <span>{entry.label}</span>
                {entry.hint && <small>{entry.hint}</small>}
                {entry.place && <em>{entry.place}</em>}
                {entry.state}
                {entry.keys && <kbd>{entry.keys}</kbd>}
              </div>
            ))}
          </div>
        ))}
      </div>
    </dialog>
  );
}

/** Conversations where the words were said. */
function useSaid(query: string): Found[] {
  const [found, setFound] = useState<Found[]>([]);
  const words = query.trim();
  useEffect(() => {
    if (!words) return setFound([]);
    let current = true;
    const timer = setTimeout(async () => {
      const result = await api.search(words).catch(() => []);
      if (current) setFound(result);
    }, 120);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [words]);
  return found;
}
