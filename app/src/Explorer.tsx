import { type KeyboardEvent, type MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import { api, type Change, type FolderEntry } from "./api";
import { mention, search } from "./complete";
import { Amount } from "./Diff";
import { useEdits } from "./edits";
import { FileIcon } from "./FileIcon";
import { Chevron } from "./icons";
import { baseName, relative, shown } from "./state";
import { t } from "./strings";
import { nameIn } from "./tabs";
import { amounts, around, keepOpen, openIn, rows, tree } from "./tree";

/** What is dragged to a message: the words that name it there. */
export const NAMED = "application/x-semper-name";

/** Where the user asked what can be done with a file, or a folder. */
export interface Asked {
  path: string;
  folder: boolean;
  x: number;
  y: number;
}

/** The files of a project, as folders to open. */
export function Explorer(props: {
  id: number;
  folder: string;
  /** The other folders of the project. */
  folders: string[];
  changes: Change[];
  /** Also those that Git does not follow. */
  ignored: boolean;
  /** Reads the files again when it changes. */
  moment: string;
  /** The file that is read. */
  now: string | null;
  /** Changes when the user wants to search. */
  look: number;
  /** Changes when every folder is to be closed. */
  fold: number;
  onOpen: (path: string, kept: boolean) => void;
  onAsk: (asked: Asked) => void;
}) {
  const { id, folder, folders, changes, ignored, moment, now, look, fold, onOpen, onAsk } = props;
  const [files, setFiles] = useState<string[] | null>(null);
  const [listed, setListed] = useState<Record<string, FolderEntry[]>>({});
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(openIn(folder)));
  /** The line that has the keyboard. */
  const [active, setActive] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const unsaved = Object.values(useEdits()).filter(({ path }) =>
    [folder, ...folders].some((root) => relative(path, root) !== path),
  );

  useEffect(() => {
    // Several actions may end at once.
    const timer = setTimeout(() => api.files(id).then(setFiles, console.warn), files ? 300 : 0);
    return () => clearTimeout(timer);
  }, [id, folders, moment]);

  const nodes = useMemo(() => tree(files ?? [], folders, ignored ? listed : {}), [files, folders, ignored, listed]);
  const lines = useMemo(() => rows(nodes, open), [nodes, open]);
  // Only what is on the screen is read: a folder that Git ignores can hold a whole world.
  const wanted = ignored ? ["", ...lines.filter((line) => line.open).map(({ node }) => node.path)].join("\n") : null;
  useEffect(() => {
    if (wanted === null) return;
    let current = true;
    const read = (path: string) =>
      api.listFolder(id, path).then(
        (entries) => [path, entries] as const,
        () => [path, []] as const,
      );
    const timer = setTimeout(async () => {
      const all = await Promise.all(wanted.split("\n").map(read));
      if (current) setListed((before) => ({ ...before, ...Object.fromEntries(all) }));
    });
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [id, wanted, moment]);

  const change = (next: ReadonlySet<string>) => {
    setOpen(next);
    keepOpen(folder, next);
  };
  const turn = (path: string, on = !open.has(path)) => {
    const next = new Set(open);
    if (on) next.add(path);
    else next.delete(path);
    change(next);
  };
  const first = useRef(fold);
  useEffect(() => {
    if (fold !== first.current) change(new Set());
    first.current = fold;
  }, [fold]);

  // The file that is read shows where it is.
  useEffect(() => {
    if (!now) return;
    const missing = around(now).filter((path) => !open.has(path));
    if (missing.length > 0) change(new Set([...open, ...missing]));
    setActive(now);
  }, [now]);
  const ready = files !== null;
  useEffect(() => {
    if (ready) list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [now, ready, query === ""]);
  useEffect(() => {
    if (look > 0) field.current?.select();
  }, [look]);

  const changed = useMemo(() => amounts(changes), [changes]);
  const found = query.trim() ? search(files ?? [], query.trim(), baseName, 200) : null;

  const ask = (event: MouseEvent, path: string, isFolder: boolean) => {
    event.preventDefault();
    onAsk({ path, folder: isFolder, x: event.clientX, y: event.clientY });
  };
  const drag = (path: string) => ({
    draggable: true,
    onDragStart: (event: React.DragEvent) => {
      event.dataTransfer.setData(NAMED, mention(path));
      event.dataTransfer.effectAllowed = "copy";
    },
  });
  const press = (event: KeyboardEvent) => {
    const at = lines.findIndex(({ node }) => node.path === active);
    const line = lines[at];
    const go = (to: number) => {
      const next = lines[Math.max(0, Math.min(to, lines.length - 1))];
      if (!next) return;
      setActive(next.node.path);
      requestAnimationFrame(() => list.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus());
    };
    const actions: Record<string, () => void> = {
      ArrowDown: () => go(at + 1),
      ArrowUp: () => go(at - 1),
      Home: () => go(0),
      End: () => go(lines.length - 1),
      ArrowRight: () => {
        if (!line?.node.children) return;
        if (line.open) go(at + 1);
        else turn(line.node.path, true);
      },
      ArrowLeft: () => {
        if (!line) return;
        if (line.open) turn(line.node.path, false);
        else go(lines.findLastIndex((other, index) => index < at && other.depth < line.depth));
      },
    };
    const action = actions[event.key];
    if (!action || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    action();
  };
  const entry = (path: string) => ({
    title: path,
    onClick: () => onOpen(path, false),
    onAuxClick: (event: MouseEvent) => event.button === 1 && onOpen(path, true),
    onContextMenu: (event: MouseEvent) => ask(event, path, false),
    ...drag(path),
  });

  return (
    <form
      className="explorer"
      onSubmit={(event) => {
        event.preventDefault();
        if (found?.[0]) onOpen(found[0], true);
      }}
    >
      <input
        ref={field}
        type="search"
        value={query}
        placeholder={t.searchFile}
        aria-label={t.searchFile}
        onChange={(event) => setQuery(event.target.value)}
      />
      {unsaved.length > 0 && !found && (
        <section>
          <h3>{t.unsavedEdits}</h3>
          {unsaved.map(({ path }) => (
            <button type="button" key={path} title={path} onClick={() => onOpen(nameIn(folder, path), true)}>
              <FileIcon path={path} />
              <strong>{baseName(path)}</strong>
              <span>{shown(nameIn(folder, path), folders)}</span>
            </button>
          ))}
        </section>
      )}
      {found ? (
        <div className="found">
          {found.map((path) => (
            <button type="button" key={path} {...entry(path)}>
              <FileIcon path={path} />
              <strong>{baseName(path)}</strong>
              <span>{shown(path, folders).split(/[\\/]/).slice(0, -1).join("/")}</span>
            </button>
          ))}
          {found.length === 0 && <p className="hint">{t.nothingFound}</p>}
        </div>
      ) : (
        <div className="tree" role="tree" aria-label={t.files} ref={list} onKeyDown={press}>
          {lines.map(({ node, label, depth, open: isOpen }, index) => {
            const lineChange = changed.get(node.path);
            const isFolder = node.children !== undefined;
            const focused = active === null || !lines.some((line) => line.node.path === active) ? index === 0 : node.path === active;
            return (
              <button
                type="button"
                key={node.path}
                role="treeitem"
                aria-level={depth + 1}
                aria-selected={node.path.toLowerCase() === now?.toLowerCase()}
                {...(isFolder && { "aria-expanded": isOpen })}
                className={node.ignored ? "ignored" : undefined}
                tabIndex={focused ? 0 : -1}
                style={{ "--depth": depth } as React.CSSProperties}
                {...(isFolder
                  ? {
                      title: node.path,
                      onClick: () => turn(node.path),
                      onContextMenu: (event: MouseEvent) => ask(event, node.path, true),
                      ...drag(node.path),
                    }
                  : entry(node.path))}
                onFocus={() => setActive(node.path)}
              >
                {isFolder ? <Chevron /> : <FileIcon path={node.path} />}
                <strong>{label}</strong>
                {lineChange && !isOpen && <Amount added={lineChange.added} removed={lineChange.removed} />}
              </button>
            );
          })}
        </div>
      )}
    </form>
  );
}
