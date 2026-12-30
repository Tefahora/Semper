import { save } from "@tauri-apps/plugin-dialog";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { FileIcon } from "./FileIcon";
import { api, type Claim, type Diagram, type Layer, type Project, type Pulse, type Source } from "./api";
import { Explorer, Picture, type Passage } from "./Diagram";
import { useOpenFile } from "./FilePanel";
import { useOtherFolders } from "./Folders";
import { blocksOf, type Changed, shorten } from "./state";
import type { Doing } from "./doing";
import { Copy, Export, panelIcon, Project as ProjectIcon, Start as StartIcon } from "./icons";
import { Languages } from "./LanguageBar";
import { Now } from "./Progress";
import { t } from "./strings";

type Block = Diagram["blocks"][number];
/** What SEMPER reads in the code, of the project or of a block. */
type Inside = Pick<Project, "parts" | "links" | "deep">;

/** Files shown for a block. The file search has them all. */
const SHOWN = 12;

/** The page itself, or the inside of a block. */
interface Shown {
  path: string[];
  layer: Layer | null;
  passage: Passage | null;
}
const PAGE: Shown = { path: [], layer: null, passage: null };
const same = (a: string[], b: string[]) => a.join("/") === b.join("/");

/** `within`: the folder of the project it is for, or nothing for the first one. */
type Run = (command: string, within: string) => void;

/** Beside what the page tells: its purpose, its diagram, an example, its commands. */
const GETS = [ProjectIcon, panelIcon.diagram, StartIcon, panelIcon.terminal];

/** Any project in a minute: what it is for, how it is made, how it works, how to use it. */
export function ProjectPanel(props: {
  id: number;
  name: ReactNode;
  /** The same, as a text. */
  title: string;
  /** It is another project than the one of the conversation, `name`. `done`: they were compared. */
  compare: { name: string; done: boolean; onCompare: () => void } | undefined;
  /** Reads the project again when it changes. */
  moment: string;
  /** Who would explain it. */
  agent: string;
  agentName: (id: string) => string;
  /** What was last asked to be explained: the page, or the inside of a block. */
  explaining: { path: string[]; at: number } | null;
  /** It is being done. */
  working: boolean;
  /** What its agent does, and since when. */
  doing: Doing;
  since: number | undefined;
  /** Shows the conversation that explains. */
  onFollow: () => void;
  /** Writes a command in the terminal, for the user to run. Missing for another project than the one of the conversation. */
  onRun: Run | undefined;
  onExplain: (path: string[], title: string) => void;
  changes: Changed | null;
  /** Begins a message about a block. */
  onTalk: (text: string) => void;
  /** In the place of the conversation. */
  wide: boolean;
  onWide: (wide: boolean) => void;
}) {
  const { id, name, title, compare, moment, agent, agentName, working, doing, since, onFollow, onRun, onExplain, changes, onTalk, wide, onWide } = props;
  const others = useOtherFolders();
  const explaining = working ? (props.explaining?.path ?? null) : null;
  const [project, setProject] = useState<Project | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The moment it was read at. */
  const [read, setRead] = useState("");

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      api.project(id).then(
        (value) => {
          if (!current) return;
          setProject(value);
          setRead(moment);
          setError(null);
        },
        (reason) => current && setError(String(reason)),
      );
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [id, moment]);
  // Apart: the page does not wait for Git, and does without it.
  const [pulse, setPulse] = useState<Pulse | null>(null);
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      api.pulse(id).then((value) => current && setPulse(value), console.warn);
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [id, moment]);

  const explanation = project?.explanation;
  const [exporting, setExporting] = useState(false);
  /** The name of the file that was just written. */
  const [exported, setExported] = useState<string | null>(null);
  useEffect(() => {
    if (!exported) return;
    const timer = setTimeout(() => setExported(null), 6000);
    return () => clearTimeout(timer);
  }, [exported]);
  const give = async () => {
    if (!project?.explanation) return;
    setExporting(true);
    try {
      const path = await save({ defaultPath: `${title.replace(/[<>:"/\\|?*]/g, " ").trim()}.html`, filters: [{ name: "HTML", extensions: ["html"] }] });
      if (!path) return;
      const { handout } = await import("./handout");
      const agent = agentName(project.explanation.agent);
      await api.savePage(path, await handout(id, { name: title, project, pulse, folders: others, agent }));
      setError(null);
      setExported(path.split(/[\\/]/).pop()!);
    } catch (problem) {
      setError(String(problem));
    } finally {
      setExporting(false);
    }
  };
  const [shown, setShown] = useState(PAGE);
  const [wanted, setWanted] = useState<Pick<Shown, "path" | "passage">>(PAGE);
  const { path, layer } = shown;
  const go = (path: string[], passage: Passage | null = null) => {
    if (!path.length) setShown({ ...PAGE, passage });
    setWanted({ path, passage });
  };
  /** False on the page itself. */
  const leave = () => {
    if (path.length > 0) go(path.slice(0, -1), { out: path.at(-1) });
    return path.length > 0;
  };
  useEffect(() => {
    const { path, passage } = wanted;
    if (!path.length) return;
    let current = true;
    api.layer(id, path).then(
      // What is shown stays until then: no empty page in between.
      (layer) =>
        current &&
        setShown((before) => ({
          path,
          layer,
          passage: same(before.path, path) ? before.passage : passage,
        })),
      // The page was told again: its blocks are others.
      () => {
        if (!current) return;
        setShown(PAGE);
        setWanted({ path: [], passage: null });
      },
    );
    return () => {
      current = false;
    };
  }, [id, wanted, moment]);
  // The conversation that explains a block shows it.
  const begun = explaining?.join("/");
  useEffect(() => {
    if (explaining?.length) setWanted({ path: explaining, passage: null });
  }, [begun]);

  const panel = useRef<HTMLElement>(null);
  // Some diagrams are far down: who asks for one large must see it.
  const [sought, setSought] = useState<string | null>(null);
  useEffect(() => {
    if (!wide || !sought) return;
    panel.current?.querySelector(`[data-part="${sought}"]`)?.scrollIntoView({ block: "start" });
    setSought(null);
  }, [wide, sought]);
  // Escape must work at once.
  const place = path.join("/");
  useEffect(() => {
    if (place) panel.current?.focus({ preventScroll: true });
    panel.current?.scrollTo({ top: 0 });
  }, [place]);
  // The button that asked for it goes, and what is said of it is at the top.
  const started = working ? props.explaining?.at : undefined;
  const seen = useRef(started);
  useEffect(() => {
    if (started !== undefined && started !== seen.current) {
      panel.current?.focus({ preventScroll: true });
      panel.current?.scrollTo({ top: 0 });
    }
    seen.current = started;
  }, [started]);
  const talk = (text: string) => {
    onWide(false);
    onTalk(text);
  };
  const inside = wide && explanation && layer ? layer : null;
  const about = inside ? path : [];
  const block = inside?.trail.at(-1);
  const known = inside ? inside.detail : explanation;
  const ask = () => onExplain(about, block?.title ?? "");
  /** Its agent ended without filling this page. */
  const failed =
    !!props.explaining &&
    !working &&
    read === moment &&
    same(props.explaining.path, about) &&
    (known?.at ?? 0) < props.explaining.at;
  const follow = () => {
    onWide(false);
    onFollow();
  };
  const again = (
    <button className={known ? "" : "primary"} disabled={!!explaining} title={explaining ? t.working : undefined} onClick={ask}>
      {block ? (known ? t.explainBlockAgain : t.explainBlock) : known ? t.understandAgain : t.understand}
    </button>
  );
  const cost = <p className="hint">{t.projectExplainNote(agentName(agent))}</p>;
  /** The same as in the conversation: it is the same agent, at work. */
  const atWork = explaining && same(explaining, about) && (
    <div className="at-work">
      <Now doing={doing} folders={others} since={since} />
      <p className="hint">{block ? t.blockExplaining : t.projectExplaining}</p>
      <button className="quiet" onClick={follow}>
        {t.projectFollow}
      </button>
    </div>
  );
  /** Who told it, and to have it told again. */
  const told = known && (
    <footer className="told-by">
      <div>
        <p className="hint">{t.projectBy(agentName(known.agent), known.at)}</p>
        {!atWork && cost}
      </div>
      {!atWork && again}
    </footer>
  );

  return (
    <aside
      ref={panel}
      className={`side project ${wide ? "wide" : ""}`}
      aria-label={t.project}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape" && inside && leave()) event.preventDefault();
      }}
    >
      <header>
        {inside ? (
          <nav className="trail" aria-label={t.project}>
            {[{ id: "", title }, ...inside.trail].map((step, index, all) =>
              index === all.length - 1 ? (
                <h2 key={index}>{step.title}</h2>
              ) : (
                <button
                  key={index}
                  className="quiet"
                  onClick={() => go(path.slice(0, index), { out: path[index] })}
                >
                  {step.title}
                </button>
              ),
            )}
          </nav>
        ) : (
          <h2>
            {name}{" "}
            {pulse?.version && <small>{pulse.version}</small>}
          </h2>
        )}
        {compare && !inside && (
          <button title={compare.done ? undefined : t.compareNote} onClick={compare.onCompare}>
            {compare.done ? t.compareSee : t.compareWith(compare.name)}
          </button>
        )}
        {explanation && !inside && (
          <button className="quiet" aria-label={t.projectExport} title={t.projectExport} disabled={exporting} onClick={() => void give()}>
            <Export />
          </button>
        )}
      </header>
      {exported && (
        <p className="hint" role="status">
          {t.exported(exported)}
        </p>
      )}
      {error && (
        <p className="notice failed" role="alert">
          {error}
        </p>
      )}
      {failed && (
        <p className="notice failed" role="alert">
          {t.projectStopped}{" "}
          <button className="quiet" onClick={follow}>
            {t.projectFollow}
          </button>
        </p>
      )}
      {!project && !error && <p className="hint">{t.projectReading}</p>}
      {project && inside && (
        <>
          <p className="purpose">{block?.text}</p>
          {inside.detail ? (
            <>
              {atWork}
              <Architecture
                key={`${place} ${inside.detail.at}`}
                project={inside}
                diagram={inside.detail.diagram}
                code={inside.detail.code}
                changes={changes}
                onTalk={talk}
                onEnter={(id, from) => go([...path, id], { from })}
                onAround={(id) => go(path.slice(0, -1), { out: path.at(-1), selected: id })}
                passage={shown.passage}
              />
              {told}
            </>
          ) : (
            <>
              {atWork || (
                <div className="invite">
                  {again}
                  {cost}
                </div>
              )}
              <Files
                project={inside}
                block={{ parts: inside.parts.map((part) => part.path) }}
                changes={changes}
              />
            </>
          )}
        </>
      )}
      {project && explanation && !inside && (
        <>
          {project.outdated && !explaining && <p className="hint outdated">{t.projectOutdated}</p>}
          <Facts project={project} pulse={pulse} />
          <p className="purpose">{explanation.purpose.text}</p>
          <Sources claim={explanation.purpose} />
          {atWork}
          <h3>{t.projectMade}</h3>
          {wide ? (
            <Architecture
              key={explanation.at}
              project={project}
              diagram={explanation.diagram}
              code={project.code}
              changes={changes}
              onTalk={talk}
              onEnter={(id, from) => go([id], { from })}
              passage={shown.passage}
            />
          ) : (
            <Picture diagram={explanation.diagram} onOpen={() => onWide(true)} />
          )}
          {(["example", "data"] as const).map((name) => {
            const diagram = explanation[name];
            return (
              diagram && (
                <section key={name} data-part={name}>
                  <h3>{name === "data" ? t.projectKeeps : t.projectWorks}</h3>
                  {wide ? (
                    <>
                      <p className="example">{diagram.title}</p>
                      <Explorer key={explanation.at} diagram={diagram} code={project[`${name}_code`]} wide onTalk={talk} />
                    </>
                  ) : (
                    <Picture
                      diagram={diagram}
                      onOpen={() => {
                        setSought(name);
                        onWide(true);
                      }}
                    />
                  )}
                </section>
              )
            );
          })}
          <h3>{t.projectStart}</h3>
          {explanation.start.length > 0 ? (
            <Start steps={explanation.start} onRun={onRun} />
          ) : (
            <p className="hint">{t.projectNoStart}</p>
          )}
          {told}
        </>
      )}
      {project && !explanation && (
        <>
          <Facts project={project} pulse={pulse} />
          {project.parts.length === 0 && <p className="purpose">{t.projectEmpty}</p>}
          {project.parts.length > 0 &&
            (atWork || (
              <div className="invite">
                <p>{t.projectWhy}</p>
                <ul>
                  {t.projectGets.map((text, index) => {
                    const Icon = GETS[index]!;
                    return (
                      <li key={text}>
                        <Icon />
                        {text}
                      </li>
                    );
                  })}
                </ul>
                {again}
                {cost}
              </div>
            ))}
        </>
      )}
    </aside>
  );
}

/** What it is made of, as the agent told it, with what SEMPER reads in the code. */
function Architecture(props: {
  project: Inside;
  diagram: Diagram;
  code: string[][];
  changes: Changed | null;
  onTalk: (text: string) => void;
  onEnter: (id: string, from?: DOMRect) => void;
  onAround?: (id: string) => void;
  passage: Passage | null;
}) {
  const { project, diagram, code, changes, onTalk, onEnter, onAround, passage } = props;
  const changed = useMemo(() => {
    const counts = changes ? blocksOf(diagram, changes) : new Map<string, number>();
    return new Map([...counts].map(([id, count]) => [id, t.filesChanged(count)]));
  }, [diagram, changes]);
  return (
    <Explorer
      diagram={diagram}
      code={code}
      wide
      deep={project.deep}
      onEnter={onEnter}
      onAround={onAround}
      passage={passage}
      changed={changed}
      more={(block) => (
        <>
          <Links project={project} diagram={diagram} block={block} />
          <Files key={block.id} project={project} block={block} changes={changes} />
        </>
      )}
      onTalk={onTalk}
    />
  );
}

/** The blocks it is linked to, each with the lines that prove it. */
function Links({ project, diagram, block }: { project: Inside; diagram: Diagram; block: Block }) {
  const blocks = new Map(diagram.blocks.map((item) => [item.id, item]));
  const side = (title: string, links: Diagram["links"], end: "from" | "to") =>
    links.length > 0 && (
      <>
        <p className="hint">{title}</p>
        <ul className="links">
          {links.map((link) => {
            const from = blocks.get(link.from)?.parts ?? [];
            const to = blocks.get(link.to)?.parts ?? [];
            const proofs = project.links
              .filter((item) => from.includes(item.from) && to.includes(item.to))
              .flatMap((item) => item.proofs);
            return (
              <li key={link[end]}>
                <strong>{blocks.get(link[end])?.title}</strong>
                {proofs.slice(0, 3).map((proof) => (
                  <Where key={`${proof.path}:${proof.line}`} source={proof} />
                ))}
                {proofs.length === 0 && <span className="hint">{t.linkTold}</span>}
              </li>
            );
          })}
        </ul>
      </>
    );
  return (
    <>
      {side(t.blockUses, diagram.links.filter(({ from }) => from === block.id), "to")}
      {side(t.blockUsedBy, diagram.links.filter(({ to }) => to === block.id), "from")}
    </>
  );
}

function Files(props: { project: Inside; block: Pick<Block, "parts">; changes: Changed | null }) {
  const { project, block, changes } = props;
  const openFile = useOpenFile();
  const others = useOtherFolders();
  const changed = new Set(changes?.files.map((file) => file.path));
  // What changed is what one comes for.
  const files = project.parts
    .filter((part) => block.parts?.includes(part.path))
    .flatMap((part) => part.files)
    .sort((a, b) => Number(changed.has(b)) - Number(changed.has(a)));
  if (files.length === 0) return null;
  return (
    <>
      <p className="hint">{t.blockFiles}</p>
      <ul className="files">
        {files.slice(0, SHOWN).map((file) => (
          <li key={file}>
            <button
              className={`where ${changed.has(file) ? "changed" : ""}`}
              onClick={() => openFile({ path: file })}
            >
              <FileIcon path={file} />
              {shorten(file, others)}
            </button>
          </li>
        ))}
      </ul>
      {files.length > SHOWN && <p className="hint">{t.andMore(files.length - SHOWN)}</p>}
    </>
  );
}

/** What is certain: SEMPER counted it. */
function Facts({ project, pulse }: { project: Project; pulse: Pulse | null }) {
  const { licence, languages, parts, truncated, readme } = project;
  const files = parts.reduce((total, part) => total + part.files.length, 0);
  const family = licence?.name?.split("-")[0] ?? "";
  return (
    <div className="counted">
      <Languages languages={languages} />
      <ul className="facts">
        <li>{t.projectFiles(files, truncated)}</li>
        {licence ? (
          <li title={t.licenceWhat[family] ?? t.licenceRead}>
            {t.licence} <Where source={{ path: licence.file, line: 1 }} name={licence.name ?? licence.file} />
          </li>
        ) : (
          <li title={t.licenceNoneNote}>{t.licenceNone}</li>
        )}
        {pulse?.last && <li>{t.pulse(pulse.month, t.ago(pulse.last))}</li>}
        {readme && !project.explanation && (
          <li>
            <Where source={{ path: readme, line: 1 }} name={readme} />
          </li>
        )}
      </ul>
    </div>
  );
}

/** Nothing that is not seen may be in what is run. */
const canRun = (command: string) => !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(command);

function Start({ steps, onRun }: { steps: Claim[]; onRun: Run | undefined }) {
  const [copied, setCopied] = useState<number | null>(null);
  const others = useOtherFolders();
  const copy = async (index: number, command: string) => {
    await navigator.clipboard.writeText(command);
    setCopied(index);
    setTimeout(() => setCopied((now) => (now === index ? null : now)), 2000);
  };
  return (
    <ol className="start">
      {steps.map((step, index) => (
        <li key={index}>
          <div>
            <p>{step.text}</p>
            {step.about && <code>{step.about}</code>}
            {step.about && step.folder && (
              <small>{t.startIn(shorten(`${step.folder}/`, others).slice(0, -1))}</small>
            )}
            <Sources claim={step} />
          </div>
          {step.about && (
            <footer>
              {onRun && canRun(step.about) && (
                <button className="quiet" title={t.runNote} onClick={() => onRun(step.about, step.folder)}>
                  <panelIcon.terminal />
                  {t.runIt}
                </button>
              )}
              <button
                className="quiet"
                title={copied === index ? t.copied : t.copy}
                aria-label={copied === index ? t.copied : t.copy}
                onClick={() => void copy(index, step.about)}
              >
                {copied === index ? t.copied : <Copy />}
              </button>
            </footer>
          )}
        </li>
      ))}
    </ol>
  );
}

function Sources({ claim }: { claim: Claim }) {
  return (
    <p className="sources">
      {claim.sources.map((source, index) => (
        <Where key={index} source={source} icon />
      ))}
    </p>
  );
}

/** Opens the lines that show it. */
export function Where(props: { source: Omit<Source, "end" | "stale"> & Partial<Source>; name?: string; icon?: boolean }) {
  const { source, name, icon } = props;
  const openFile = useOpenFile();
  const others = useOtherFolders();
  const lines = source.end && source.end > source.line ? `${source.line}-${source.end}` : source.line;
  return (
    <button
      className={`where ${source.stale ? "stale" : ""}`}
      title={source.stale ? t.staleNote : shorten(`${source.path}:${lines}`, others)}
      onClick={() => openFile({ path: source.path, line: source.line })}
    >
      {icon && <FileIcon path={source.path} />}
      {name ?? `${source.path.split("/").pop()}:${lines}`}
      {source.stale && <em>{t.stale}</em>}
    </button>
  );
}
