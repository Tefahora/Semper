import { createContext, lazy, type MouseEvent, Suspense, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, type Change, type FileView } from "./api";
import { Dialog } from "./Dialogs";
import { Diff } from "./Diff";
import { editOf, setEdit, useEdits } from "./edits";
import { type Asked, Explorer } from "./Explorer";
import { FileIcon } from "./FileIcon";
import { Clip, Close, Copy, Dots, Look, Tree } from "./icons";
import { type FileLink, language } from "./links";
import { Markdown } from "./Markdown";
import { OpenWith } from "./OpenWith";
import { Player } from "./Player";
import { MenuAt } from "./Panels";
import { preferences, setPreferences, subscribe } from "./preferences";
import { address, baseName, shown } from "./state";
import { t } from "./strings";
import { close, keep, show, type Tabs } from "./tabs";

// Heavy, and not always used.
const Editor = lazy(() => import("./Editor"));

/** Opens a file next to the conversation. */
export const OpenFile = createContext<(file: FileLink) => void>(() => {});
export const useOpenFile = () => useContext(OpenFile);

/** Under this width, there is only room for the files or for the one that is read. */
const NARROW = 520;

/** How a file can be seen, other than as a text. */
function lookOf(path: string): "text" | "drawing" | "page" | null {
  if (language(path) === "markdown") return "text";
  const extension = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  if (extension === "svg") return "drawing";
  return extension === "html" || extension === "htm" ? "page" : null;
}

const wholePath = (folder: string, path: string) =>
  (/^[a-z]:/i.test(path) ? path : `${folder}/${path}`).replaceAll("/", "\\");

export function FilePanel(props: {
  id: number;
  folder: string;
  /** The other folders of the project. */
  folders: string[];
  tabs: Tabs;
  onTabs: (change: (tabs: Tabs) => Tabs) => void;
  changes: Change[];
  /** Reads the files again when it changes. */
  moment: string;
  /** Changes when the user wants to search a file. */
  look: number;
  /** They are those of another project than the one of the conversation. */
  other?: { name: string; own: string; onBack: () => void } | undefined;
  /** Names it in the message being written. Missing where its agent cannot read it. */
  onMention: ((path: string) => void) | undefined;
  onSaved: () => void;
}) {
  const { id, folder, folders, tabs, onTabs, changes, moment, look, other, onMention, onSaved } = props;
  const { files: options } = useSyncExternalStore(subscribe, preferences);
  const set = (change: Partial<typeof options>) => setPreferences({ files: { ...options, ...change } });
  const [asked, setAsked] = useState<Asked | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [fold, setFold] = useState(0);
  const edits = useEdits();
  const menu = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLElement>(null);
  const [narrow, setNarrow] = useState(true);
  /** In a narrow panel: the files are over the one that is read. */
  const [over, setOver] = useState(false);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setNarrow(entry!.contentRect.width < NARROW));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  const tab = tabs.list.find(({ path }) => path === tabs.now);
  useEffect(() => {
    setOver(false);
    setProblem(null);
  }, [tab]);
  /** Searching shows the files, even if they are put away. */
  const [sought, setSought] = useState(false);
  useEffect(() => {
    if (look === 0) return;
    setOver(true);
    setSought(true);
  }, [look]);
  useEffect(() => setSought(false), [tab]);
  const withTree = !tab || (narrow ? over : options.tree || sought);
  const withFile = tab && !(narrow && withTree);
  const turnTree = () => {
    setSought(false);
    if (narrow) setOver(!over);
    else set({ tree: !withTree });
  };

  // The first click shows the file, often right under the pointer: the second one
  // falls on it, and still means that the user wants to keep it.
  const click = useRef({ x: 0, y: 0, at: 0 });
  const opened = useRef<{ path: string; at: number } | null>(null);
  const again = (event: MouseEvent) => {
    const { x, y, at } = click.current;
    const near = Math.abs(event.clientX - x) < 5 && Math.abs(event.clientY - y) < 5;
    if (!near || opened.current?.at !== at || event.timeStamp - at > 500 || event.button !== 0) return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  };
  const press = (event: MouseEvent) => {
    if (again(event)) {
      const { path } = opened.current!;
      onTabs((before) => keep(before, path));
    }
    click.current = { x: event.clientX, y: event.clientY, at: event.detail === 0 ? 0 : event.timeStamp };
  };
  const open = (path: string, kept: boolean) => {
    opened.current = { path, at: click.current.at };
    setOver(false);
    onTabs((before) => show(before, folder, { path }, kept));
  };
  const shut = () => menu.current?.hidePopover();
  const copy = (words: string) => void navigator.clipboard.writeText(words);
  const actions = (path: string, onDone: () => void) => {
    const run = (work: () => void) => () => {
      onDone();
      work();
    };
    return (
      <>
        {onMention && (
          <button onClick={run(() => onMention(path))}>
            <Clip />
            {t.addComment}
          </button>
        )}
        <button onClick={run(() => copy(wholePath(folder, path)))}>
          <Copy />
          {t.copyPath}
        </button>
        <OpenWith
          id={id}
          path={wholePath(folder, path)}
          line={tab?.path === path ? tab.go?.line : undefined}
          onDone={onDone}
          onError={setProblem}
        />
      </>
    );
  };
  const choice = (label: string, on: boolean, change: Partial<typeof options>) => (
    <button
      role="menuitemcheckbox"
      aria-checked={on}
      onClick={() => {
        shut();
        set(change);
      }}
    >
      {label}
    </button>
  );

  return (
    <aside ref={box} className="side file" aria-label={t.files} onMouseDownCapture={again} onClickCapture={press}>
      <header>
        <div className="file-tabs" role="tablist" aria-label={t.files}>
          {tabs.list.map(({ path, kept }) => {
            const edited = edits[wholePath(folder, path).toLowerCase()];
            return (
              <div
                key={path}
                className={`file-tab ${kept ? "" : "looked"}`}
                title={path}
                ref={path === tabs.now ? (el) => el?.scrollIntoView({ block: "nearest", inline: "nearest" }) : null}
                onAuxClick={(event) => event.button === 1 && onTabs((before) => close(before, path))}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setAsked({ path, folder: false, x: event.clientX, y: event.clientY });
                }}
              >
                <button
                  role="tab"
                  aria-selected={path === tabs.now}
                  onClick={() => open(path, false)}
                  onDoubleClick={() => onTabs((before) => keep(before, path))}
                >
                  <FileIcon path={path} />
                  <span>
                    {baseName(path)}
                    {edited && " •"}
                  </span>
                </button>
                <button
                  className="quiet"
                  title={t.close}
                  aria-label={`${t.close} ${baseName(path)}`}
                  onClick={() => onTabs((before) => close(before, path))}
                >
                  <Close />
                </button>
              </div>
            );
          })}
        </div>
        {tab && (
          <button className="quiet dots" title={t.showTree} aria-label={t.showTree} aria-pressed={withTree} onClick={turnTree}>
            <Tree />
          </button>
        )}
        <button className="quiet dots" title={t.actions} aria-label={t.actions} popoverTarget="file-menu">
          <Dots />
        </button>
      </header>
      <div className="menu actions-menu to-left" id="file-menu" popover="auto" ref={menu}>
        {tab && !narrow && choice(t.showTree, options.tree, { tree: !options.tree })}
        {choice(t.treeRight, options.right, { right: !options.right })}
        {choice(t.showIgnored, options.ignored, { ignored: !options.ignored })}
        {choice(t.wrapLines, options.wrap, { wrap: !options.wrap })}
        <button
          onClick={() => {
            shut();
            setFold(fold + 1);
          }}
        >
          {t.foldAll}
        </button>
        {tab && (
          <>
            <hr />
            {actions(tab.path, shut)}
          </>
        )}
      </div>
      {asked && (
        <MenuAt x={asked.x} y={asked.y} title={baseName(asked.path)} actions onClose={() => setAsked(null)}>
          {actions(asked.path, () => setAsked(null))}
        </MenuAt>
      )}
      {other && (
        <p className="other-files">
          {t.filesOfOther(other.name)}
          <button className="quiet" onClick={other.onBack}>
            {t.filesBack(other.own)}
          </button>
        </p>
      )}
      {problem && (
        <p className="notice failed" role="alert">
          {problem}
        </p>
      )}
      <div className={`file-room ${options.right ? "right" : ""}`}>
        {withTree && (
          <Explorer
            id={id}
            folder={folder}
            folders={folders}
            changes={changes}
            ignored={options.ignored}
            moment={moment}
            now={tab?.path ?? null}
            look={look}
            fold={fold}
            onOpen={open}
            onAsk={setAsked}
          />
        )}
        {withFile && (
          <OneFile
            key={tab.path}
            id={id}
            path={tab.path}
            whole={wholePath(folder, tab.path)}
            title={shown(tab.path, folders)}
            go={tab.go}
            wrap={options.wrap}
            moment={moment}
            onWrite={() => onTabs((before) => keep(before, tab.path))}
            onSaved={onSaved}
          />
        )}
      </div>
    </aside>
  );
}

/** A file, read and written. */
function OneFile(props: {
  id: number;
  path: string;
  whole: string;
  title: string;
  go: { line: number } | undefined;
  /** A web page of the project may run here. */
  wrap: boolean;
  moment: string;
  onWrite: () => void;
  onSaved: () => void;
}) {
  const { id, path, whole, title, go, wrap, moment, onWrite, onSaved } = props;
  const [view, setView] = useState<FileView | null>(null);
  const [gone, setGone] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [saving, setSaving] = useState(false);
  const look = lookOf(path);
  // A page runs what it holds: only when the user wants to see it.
  const [seen, setSeen] = useState(look !== "page");
  useEffect(() => {
    // A line is in the text.
    if (go) setSeen(false);
  }, [go]);
  const edits = useEdits();

  const read = useCallback(async () => {
    try {
      setView(await api.readFile(id, path));
      setGone(false);
    } catch {
      setGone(true);
    }
  }, [id, path]);
  useEffect(() => void read(), [read, moment]);

  const absolute = view?.path ?? whole;
  const content = !gone && view?.content.type === "text" ? view.content : null;
  const edit = edits[absolute.toLowerCase()];
  const conflict = edit && (gone || (content && edit.version !== content.version));
  const text = edit?.text ?? content?.text;
  const drawn = look !== null && seen && text !== undefined;

  const save = async (version: string | null) => {
    const mine = editOf(absolute);
    if (!mine || saving) return;
    setSaving(true);
    setProblem(null);
    try {
      const saved = await api.writeFile(id, absolute, mine.text, version);
      const now = editOf(absolute);
      // They may have gone on writing.
      if (now && now.text !== mine.text) setEdit(absolute, { text: now.text, version: saved });
      else {
        setView((before) =>
          before?.content.type === "text"
            ? { ...before, content: { ...before.content, text: mine.text, version: saved } }
            : before,
        );
        setEdit(absolute, null);
      }
      onSaved();
    } catch (reason) {
      // The file on the disk is read again, and shows the conflict.
      if (reason !== "changed") setProblem(t.notSaved(String(reason)));
    }
    await read();
    setSaving(false);
  };
  const change = (next: string) => {
    const version = editOf(absolute)?.version ?? content?.version ?? null;
    const untouched = content && version === content.version && next === content.text;
    if (!untouched) onWrite();
    setEdit(absolute, untouched ? null : { text: next, version });
  };
  const discard = () => {
    setLeaving(false);
    setEdit(absolute, null);
  };

  return (
    <div className="one-file">
      <div className="file-head">
        <span title={absolute}>{title}</span>
        {content?.locked && <small>{t.locked[content.locked]}</small>}
        {edit && (
          <>
            <button className="quiet" onClick={() => setLeaving(true)}>
              {t.discardEdit}
            </button>
            {!conflict && (
              <button className="primary" disabled={saving} onClick={() => save(edit.version)}>
                {t.save}
              </button>
            )}
          </>
        )}
        {look && text !== undefined && (
          <button className="quiet dots" title={t.seeLook} aria-label={t.seeLook} aria-pressed={seen} onClick={() => setSeen(!seen)}>
            <Look />
          </button>
        )}
      </div>
      {leaving && (
        <Dialog label={t.discardTitle} onClose={() => setLeaving(false)}>
          <h2>{t.discardTitle}</h2>
          <p>{t.discardText(baseName(path))}</p>
          <div className="actions">
            <button autoFocus onClick={() => setLeaving(false)}>
              {t.cancel}
            </button>
            <button className="danger" onClick={discard}>
              {t.discardEdit}
            </button>
          </div>
        </Dialog>
      )}
      {problem && (
        <p className="notice failed" role="alert">
          {problem}
        </p>
      )}
      {gone && !edit && <p className="notice failed">{t.unreadable(path)}</p>}
      {conflict && (
        <div className="conflict" role="alert">
          <p>{gone ? t.fileGone : t.fileChanged}</p>
          {content && <Diff diff={{ path: absolute, old: content.text, new: edit.text }} />}
          <div className="actions">
            {content && <button onClick={discard}>{t.takeTheirs}</button>}
            <button disabled={saving} onClick={() => save(content?.version ?? null)}>
              {t.keepMine}
            </button>
          </div>
        </div>
      )}
      {!gone && view?.content.type === "image" && (
        <div className="seen">
          <img src={`data:${view.content.mime};base64,${view.content.data}`} alt="" />
        </div>
      )}
      {!gone && view?.content.type === "media" && (
        <Player key={view.content.version} id={id} path={path} {...view.content} onError={setProblem} />
      )}
      {!gone && view?.content.type === "other" && <p className="hint">{t.notText}</p>}
      {drawn && look === "text" && (
        <div className="seen">
          <Markdown text={text} />
        </div>
      )}
      {drawn && look === "drawing" && (
        <div className="seen">
          {/* As a picture, it runs nothing. */}
          <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`} alt="" />
        </div>
      )}
      {drawn && look === "page" && (
        <iframe
          key={content?.version}
          aria-label={baseName(path)}
          src={address("page", id, path, content?.version)}
          sandbox="allow-scripts allow-forms"
          referrerPolicy="no-referrer"
        />
      )}
      {!drawn && text !== undefined && (
        <Suspense>
          <Editor
            path={absolute}
            text={text}
            go={go}
            locked={!!content?.locked}
            wrap={wrap}
            keepsPlace
            onChange={change}
            onSave={() => !conflict && void save(editOf(absolute)?.version ?? null)}
          />
        </Suspense>
      )}
    </div>
  );
}
