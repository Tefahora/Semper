import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  api,
  type Change,
  type ChangesSince,
  type FileDiff,
  type FolderChanges,
  type Lines,
  type Project,
  type PutBack,
} from "./api";
import { fenced } from "./complete";
import { Amount, Diff } from "./Diff";
import { useOpenFile } from "./FilePanel";
import { FileIcon } from "./FileIcon";
import { Chevron, Folder, panelIcon, Reset, Reviewed, Trash } from "./icons";
import { changesProblem } from "./notice";
import { loadReviewed, mark, saveReviewed } from "./reviewed";
import { baseName, blocksOf, type ChangedFile, putBack, relative, together } from "./state";
import { t } from "./strings";

/** Up to this many files, their lines are in sight at once. Beyond, only their names. */
const FEW = 10;
/** Up to this many lines, those of a file are in sight at once. */
const SHORT = 300;

export type Since = "start" | "message";

/** What changed in the folder. Refreshed when `moment` changes. */
export function useChanges(id: number | null, since: Since, moment: string) {
  const [state, setState] = useState<{ key: string; value: ChangesSince | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const key = `${id} ${since}`;
  useEffect(() => {
    if (id === null) return;
    let current = true;
    // Several actions may end at once.
    const timer = setTimeout(async () => {
      try {
        const value = await api.changes(id, since === "message");
        if (!current) return;
        setState({ key, value });
        setError(null);
      } catch (problem) {
        if (current) setError(String(problem));
      }
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [id, since, key, moment, round]);
  const refresh = useCallback(() => setRound((value) => value + 1), []);
  const ready = state?.key === key;
  return { changes: ready ? state.value : null, ready, error, refresh };
}

/** The lines of the files above come later, and would push it away: it stays in sight until the user moves. */
function stayAt(file: HTMLElement) {
  const page = file.ownerDocument;
  const show = () => file.scrollIntoView({ block: "start" });
  const watch = new ResizeObserver(show);
  const stop = () => {
    watch.disconnect();
    clearTimeout(timer);
    for (const kind of ["wheel", "pointerdown", "keydown"]) page.removeEventListener(kind, stop, true);
  };
  const timer = setTimeout(stop, 2000);
  for (const kind of ["wheel", "pointerdown", "keydown"]) page.addEventListener(kind, stop, true);
  show();
  for (const other of file.parentElement!.closest(".files")!.querySelectorAll(".file")) watch.observe(other);
}

const count = (files: PutBack[]) => files.reduce((total, { paths }) => total + paths.length, 0);

export function Changes(props: {
  id: number;
  folder: string;
  changes: ChangesSince | null;
  error: string | null;
  /** The file that the user wants to see. */
  sought: string | null;
  onSought: () => void;
  since: Since;
  /** The agent works: undoing would pull the rug from under it. */
  running: boolean;
  /** Files the agent says it edited. */
  edited: ChangedFile[];
  /** Adds text to the message being written. */
  onComment: (text: string) => void;
  onSince: (since: Since) => void;
  onRefresh: () => void;
  /** Shows the page of the project, where the changed blocks are marked. */
  onMap: () => void;
}) {
  const { id, folder, changes, error, since, running, edited, onSince, onRefresh, onMap } = props;
  const { onComment, sought, onSought } = props;
  const openFile = useOpenFile();
  const [undone, setUndone] = useState<{ files: PutBack[]; lines: boolean } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const parts = (changes?.folders ?? []).filter(({ files }) => files.length > 0);
  const files = parts.flatMap((part) => part.files);
  const few = files.length <= FEW;
  const key = (path: string) => path.replaceAll("\\", "/").toLowerCase();
  /** The same for a path of the project and for a whole one. */
  const whole = (path: string) => key(/^([a-z]:|[\\/])/i.test(path) ? path : `${folder}/${path}`);
  const listed = new Set(
    parts.flatMap((part) => part.files.map(({ path }) => key(`${part.folder}/${path}`))),
  );
  const others = edited.filter(({ path }) => {
    const local = relative(path, folder);
    return !listed.has(key(local === path ? path : `${folder}/${local}`));
  });

  useEffect(() => {
    if (running) setUndone(null);
  }, [running]);

  /** All goes at once, with what the user wrote: asked twice. */
  const [sure, setSure] = useState(false);
  const restore = async (files: PutBack[], redo: boolean) => {
    setBusy(true);
    setProblem(null);
    try {
      const next = await api.restore(id, files, redo);
      setUndone(redo ? null : { files: next, lines: files.some(({ lines }) => lines) });
    } catch (reason) {
      setProblem(t.restoreProblem(String(reason)));
    }
    setBusy(false);
    onRefresh();
  };
  const locked = busy || running;

  const project = useProject(files.length > 0 ? id : null, running, parts);
  const blocks = useMemo(() => {
    const diagram = project?.explanation?.diagram;
    return diagram && changes ? blocksOf(diagram, together(changes.folders, folder)).size : 0;
  }, [project, changes, folder]);

  const panel = useRef<HTMLElement>(null);
  const [reviewed, setReviewed] = useState(loadReviewed);
  const nameOf = (part: FolderChanges, file: Change) => `${id} ${part.folder}/${file.path}`;
  const isReviewed = (part: FolderChanges, file: Change) =>
    reviewed[nameOf(part, file)] === (file.new ?? "");
  const read = parts.reduce(
    (total, part) => total + part.files.filter((file) => isReviewed(part, file)).length,
    0,
  );
  /** The files, in the order of the panel. */
  const rows = () => [...panel.current!.querySelectorAll<HTMLElement>(".file")];
  /** Then opens the next one to read. */
  const review = (part: FolderChanges, file: Change, from: HTMLElement) => {
    const done = !isReviewed(part, file);
    // Another conversation may have written there.
    const next = mark(loadReviewed(), nameOf(part, file), done ? (file.new ?? "") : null);
    saveReviewed(next);
    setReviewed(next);
    if (!done) return;
    turn(from, false);
    const all = rows();
    const after = all.slice(all.indexOf(from) + 1).find((other) => other.matches(":has(.review):not(.reviewed)"));
    if (!after) return;
    turn(after, true);
    after.querySelector<HTMLElement>("button.review")!.focus({ preventScroll: true });
    after.scrollIntoView({ block: "nearest" });
  };

  const show = (path: string) => {
    const found = rows().find(({ dataset }) => dataset.path === path);
    if (!found) return false;
    turn(found, true).focus({ preventScroll: true });
    stayAt(found);
    return true;
  };
  useEffect(() => {
    if (sought === null) return;
    onSought();
    // Undone since then: there is only the file left to show.
    if (!show(whole(sought))) openFile({ path: sought });
  }, [sought]);

  const pathOf = (part: FolderChanges, file: Change) =>
    part.folder === folder ? file.path : `${part.folder}/${file.path}`;
  const row = (part: FolderChanges, file: Change) => (
    <FileChange
      key={file.path}
      id={id}
      folder={part.folder}
      whole={whole(`${part.folder}/${file.path}`)}
      path={pathOf(part, file)}
      file={file}
      starts={few && file.added + file.removed <= SHORT && !isReviewed(part, file)}
      locked={locked}
      reviewed={isReviewed(part, file)}
      onReview={(from) => review(part, file, from)}
      onComment={onComment}
      onUndo={(lines) => restore([{ ...putBack(part, [file]), lines }], false)}
    />
  );

  return (
    <aside ref={panel} className="side changes" aria-label={t.changes}>
      <div className="tools">
        <div className="choice" role="group" aria-label={t.since}>
          {(["start", "message"] as const).map((value) => (
            <button key={value} aria-pressed={value === since} onClick={() => onSince(value)}>
              {t.sinceWhat[value]}
            </button>
          ))}
        </div>
        {files.length > 0 && (
          <button
            className={sure ? "danger" : "quiet"}
            disabled={locked}
            title={running ? t.undoLocked : undefined}
            onBlur={() => setSure(false)}
            onClick={() => {
              if (sure) void restore(parts.map((part) => putBack(part)), false);
              setSure(!sure);
            }}
          >
            {sure ? t.undoAllConfirm(files.length) : t.undoAll}
          </button>
        )}
      </div>
      {undone && (
        <p className="undone" role="status">
          {undone.lines ? t.undoneLines : t.undone(count(undone.files))}
          <button
            disabled={locked}
            onClick={() => restore(undone.files, true)}
          >
            {t.redo}
          </button>
        </p>
      )}
      {(problem ?? error) && (
        <p className="notice failed" role="alert">
          {problem ?? changesProblem(error!)}
        </p>
      )}
      {files.length > 0 && (
        <p className="overview" title={t.changesNote}>
          <strong>{t.filesChanged(files.length)}</strong>
          <Counts files={files} />
          {read > 0 && <span className="hint">{t.reviewedOf(read, files.length)}</span>}
          {blocks > 0 && (
            <button className="quiet" onClick={onMap}>
              {t.changedBlocks(blocks)}
            </button>
          )}
        </p>
      )}
      {files.length === 0 && !error && <p className="hint">{changes ? t.noChanges : t.changesUnknown}</p>}
      <div className="room">
        {files.length > 1 && (
          <nav aria-label={t.filesChanged(files.length)}>
            {parts.map((part) => (
              <Fragment key={part.folder}>
                <FolderName part={part} shown={parts.length > 1 || part.folder !== folder} />
                {part.files.map((file) => (
                  <button
                    key={file.path}
                    className={isReviewed(part, file) ? "reviewed" : ""}
                    title={file.path}
                    onClick={() => show(whole(`${part.folder}/${file.path}`))}
                  >
                    <FileIcon path={file.path} />
                    <Name path={file.path} kind={file.kind} />
                    <Counts files={[file]} />
                  </button>
                ))}
              </Fragment>
            ))}
          </nav>
        )}
        <div className="files">
          {parts.map((part) => (
            <Fragment key={part.folder}>
              <FolderName part={part} shown={parts.length > 1 || part.folder !== folder} />
              {part.files.map((file) => row(part, file))}
            </Fragment>
          ))}
          {others.length > 0 && (
            <>
              <h3>{t.otherEdits}</h3>
              <p className="hint">{t.otherEditsNote}</p>
              {others.map((file) => (
                <OtherFile key={file.path} whole={whole(file.path)} path={relative(file.path, folder)} file={file} />
              ))}
            </>
          )}
        </div>
      </div>
    </aside>
  );
}

/** Opens or closes the lines of a file. Gives the button that does it. */
function turn(file: HTMLElement, open: boolean) {
  const button = file.querySelector<HTMLElement>("[aria-expanded]")!;
  if (button.ariaExpanded !== String(open)) button.click();
  return button;
}

function FolderName({ part, shown }: { part: FolderChanges; shown: boolean }) {
  return (
    shown && (
      <h3 title={part.folder}>
        <Folder />
        {baseName(part.folder)}
      </h3>
    )
  );
}

/** The name first: it is what one looks for. */
function Name({ path, kind }: { path: string; kind?: Change["kind"] }) {
  const name = baseName(path);
  return (
    <span className="name">
      <span className={kind}>{name}</span>
      <small>{path.slice(0, -name.length - 1)}</small>
    </span>
  );
}

/** What is known of the project. Asked again when other files change, not at each edit. */
function useProject(id: number | null, running: boolean, parts: FolderChanges[]) {
  const [known, setKnown] = useState<{ id: number; project: Project } | null>(null);
  const paths = parts.flatMap(({ folder, files }) => files.map(({ path }) => `${folder}/${path}`)).join("\n");
  useEffect(() => {
    if (id === null || running) return;
    let current = true;
    // Only a help: without it, the list says the same as before.
    api.project(id).then((project) => current && setKnown({ id, project }), console.warn);
    return () => {
      current = false;
    };
  }, [id, running, paths]);
  return known?.id === id ? known.project : null;
}

function Counts({ files }: { files: Change[] }) {
  const added = files.reduce((total, file) => total + file.added, 0);
  const removed = files.reduce((total, file) => total + file.removed, 0);
  return <Amount added={added} removed={removed} />;
}

/** Outside the project, or aside: only what the agent says of it is known. */
function OtherFile({ whole, path, file }: { whole: string; path: string; file: ChangedFile }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="file" data-path={whole}>
      <header>
        <button aria-expanded={open} title={file.path} onClick={() => setOpen(!open)}>
          <Chevron />
          <FileIcon path={file.path} />
          <Name path={path} />
        </button>
      </header>
      {open && file.edits.map((edit, index) => <Diff key={index} diff={edit} />)}
    </section>
  );
}

function FileChange(props: {
  id: number;
  /** The one of the project that holds it. */
  folder: string;
  whole: string;
  /** Where it is, for the agent and for the panel that opens it. */
  path: string;
  file: Change;
  /** Its lines are in sight at first. */
  starts: boolean;
  locked: boolean;
  /** The user has read it as it is now. */
  reviewed: boolean;
  onReview: (from: HTMLElement) => void;
  onComment: (text: string) => void;
  /** All of it, or only some lines. */
  onUndo: (lines?: Lines) => void;
}) {
  const { id, folder, whole, path, file, starts, locked, reviewed, onReview, onComment, onUndo } = props;
  const openFile = useOpenFile();
  // Settled once: nothing opens or closes by itself while the user reads.
  const [open, setOpen] = useState(starts);
  const [loaded, setLoaded] = useState<{ version: string; diff: FileDiff } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Beyond that, comparing would freeze the window.
  const tooLong = file.added + file.removed > 5000;
  const readable = !file.binary && !tooLong;
  const onlyEnds = readable && file.kind === "modified" && file.added + file.removed === 0;

  const version = `${file.old} ${file.new}`;
  const fresh = loaded?.version === version;
  // The previous one stays until the new one is there.
  const diff = readable ? loaded?.diff : null;

  useEffect(() => {
    if (!open || !readable || fresh) return;
    let current = true;
    api.diff(id, folder, file).then(
      (value) => {
        if (!current) return;
        setLoaded({ version, diff: value });
        setError(null);
      },
      (reason) => current && setError(String(reason)),
    );
    return () => {
      current = false;
    };
  }, [open, readable, fresh, version, id, folder, file]);

  return (
    <section className={`file ${reviewed ? "reviewed" : ""}`} data-path={whole}>
      <header>
        <button aria-expanded={open} title={file.path} onClick={() => setOpen(!open)}>
          <Chevron />
          <FileIcon path={file.path} />
          <Name path={file.path} kind={file.kind} />
          {file.kind !== "modified" && <span className="kind">{t.changeKind[file.kind]}</span>}
          <Counts files={[file]} />
        </button>
        <button
          className="quiet review"
          aria-pressed={reviewed}
          aria-label={t.reviewed}
          title={t.reviewNote}
          onClick={(event) => onReview(event.currentTarget.closest<HTMLElement>(".file")!)}
        >
          <Reviewed />
        </button>
        {file.kind !== "deleted" && (
          <button className="quiet" aria-label={t.openFile} title={t.openFile} onClick={() => openFile({ path })}>
            {panelIcon.files()}
          </button>
        )}
        <button
          className="quiet"
          disabled={locked}
          aria-label={t.undo[file.kind]}
          title={locked ? t.undoLocked : t.undo[file.kind]}
          onClick={() => onUndo()}
        >
          {file.kind === "added" ? <Trash /> : <Reset />}
        </button>
      </header>
      {open && (
        <>
      {!readable && <p className="hint">{file.binary ? t.binary : t.tooLong}</p>}
      {onlyEnds && <p className="hint">{t.onlyLineEnds}</p>}
      {error && <p className="notice failed">{error}</p>}
      {diff && !onlyEnds && (
        <Diff
          diff={diff}
          // The lines of a file that has changed since are not those shown.
          onUndo={!locked && fresh && file.kind === "modified" ? onUndo : undefined}
          onComment={({ text, number }, comment) =>
            onComment(
              t.commented(path, number, text[0] === "-", fenced(text, "diff"), comment),
            )
          }
        />
      )}
        </>
      )}
    </section>
  );
}
