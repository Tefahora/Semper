import { Pair } from "./Mark";
import { useEffect, useState, type ReactNode, type RefObject } from "react";
import { type AgentSheet, api, type Beginning, type ChosenAgent, type Conversation, type Outcome, type Outgoing, type Setup } from "./api";
import { Apart } from "./Apart";
import { Composer, type Quote } from "./Composer";
import { draftOf, HOME } from "./drafts";
import { Flower } from "./Flower";
import { Folders, useFolders } from "./Folders";
import { noticeText } from "./notice";
import { Apart as ApartIcon, NewFolder, Plus, Project, Talk, Understand } from "./icons";
import { wants } from "./Sidebar";
import { Welcome } from "./Welcome";
import { AgentPicker, Chooser, Place, Settings } from "./Settings";
import {
  agentBrand,
  baseName,
  byFolder,
  IDLE,
  inUse,
  usualAgent,
  isAsking,
  couldNotGoOn,
  isWorking,
  shorten,
  NO_PROJECT,
  NO_SETUP,
  projectOf,
  type State,
  summary,
  worthShowing,
  pathTo,
} from "./state";
import { say } from "./doing";
import { recentOf } from "./recent";
import { t } from "./strings";
import { ProjectName, useClock } from "./ProjectName";


interface Picked {
  folder: string | null;
  agent: string | null;
  apart: boolean;
  from: string | null;
  settings: Record<string, string>;
}
const NOTHING: Picked = { folder: null, agent: null, apart: false, from: null, settings: {} };

/** Beyond, one button shows the rest. */
const TO_READ = 6;

/** Where to write at once, and where everything stands, whatever the project and the agent. */
export function Home(props: {
  state: State;
  /** The project to write to, `NO_PROJECT`, or null for what was used last. */
  chosen: string | null;
  onChoose: (project: string) => void;
  quote: RefObject<Quote>;
  onError: (error: string | null) => void;
  onSelect: (id: number) => void;
  /** These have nothing left to read. */
  onRead: (ids: number[]) => void;
  /** Rejects when it could not begin: what the user wrote then comes back. */
  onBegin: (beginning: Beginning, message: Outgoing) => Promise<void>;
  /** The user is writing: its agent can start. */
  onReady: (beginning: Beginning) => void;
  /** Asks which project to add. */
  onAdd: () => void;
  onPick: () => void;
  /** They were looked for again. */
  onAgents: (agents: AgentSheet[]) => void;
  /** The page of the agents. */
  onSettings: () => void;
  /** The list of those that can be added. */
  onAddAgent: () => void;
  onAdded: (folder: string) => void;
  /** Shows the page of its project. */
  onUnderstand: (conversation: Conversation) => void;
  /** The agent picked here, for what begins outside this page. */
  onAgent: (chosen: ChosenAgent) => void;
  onAddFolder: (project: string) => void;
  onRemoveFolder: (project: string, folder: string) => void;
}) {
  const { state, onSelect } = props;
  useClock(30_000);
  const agents = inUse(state.overview?.agents);
  const all = worthShowing(state.conversations).filter((item) => !item.archived);
  const talks = all.filter((item) => !item.aside);
  const places = byFolder(talks);
  const projects = places.filter(([item]) => !item!.loose);
  const [picked, setPicked] = useState<Picked>(NOTHING);
  const [starting, setStarting] = useState(false);
  const [whole, setWhole] = useState(false);

  const chosen = props.chosen?.toLowerCase();
  const found = projects.find(([item]) => projectOf(item!).toLowerCase() === chosen);
  const loose = !found && (chosen === NO_PROJECT || !!places[0]?.[0]!.loose);
  const project = loose ? undefined : (found ?? projects[0]);
  const folder = loose ? NO_PROJECT : project ? projectOf(project[0]!) : null;
  const folders = useFolders(folder, state.conversations);
  /** What was picked for a project says nothing of another. */
  const here = picked.folder === folder ? picked : NOTHING;
  // The user may have removed it since, or turned it off.
  const gone = here.agent !== null && !agents.some(({ id }) => id === here.agent);
  const { agent, apart, from, settings } = gone ? { ...here, agent: null, settings: {} } : here;
  const pick = (change: Partial<Picked>) => setPicked({ agent, apart, from, settings, folder, ...change });
  const usual = agents.find(({ id }) => id === (project ?? places.find(([item]) => item!.loose))?.[0]!.agent) ?? usualAgent(state);
  const chosenAgent = agent ?? usual?.id ?? "";

  const [offered, setOffered] = useState<Setup & { agent: string }>({ ...NO_SETUP, agent: "" });
  useEffect(() => {
    if (!chosenAgent) return;
    let current = true;
    api
      .beginning(chosenAgent)
      .then((setup) => current && setOffered({ ...setup, agent: chosenAgent }), console.warn);
    return () => {
      current = false;
    };
    // What was last used, by any conversation.
  }, [chosenAgent, state.conversations, state.offers]);
  const setup = offered.agent === chosenAgent ? offered : NO_SETUP;
  const signature = JSON.stringify(settings);
  useEffect(() => {
    if (chosenAgent) props.onAgent({ agent: chosenAgent, settings });
  }, [chosenAgent, signature]);

  const [writing, setWriting] = useState(!!draftOf(HOME)?.text);
  useEffect(() => {
    if (writing && folder && chosenAgent && !apart) props.onReady({ folder, agent: chosenAgent, apart, from, settings });
  }, [writing, folder, chosenAgent, apart, signature]);

  // Until it is known what there is, showing the welcome would be wrong.
  if (!state.overview) return null;
  if (folder === null || !agents.length) {
    return (
      <Welcome
        known={agents.length > 0}
        onFolder={props.onPick}
        onAdded={props.onAdded}
        onLoose={() => props.onChoose(NO_PROJECT)}
        onAgents={props.onAgents}
        onSettings={props.onSettings}
        onError={props.onError}
      />
    );
  }

  /** Knows the files of the project. */
  const known = project && (project.find((item) => !item.copy) ?? project[0]!);

  const now = (item: Conversation) => state.status[item.id] ?? IDLE;
  const asking = all.filter((item) => isAsking(now(item)));
  const working = all.filter((item) => isWorking(now(item)) && !asking.includes(item));
  const unread = all.filter((item) => state.unread.includes(item.id) && !asking.includes(item) && !working.includes(item));
  const news = [...asking, ...working, ...unread];
  const others = talks.filter((item) => !item.child && !news.includes(item));
  const shown = whole ? unread : unread.slice(0, TO_READ);
  const said = [
    asking.length > 0 && t.homeWaits(asking.length),
    working.length > 0 && t.homeWorks(working.length),
    unread.length > 0 && t.homeToRead(unread.length),
  ].filter((part) => part !== false);
  const row = (item: Conversation) => ({ item, pair: <Pair state={state} item={item} />, onClick: () => onSelect(item.id) });
  const lasting = ({ id, updatedAt }: Conversation) => Date.now() - (state.work[id]?.since ?? updatedAt);

  return (
    <>
      <section className="begin">
        <Flower mood={asking.length > 0 ? "wait" : working.length > 0 ? "work" : "calm"} />
        <h1>{t.homeTitle}</h1>
        <p className="sum">
          {said.length > 0
            ? new Intl.ListFormat(document.documentElement.lang, { type: "unit" }).format(said)
            : talks.length > 0 && t.homeCalm}
        </p>
        <Composer
          id={known?.id ?? null}
          place={HOME}
          onDraft={(draft) => setWriting(draft.text !== "")}
          status={IDLE}
          commands={setup.commands}
          onError={props.onError}
          quote={props.quote}
          onStop={async () => {}}
          folder={folder}
          folders={folders}
          onAddFolder={loose ? undefined : () => props.onAddFolder(folder)}
          onSend={async (message) => {
            setStarting(true);
            try {
              await props.onBegin({ folder, agent: chosenAgent, apart, from, settings }, message);
              setPicked(NOTHING);
            } finally {
              setStarting(false);
            }
          }}
        >
          <Place>
            <Chooser
              name="project"
              icon={loose ? <Talk /> : <Project />}
              label={t.projectChoice}
              current={folder}
              options={[
                { value: NO_PROJECT, label: t.noProject, description: t.noProjectNote },
                ...projects.map(([item]) => ({
                  value: projectOf(item!),
                  label: baseName(projectOf(item!)),
                  description: pathTo(projectOf(item!)),
                })),
              ]}
              onChange={props.onChoose}
              more={folders.length > 0 && <small title={t.folderCount(folders.length + 1)}>+{folders.length}</small>}
              end={(close) => (
                <>
                  {folders.length > 0 && (
                    <>
                      <p>{t.foldersWith(baseName(folder))}</p>
                      <Folders folders={folders} onRemove={(other) => props.onRemoveFolder(folder, other)} />
                    </>
                  )}
                  {!loose && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          close();
                          props.onAddFolder(folder);
                        }}
                      >
                        <NewFolder />
                        {t.addFolderTo(baseName(folder))}
                      </button>
                      <hr />
                    </>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      close();
                      props.onAdd();
                    }}
                  >
                    <Plus />
                    {t.addProject}
                  </button>
                  {known && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        close();
                        props.onUnderstand(known);
                      }}
                    >
                      <Understand />
                      {t.understandNamed(baseName(folder))}
                    </button>
                  )}
                </>
              )}
            />
            {!loose && (
              <Apart
                key={folder}
                project={folder}
                folders={folders}
                apart={apart}
                from={from}
                onChange={(apart, from) => pick({ apart, from })}
                onError={props.onError}
              />
            )}
            {starting && (
              <span role="status">
                <span className="spinner" />
                {apart ? t.apartMaking : t.starting}
              </span>
            )}
            <Settings
              brand={agentBrand(agents.find(({ id }) => id === chosenAgent))}
              recent={recentOf(state.conversations, chosenAgent)}
              settings={setup.settings.map((setting) => ({ ...setting, value: settings[setting.id] ?? setting.value }))}
              onSet={(setting, value) => pick({ settings: { ...settings, [setting]: value } })}
              agent={
                <AgentPicker
                  agents={agents}
                  current={chosenAgent}
                  onChange={(next) => pick({ agent: next, settings: {} })}
                  onAdd={props.onAddAgent}
                />
              }
            />
          </Place>
        </Composer>
      </section>

      {news.length > 0 && (
        <section className="news-list">
          <header>
            <h2>{t.homeNow}</h2>
            {unread.length > 0 && (
              <button className="quiet" onClick={() => props.onRead(unread.map(({ id }) => id))}>
                {t.markAllRead}
              </button>
            )}
          </header>
          {asking.map((item) => (
            <News key={item.id} {...row(item)} kind="asking" time={lasting(item)} text={wants(state, item)} />
          ))}
          {working.map((item) => {
            const doing = state.work[item.id]?.doing;
            const tasks = state.progress[item.id]?.tasks ?? [];
            const done = tasks.filter(({ status }) => status === "completed").length;
            return (
              <News
                key={item.id}
                {...row(item)}
                kind="running"
                time={lasting(item)}
                text={doing ? shorten(say(doing), [item.folder, ...item.folders]) : t.working}
              >
                {done < tasks.length && (
                  <span className="steps-done">
                    <progress max={tasks.length} value={done} />
                    {t.stepsDone(done, tasks.length)}
                  </span>
                )}
              </News>
            );
          })}
          {shown.map((item) => (
            <Unread key={item.id} {...row(item)} ends={state.ends[item.id]} />
          ))}
          {shown.length < unread.length && (
            <button className="quiet more" onClick={() => setWhole(true)}>
              {t.showMore(unread.length - shown.length)}
            </button>
          )}
        </section>
      )}

      {others.length > 0 && (
        <section className="news-list">
          <header>
            <h2>{t.homeProjects}</h2>
          </header>
          {others.slice(0, news.length > 0 ? 3 : 5).map((item) => {
            const words = summary(draftOf(item.id)?.text ?? "");
            return <News key={item.id} {...row(item)} time={Date.now() - item.updatedAt} text={words && t.draftOf(words)} />;
          })}
        </section>
      )}
    </>
  );
}

/** One conversation: what is read is what a click opens. */
function News(props: {
  item: Conversation;
  /** Who works in it. */
  pair: ReactNode;
  kind?: "asking" | "running" | "unread";
  time: number;
  /** What there is to know of it, in one line. */
  text: string;
  failed?: boolean;
  onClick: () => void;
  children?: ReactNode;
}) {
  const { item, pair, kind, time, text, failed, onClick, children } = props;
  return (
    <button className={`news-item ${kind ?? ""}`} onClick={onClick}>
      <span className="sign">
        {item.aside ? <ApartIcon /> : pair}
      </span>
      <span className="lines">
        <strong>{item.title || t.newConversation}</strong>
        {text && <span className={failed ? "text failed" : "text"}>{text}</span>}
      </span>
      {children}
      <span className="of">{item.loose ? <small>{t.noProject}</small> : <ProjectName folder={projectOf(item)} />}</span>
      {kind && <i className={kind} role="img" aria-label={t.signal[kind]} title={t.signal[kind]} />}
      <time>{t.short(time)}</time>
    </button>
  );
}

const NO_OUTCOME: Outcome = { said: "", at: null, halt: null, files: 0, added: 0, removed: 0 };

/** How the last answer ended: what the agent said, or why it stopped, and what changed meanwhile. */
function Unread({ ends, ...row }: { item: Conversation; pair: ReactNode; onClick: () => void; ends: number | undefined }) {
  const { id, updatedAt } = row.item;
  const [{ said, at, halt, files, added, removed }, setOutcome] = useState(NO_OUTCOME);
  useEffect(() => {
    let current = true;
    api.outcome(id).then((outcome) => current && setOutcome(outcome), console.warn);
    return () => {
      current = false;
    };
  }, [id, updatedAt, ends]);
  return (
    <News
      {...row}
      kind="unread"
      time={Date.now() - (at ?? updatedAt)}
      text={halt ? noticeText(...halt) : summary(said)}
      failed={!!halt && couldNotGoOn({ seq: 0, kind: "notice", code: halt[0], text: halt[1] })}
    >
      {files > 0 && (
        <span className="counts">
          {t.fileCount(files)}
          {added + removed > 0 && (
            <>
              <ins>+{added}</ins>
              <del>−{removed}</del>
            </>
          )}
        </span>
      )}
    </News>
  );
}
