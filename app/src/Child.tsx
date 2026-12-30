import { useEffect, useMemo, useState } from "react";
import { api, type Child, type ChildDraft, type Conversation, type Permission } from "./api";
import { Child as ChildIcon, Chevron, Talk } from "./icons";
import { useKept } from "./kept";
import { Markdown } from "./Markdown";
import { type Choice, lastModel, type Models, ModelSelect } from "./ModelSelect";
import { shortcut } from "./shortcuts";
import { IDLE, inUse, isAsking, isWorking, NO_SETUP, projectOf, type State } from "./state";
import { t } from "./strings";
import { Switch } from "./Switch";

const LONGEST_TITLE = 120;
const LONGEST_BRIEF = 20_000;

/** A conversation that the agent wants to open. The user may change it first. */
export function OpenChild(props: {
  permission: Permission & { child: ChildDraft };
  /** How many other decisions wait. */
  more: number;
  conversation: Conversation;
  state: State;
  /** Rejects when it could not be opened. */
  onOpen: (draft: ChildDraft, settings: Record<string, string>) => Promise<unknown>;
  onRefuse: () => void;
}) {
  const { permission, more, conversation, state, onOpen, onRefuse } = props;
  const [draft, setDraft] = useKept(JSON.stringify(permission), permission.child);
  const [models, setModels] = useState<Models>({});
  const own = (state.setup[conversation.id] ?? NO_SETUP).settings.find(({ category }) => category === "model");
  /** The same model as here, or the last one used with another agent. */
  const usual = (agent: string, known: Models) => lastModel(agent, agent === conversation.agent ? own : known[agent]);
  const [choice, setChoice] = useState<Choice>(() => usual(draft.agent, {}));
  /** Null until it is known whether a copy can be made. */
  const [git, setGit] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const project = projectOf(conversation);
  useEffect(() => {
    api.models().then((known) => {
      setModels(known);
      setChoice((now) => (Object.keys(now.settings).length > 0 ? now : usual(now.agent, known)));
    }, console.warn);
    api.branches(project).then(
      ({ current }) => setGit(current !== null),
      () => setGit(false),
    );
  }, []);
  // The work done in a copy is only there.
  const always = conversation.copy !== null;
  const apart = always || (draft.apart && git !== false);
  const ready = draft.title.trim() !== "" && draft.brief.trim() !== "" && git !== null && !busy;
  const open = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await onOpen({ ...draft, agent: choice.agent, apart }, choice.settings);
    } catch (reason) {
      setProblem(String(reason));
      setBusy(false);
    }
  };
  return (
    <section className="decision" aria-label={t.childTitle} role="alert">
      <header>
        <ChildIcon />
        <strong>{t.childTitle}</strong>
        {more > 0 && <span>{t.permissionMore(more)}</span>}
      </header>
      <div className="request">
        <div className="note child-draft">
          <input
            aria-label={t.childName}
            placeholder={t.childName}
            value={draft.title}
            maxLength={LONGEST_TITLE}
            disabled={busy}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          />
          <textarea
            aria-label={t.childBrief}
            placeholder={t.childBrief}
            value={draft.brief}
            maxLength={LONGEST_BRIEF}
            disabled={busy}
            onChange={(event) => setDraft({ ...draft, brief: event.target.value })}
          />
          <div className="child-how">
            <ModelSelect
              agents={inUse(state.overview?.agents)}
              models={models}
              value={choice}
              conversations={state.conversations}
              onChange={setChoice}
            />
            {git && !always && (
              <span>
                <Switch label={t.inCopy} on={apart} onChange={(on) => setDraft({ ...draft, apart: on })} />
                {t.inCopy}
              </span>
            )}
          </div>
        </div>
        <p className="hint">{t.childNote(apart)}</p>
        {permission.child.apart && git === false && !always && <p className="hint">{t.noGitNote}</p>}
        {problem && (
          <p className="notice failed" role="alert">
            {problem}
          </p>
        )}
      </div>
      <footer>
        <button className="primary" title={shortcut("allow")} data-answer="allow" disabled={!ready} onClick={() => void open()}>
          {t.childOpen}
        </button>
        <button title={shortcut("reject")} data-answer="reject" disabled={busy} onClick={onRefuse}>
          {t.childHere}
        </button>
        {busy && (
          <span role="status">
            <span className="spinner" />
            {apart ? t.apartMaking : t.starting}
          </span>
        )}
      </footer>
    </section>
  );
}

function read(text: string): Child | null {
  try {
    return JSON.parse(text) as Child;
  } catch {
    return null;
  }
}

/** In the conversation it was opened from, or whose agent wrote to it: what was sent, or what came out of it. */
export function ChildCard(props: { text: string; state: State; onOpen: (id: number) => void }) {
  const { text, state, onOpen } = props;
  const child = useMemo(() => read(text), [text]);
  if (!child) return null;
  const { conversation: id, report, sent } = child;
  const item = state.conversations.find((other) => other.id === id);
  const title = item?.title || child.title;
  const open = item && (
    <button className="quiet open" onClick={() => onOpen(id)}>
      {t.diagramOpen}
    </button>
  );
  // One that was not opened from here is only another conversation.
  const Icon = item && !item.child ? Talk : ChildIcon;
  if (sent !== undefined) {
    return (
      <details className="child-card">
        <summary>
          <Talk />
          <span className="words">
            <strong>{title}</strong>
            <small>{item ? t.letterSent : t.childGone}</small>
          </span>
          <Chevron />
        </summary>
        <div className="report">
          <Markdown text={sent} />
          {open}
        </div>
      </details>
    );
  }
  if (report) {
    return (
      <details className="child-card">
        <summary>
          <Icon />
          <span className="words">
            <strong>{title}</strong>
            <small>{report.ended ? t.childCut : t.childReport}</small>
          </span>
          <Chevron />
        </summary>
        <div className="report">
          {report.text ? <Markdown text={report.text} /> : <p className="hint">{t.childSilent}</p>}
          {open}
        </div>
      </details>
    );
  }
  const status = state.status[id] ?? IDLE;
  const now = !item ? t.childGone : isAsking(status) ? t.signal.asking : isWorking(status) ? t.working : t.childOpened;
  return (
    <div className="child-card">
      <ChildIcon />
      <span className="words">
        <strong>{title}</strong>
        <small className={item && isAsking(status) ? "asking" : undefined}>{now}</small>
      </span>
      {open}
    </div>
  );
}
