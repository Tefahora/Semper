/** What agents made for this project: the list, or one of them, seen, changed and given to others. */
import { save } from "@tauri-apps/plugin-dialog";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { api, type Artifact } from "./api";
import { Cover } from "./Cover";
import { fenced } from "./complete";
import { Diff } from "./Diff";
import { Back, Changed, Chevron, Copy, Dots, Export, Full, Look, Outside, Phone, Point, Reload, Screen, Slate, Talk, Trash } from "./icons";
import { paper } from "./paper";
import { type Pointed, Stage } from "./Stage";
import { t } from "./strings";
import { keeper, stored } from "./storage";
import { type Width, WIDTHS } from "./widths";

const Editor = lazy(() => import("./Editor"));

type Open = { id: number; version: number | null };

export function ArtifactPanel(props: {
  artifacts: Artifact[];
  /** `version` is null for the latest. */
  open: Open | null;
  agentName: (id: string) => string;
  onOpen: (open: Open | null) => void;
  /** Begins a message about it. */
  onTalk: ((text: string) => void) | undefined;
  onChange: () => Promise<unknown>;
  /** In the place of the conversation. */
  wide: boolean;
  onWide: (wide: boolean) => void;
}) {
  const { artifacts, open, agentName, onOpen, onTalk, onChange, wide, onWide } = props;
  const artifact = artifacts.find((item) => item.id === open?.id);
  return (
    <aside className={`side artifacts ${wide ? "wide" : ""}`} aria-label={t.artifacts}>
      {artifact ? (
        <One
          key={artifact.id}
          artifact={artifact}
          wanted={open!.version}
          onOpen={onOpen}
          onChange={onChange}
          onTalk={
            onTalk &&
            ((text) => {
              onWide(false);
              onTalk(text);
            })
          }
        />
      ) : artifacts.length === 0 ? (
        <p className="hint">{t.noArtifacts}</p>
      ) : (
        <ul className="covers">
          {artifacts.map((item) => (
            <li key={item.id}>
              <button onClick={() => onOpen({ id: item.id, version: null })}>
                <Cover item={item} />
                <strong>{item.title}</strong>
                <small>
                  {agentName(item.agent)}, {t.ago(item.updated_at)}
                </small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}

const WIDTH_ICONS = { fit: null, phone: Phone, tablet: Slate, computer: Screen };
/** What the user writes by hand, until it is a version. It survives a restart. */
const drafts = new Map(Object.entries(stored<Record<string, string>>("artifacts")) as [string, string][]);
const keepDrafts = keeper("artifacts", () => Object.fromEntries(drafts));
/** The size of the app has the same steps. */
const ZOOMS = [0.25, 0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 2, 3, 4];

function One(props: {
  artifact: Artifact;
  wanted: number | null;
  onOpen: (open: Open | null) => void;
  onTalk: ((text: string) => void) | undefined;
  onChange: () => Promise<unknown>;
}) {
  const { artifact, wanted, onOpen, onTalk, onChange } = props;
  const { id, kind, title, versions } = artifact;
  const latest = versions.at(-1)!;
  const version = versions.find(({ number }) => number === wanted) ?? latest;
  const at = versions.indexOf(version);
  const before = versions[at - 1];
  const [view, setView] = useState<"look" | "source" | "changes">("look");
  const [width, setWidth] = useState<Width>("fit");
  const [zoom, setZoom] = useState(1);
  /** What is shown is smaller when the panel is narrower than the width chosen. */
  const [scale, setScale] = useState(1);
  const [runs, setRuns] = useState(0);
  const [pointing, setPointing] = useState(false);
  const [full, setFull] = useState(false);
  const [failures, setFailures] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [told, setTold] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [draft, setDraft] = useState(drafts.get(String(id)));
  const [text, setText] = useState<{ version: number; now: string; old: string | null } | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const files = useRef<HTMLDivElement>(null);

  const read = kind === "text" || view !== "look";
  useEffect(() => {
    if (kind === "image" || !read) return;
    let current = true;
    const old = before ? api.artifactText(id, before.number) : Promise.resolve(null);
    // The one before may be gone, and only the changes need it.
    Promise.all([api.artifactText(id, version.number), old.catch(() => null)]).then(
      ([now, old]) => current && setText({ version: version.number, now, old }),
      (problem) => current && setError(String(problem)),
    );
    return () => {
      current = false;
    };
  }, [id, kind, read, version.number, before?.number]);
  useEffect(() => {
    setFailures([]);
    setPointing(false);
  }, [version.number, runs, view]);
  useEffect(() => {
    if (!told) return;
    const timer = setTimeout(() => setTold(null), 4000);
    return () => clearTimeout(timer);
  }, [told]);

  const attempt = async (work: () => Promise<unknown>) => {
    try {
      setError(null);
      await work();
    } catch (problem) {
      setError(String(problem));
    }
    await onChange();
  };
  const go = (number: number) => onOpen({ id, version: number === latest.number ? null : number });
  const write = (content: string | undefined) => {
    if (content === undefined) drafts.delete(String(id));
    else drafts.set(String(id), content);
    keepDrafts();
    setDraft(content);
  };
  const saving = useRef(false);
  const keepDraft = async () => {
    if (draft === undefined || saving.current) return;
    saving.current = true;
    await attempt(async () => {
      await api.writeArtifact(id, draft);
      // What was typed meanwhile is not saved yet.
      if (drafts.get(String(id)) === draft) write(undefined);
      onOpen({ id, version: null });
    });
    saving.current = false;
  };
  /** Where the user wants the file, and its name once it is there. */
  const place = async (extension: string) => {
    const name = title.replace(/[<>:"/\\|?*]/g, " ").trim();
    return save({ defaultPath: `${name}.${extension}`, filters: [{ name: extension.toUpperCase(), extensions: [extension] }] });
  };
  const done = (path: string) => setTold(t.exported(path.split(/[\\/]/).pop()!));
  const keepAs = () =>
    attempt(async () => {
      const path = await place(version.format);
      if (!path) return;
      await api.saveArtifact(id, version.number, path);
      done(path);
    });
  const give = (format: "pdf" | "png") =>
    attempt(async () => {
      const shown = stage.current?.querySelector(".markdown");
      const document = kind === "text" && shown ? paper(shown, title) : null;
      const path = await place(format);
      if (!path) return;
      setExporting(true);
      try {
        const dark = !document && matchMedia("(prefers-color-scheme: dark)").matches;
        // As wide as the panel, it would be the page of a phone.
        const wide = document ? 860 : (WIDTHS[width] ?? 1280);
        await api.exportArtifact(id, version.number, path, { format, width: wide, dark, document });
        done(path);
      } finally {
        setExporting(false);
      }
    });
  const talk = (rest: string) => onTalk?.(`${t.artifactTalkAbout(title, id)}${rest}`);
  const pointed = (found: Pointed | null) => {
    setPointing(false);
    if (found) talk(`${t.pointedAt(found.where)}\n${fenced(found.source, kind === "page" ? "html" : "")}\n`);
  };
  const leaveFull = useCallback(() => setFull(false), []);
  const step = (way: 1 | -1) => setZoom((now) => (way > 0 ? ZOOMS.find((one) => one > now) : ZOOMS.findLast((one) => one < now)) ?? now);
  const run = (work: () => unknown) => () => {
    menu.current?.hidePopover();
    files.current?.hidePopover();
    void work();
  };
  const source = text?.version === version.number ? text : null;

  return (
    <>
      <header>
        <button className="quiet" aria-label={t.allArtifacts} title={t.allArtifacts} onClick={() => onOpen(null)}>
          <Back />
        </button>
        <h2 title={title}>{title}</h2>
        {onTalk && (
          <button className="quiet" aria-label={t.diagramTalk} title={t.diagramTalk} onClick={() => talk("")}>
            <Talk />
          </button>
        )}
        {onTalk && kind !== "image" && (
          <button
            className="quiet"
            aria-label={t.pointAt}
            title={t.pointAt}
            aria-pressed={pointing}
            onClick={() => {
              setView("look");
              // Showing it again would end it.
              setTimeout(() => setPointing(!pointing));
            }}
          >
            <Point />
          </button>
        )}
        {kind !== "image" && (
          <button
            className="quiet"
            aria-label={t.seeLook}
            title={t.seeLook}
            aria-pressed={view === "look"}
            onClick={() => setView(view === "look" ? "source" : "look")}
          >
            <Look />
          </button>
        )}
        {kind === "image" ? (
          <button className="quiet" aria-label={t.exportAs} title={t.exportAs} onClick={keepAs}>
            <Export />
          </button>
        ) : (
          <button
            className="quiet"
            aria-label={t.exportAs}
            title={t.exportAs}
            aria-busy={exporting}
            disabled={exporting}
            popoverTarget="artifact-files"
          >
            <Export />
          </button>
        )}
        <button className="quiet" title={t.actions} aria-label={t.actions} popoverTarget="artifact-menu">
          <Dots />
        </button>
      </header>
      <div className="menu actions-menu to-left" id="artifact-files" popover="auto" ref={files}>
        <button onClick={run(() => give("pdf"))}>{t.exportPdf}</button>
        <button onClick={run(() => give("png"))}>{t.exportPicture}</button>
        <button onClick={run(keepAs)}>{t.exportFile(version.format.toUpperCase())}</button>
      </div>
      <div
        className="menu actions-menu to-left"
        id="artifact-menu"
        popover="auto"
        ref={menu}
        onToggle={() => setDeleting(false)}
      >
        <button onClick={run(() => setFull(true))} disabled={view !== "look"}>
          <Full />
          {t.fullScreen}
        </button>
        {kind === "page" && (
          <button onClick={run(() => setRuns(runs + 1))}>
            <Reload />
            {t.reload}
          </button>
        )}
        <button onClick={run(() => attempt(() => api.openArtifact(id, version.number)))}>
          <Outside />
          {kind === "page" ? t.openOutside : t.openElsewhere}
        </button>
        {kind !== "image" && before && (
          <button onClick={run(() => setView(view === "changes" ? "look" : "changes"))}>
            <Changed />
            {view === "changes" ? t.seeLook : t.whatChanged}
          </button>
        )}
        {kind !== "image" && (
          <button
            onClick={() =>
              void attempt(async () => {
                await navigator.clipboard.writeText(await api.artifactText(id, version.number));
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              })
            }
          >
            <Copy />
            {copied ? t.copied : t.copyContent}
          </button>
        )}
        <hr />
        <button
          className={deleting ? "danger" : ""}
          onClick={() => {
            if (!deleting) return setDeleting(true);
            void attempt(async () => {
              await api.deleteArtifact(id);
              write(undefined);
              onOpen(null);
            });
          }}
        >
          <Trash />
          {deleting ? t.deleteSkillConfirm : t.deleteSkill}
        </button>
      </div>

      {error && (
        <p className="notice failed" role="alert">
          {error}
        </p>
      )}
      {(exporting || told) && (
        <p className="hint" role="status">
          {exporting ? t.exporting : told}
        </p>
      )}
      {pointing && <p className="hint">{t.pointing}</p>}
      {failures.length > 0 && view === "look" && (
        <div className="notice failed page-failed" role="alert">
          <span title={failures.join("\n")}>
            {t.pageFailed} {failures[0]}
          </span>
          {onTalk && (
            <button onClick={() => talk(`${t.fixPage}\n${fenced(failures.join("\n"))}\n`)}>{t.fixWithAgent}</button>
          )}
        </div>
      )}
      {draft !== undefined && (
        <div className="notice draft">
          <span>{t.draftKept}</span>
          <button className="quiet" onClick={() => write(undefined)}>
            {t.discardEdit}
          </button>
          <button className="primary" onClick={keepDraft}>
            {t.save}
          </button>
        </div>
      )}

      {/* A document stays drawn behind its text: this is what is exported. */}
      {(view === "look" || kind === "text") && (
        <Stage
          key={`${version.number} ${runs}`}
          ref={stage}
          hidden={view !== "look"}
          artifact={artifact}
          version={version.number}
          text={draft ?? source?.now ?? null}
          width={width}
          zoom={zoom}
          pointing={pointing}
          full={full}
          onLeaveFull={leaveFull}
          onScale={setScale}
          onZoom={step}
          onPointed={pointed}
          onFailed={(one) => setFailures((all) => (all.includes(one) || all.length >= 5 ? all : [...all, one]))}
        />
      )}
      {view === "source" && source && (
        <Suspense>
          <Editor
            key={version.number}
            path={`artifact-${id}.${version.format}`}
            text={draft ?? source.now}
            wrap
            onChange={write}
            onSave={() => void keepDraft()}
          />
        </Suspense>
      )}
      {view === "changes" && source && (
        <div className="artifact changed">
          <Diff diff={{ path: `artifact.${version.format}`, old: source.old, new: source.now }} />
        </div>
      )}

      <footer>
        {versions.length > 1 && (
          <div className="stepper">
            <button
              className="quiet older"
              aria-label={t.olderVersion}
              title={t.olderVersion}
              disabled={!before}
              onClick={() => go(before!.number)}
            >
              <Chevron />
            </button>
            <select aria-label={t.versions} value={version.number} onChange={(event) => go(Number(event.target.value))}>
              {versions.toReversed().map((item) => (
                <option key={item.number} value={item.number}>
                  {t.version(item.label)}
                  {item !== latest && `, ${t.when(item.created_at)}`}
                </option>
              ))}
            </select>
            <button
              className="quiet"
              aria-label={t.newerVersion}
              title={t.newerVersion}
              disabled={version === latest}
              onClick={() => go(versions[at + 1]!.number)}
            >
              <Chevron />
            </button>
          </div>
        )}
        {version !== latest && (
          <button
            onClick={() =>
              attempt(async () => {
                await api.restoreArtifact(id, version.number);
                onOpen({ id, version: null });
              })
            }
          >
            {t.backToVersion}
          </button>
        )}
        {view === "look" && (
          <div className="sizes">
            {kind === "page" && (
              <div className="choice" role="group" aria-label={t.pageWidth}>
                {(Object.keys(WIDTHS) as Width[]).map((one) => {
                  const Icon = WIDTH_ICONS[one];
                  return (
                    <button
                      key={one}
                      aria-pressed={one === width}
                      aria-label={t.pageWidths[one]}
                      title={t.pageWidths[one]}
                      onClick={() => setWidth(one)}
                    >
                      {Icon ? <Icon /> : t.pageWidths.fit}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="stepper">
              <button className="quiet" aria-label={t.zoomOut} title={t.zoomOut} disabled={zoom === ZOOMS[0]} onClick={() => step(-1)}>
                −
              </button>
              <button className="quiet size" title={t.zoomReset} onClick={() => setZoom(1)}>
                {Math.round(scale * 100)} %
              </button>
              <button className="quiet" aria-label={t.zoomIn} title={t.zoomIn} disabled={zoom === ZOOMS.at(-1)} onClick={() => step(1)}>
                +
              </button>
            </div>
          </div>
        )}
      </footer>
    </>
  );
}
