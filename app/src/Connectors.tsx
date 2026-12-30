import { useEffect, useState } from "react";
import { type Agent, api, type Connector, type ConnectorDraft, type FoundConnector, type OfferedTool } from "./api";
import { guess, line, reach, settings, slug } from "./connect";
import { InAgents } from "./InAgents";
import { Offers } from "./Offers";
import { holds, KeptRows, RowTools } from "./Rows";
import { type Secret, Secrets, secretsOf } from "./Secrets";
import { t } from "./strings";

interface Form {
  /** Already kept: its name stays. */
  known: boolean;
  name: string;
  /** Until the user writes a name, it follows the server. */
  named: boolean;
  text: string;
  secrets: Secret[];
  /** The user signed in to its service. */
  account: boolean;
}

const NEW: Form = { known: false, name: "", named: false, text: "", secrets: [], account: false };

const draftOf = (form: Form): ConnectorDraft => ({
  name: form.name,
  reach: reach(form.text),
  secrets: secretsOf(form.secrets),
  account: form.account,
});

const formOf = (draft: ConnectorDraft): Form => ({
  known: false,
  name: draft.name,
  named: true,
  text: line(draft.reach),
  secrets: Object.entries(draft.secrets).map(([name, value]) => ({ name, value })),
  account: false,
});

/** MCP servers of the user, that every agent gets. */
export function Connectors(props: {
  agents: Pick<Agent, "name" | "brand">[];
  onError: (problem: string | null) => void;
}) {
  const { agents, onError } = props;
  const [connectors, setConnectors] = useState<Connector[] | null>(null);
  const [inAgents, setInAgents] = useState<FoundConnector[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [words, setWords] = useState("");
  const refresh = async () => {
    try {
      setConnectors(await api.connectors());
      setInAgents(await api.foundConnectors());
    } catch (reason) {
      onError(t.connectorProblem(String(reason)));
    }
  };
  useEffect(() => void refresh(), []);
  const attempt = async (work: Promise<unknown>) => {
    try {
      await work;
      onError(null);
      return true;
    } catch (reason) {
      onError(t.connectorProblem(String(reason)));
      return false;
    } finally {
      await refresh();
    }
  };
  /** Off until it works: one that does not answer can keep an agent waiting. */
  const adopt = async (item: FoundConnector): Promise<string | null> => {
    try {
      await api.addFoundConnector(item);
    } catch (reason) {
      return `${item.name}: ${t.connectorProblem(String(reason))}`;
    }
    try {
      await api.setConnector(item.name, false);
      const secrets = Object.fromEntries(item.secrets.map((name) => [name, null]));
      await api.tryConnector({ name: item.name, reach: item.reach, secrets });
      await api.setConnector(item.name, true);
      return null;
    } catch (reason) {
      return `${item.name}: ${t.savedOff(t.connectorProblem(String(reason)))}`;
    }
  };
  const close = () => {
    onError(null);
    setForm(null);
  };

  const about = (item: Connector) => `${line(item.reach)}${item.account ? ` (${t.signedIn})` : ""}`;
  const kept = connectors?.filter((item) => holds(words, item.name)) ?? [];
  const mine = new Set(connectors?.map((item) => line(item.reach)));
  const open = (item: Connector) =>
    setForm({
      known: true,
      name: item.name,
      named: true,
      text: line(item.reach),
      secrets: item.secrets.map((name) => ({ name, value: null })),
      account: item.account,
    });
  return (
    <section className="skills">
      <p className="hint">{t.connectorsNote}</p>
      {!form && (
        <RowTools label={t.offersSearch} words={words} onWords={setWords} search>
          <button onClick={() => setForm(NEW)}>{t.addConnector}</button>
        </RowTools>
      )}
      {form && (
        <Editor
          key={form.known ? form.name : ""}
          first={form}
          onSave={async (draft, known, trouble) => {
            if (!(await attempt(api.saveConnector(draft, known)))) return;
            // One that does not answer can keep an agent waiting.
            if (trouble && !(await attempt(api.setConnector(draft.name, false)))) return;
            setForm(null);
            if (trouble) onError(t.savedOff(trouble));
          }}
          onDelete={async (name) => {
            if (await attempt(api.deleteConnector(name))) close();
          }}
          onChanged={refresh}
          onClose={close}
        />
      )}
      {!form && connectors?.length === 0 && !words.trim() && <p className="hint">{t.noConnectors}</p>}
      {!form && (
        <KeptRows
          kind="tools"
          items={kept.map((item) => ({ name: item.name, about: about(item), on: item.on }))}
          onOpen={(name) => open(kept.find((item) => item.name === name)!)}
          onSwitch={(name, on) => void attempt(api.setConnector(name, on))}
        />
      )}
      {!form && (
        <InAgents
          kind="tools"
          agents={agents}
          words={words}
          items={inAgents}
          about={(item) => line(item.reach)}
          named
          onAdd={async (added) => {
            const problems: string[] = [];
            for (const item of added) {
              const problem = await adopt(item);
              if (problem) problems.push(problem);
            }
            await refresh();
            onError(problems.length > 0 ? problems.join("\n") : null);
          }}
        />
      )}
      <Offers
        hidden={form !== null}
        words={words}
        has={(way) => mine.has(line(way.reach))}
        onChoose={(offer, way) => {
          const secrets = way.secrets.map(([name, value]) => ({ name, value }));
          const name = slug(offer.title.replace(/\b(mcp|server)\b/gi, " ")) || guess(way.reach);
          setForm({ ...NEW, name, text: line(way.reach), secrets });
        }}
      />
    </section>
  );
}

function Editor(props: {
  first: Form;
  /** `trouble`: why it does not work, if so. */
  onSave: (draft: ConnectorDraft, known: boolean, trouble: string | null) => Promise<void>;
  onDelete: (name: string) => Promise<void>;
  /** What is kept is not the same any more, and the form stays. */
  onChanged: () => Promise<void>;
  onClose: () => void;
}) {
  const { first, onSave, onDelete, onChanged, onClose } = props;
  const [form, setForm] = useState(first);
  const [deleting, setDeleting] = useState(false);
  /** Of the last trial: true while it runs. */
  const [trial, setTrial] = useState<true | string | OfferedTool[] | null>(null);
  const change = (next: Partial<Form>) => {
    // The account is only for its address.
    const account = next.text === undefined && form.account;
    setForm({ ...form, account, ...next });
    setTrial(null);
  };
  const write = (text: string) => {
    const found = form.known ? null : settings(text);
    if (found) {
      setForm(formOf(found[0]!));
      setTrial(found.length > 1 ? t.oneAtATime(found.map(({ name }) => name)) : null);
      return;
    }
    change({ text, name: form.named ? form.name : guess(reach(text)) });
  };
  const remote = reach(form.text).type === "address";
  const complete = form.name !== "" && form.text.trim() !== "";
  const [signing, setSigning] = useState(false);
  useEffect(() => () => void api.stopSignIn(), []);
  /** Kept first, and off until it works: the account needs a place. */
  const signIn = async () => {
    setSigning(true);
    setTrial(null);
    try {
      await api.saveConnector(draftOf(form), form.known);
      if (!form.known) await api.setConnector(form.name, false);
      const secrets = form.secrets.map((item) => ({ ...item, value: null }));
      const kept = { ...form, known: true, secrets };
      setForm(kept);
      await api.signInConnector(form.name, { done: t.signInDone, failed: t.signInFailed });
      const signed = { ...kept, account: true };
      setForm(signed);
      if ((await tryIt(signed)) === null) await api.setConnector(form.name, true);
    } catch (reason) {
      const problem = String(reason);
      setTrial(problem === "sign_in_stopped" ? null : t.connectorProblem(problem));
    } finally {
      setSigning(false);
      await onChanged();
    }
  };
  const signOut = async () => {
    try {
      await api.signOutConnector(form.name);
      change({ account: false });
      await onChanged();
    } catch (reason) {
      setTrial(t.connectorProblem(String(reason)));
    }
  };
  const busy = trial === true || signing;
  const tryIt = async (tried = form) => {
    setTrial(true);
    try {
      setTrial(await api.tryConnector(draftOf(tried)));
      return null;
    } catch (reason) {
      const trouble = t.connectorProblem(String(reason));
      setTrial(trouble);
      return trouble;
    }
  };

  return (
    <form
      className="connector"
      onSubmit={async (event) => {
        event.preventDefault();
        const trouble = Array.isArray(trial) ? null : await tryIt();
        await onSave(draftOf(form), form.known, trouble);
      }}
    >
      <label>
        {t.connectorReach}
        <textarea
          autoFocus
          rows={2}
          value={form.text}
          placeholder={t.connectorReachExample}
          spellCheck={false}
          onChange={(event) => write(event.target.value)}
        />
      </label>
      <p className="hint">{t.connectorReachNote}</p>
      <label>
        {t.connectorName}
        <input
          value={form.name}
          disabled={form.known}
          maxLength={30}
          spellCheck={false}
          onChange={(event) => change({ name: event.target.value.toLowerCase(), named: true })}
          onBlur={() => form.known || change({ name: slug(form.name) })}
        />
      </label>
      {remote && (
        <fieldset>
          <legend>{t.account}</legend>
          <div className="account">
            <span className="hint">
              {signing ? t.signingIn : form.account ? t.signedInNote : t.signInNote}
            </span>
            {signing ? (
              <button type="button" onClick={() => void api.stopSignIn()}>
                {t.stopSignIn}
              </button>
            ) : form.account ? (
              <button type="button" onClick={() => void signOut()}>
                {t.signOut}
              </button>
            ) : (
              <button type="button" disabled={!complete || busy} onClick={() => void signIn()}>
                {t.signIn}
              </button>
            )}
          </div>
        </fieldset>
      )}
      <Secrets
        title={remote ? t.connectorHeaders : t.connectorVariables}
        note={t.secretsNote}
        secrets={form.secrets}
        example={remote ? ["Authorization", "Bearer …"] : ["API_KEY", t.secretValue]}
        onChange={(secrets) => change({ secrets })}
      />

      <div role="status">
        {trial === true && <p className="hint">{t.trying}</p>}
        {typeof trial === "string" && <p className="notice failed">{trial}</p>}
        {Array.isArray(trial) && (
          <details open>
            <summary>{t.toolsFound(trial.length)}</summary>
            <ul>
              {trial.map((tool) => (
                <li key={tool.name}>
                  <strong>{tool.name}</strong>
                  <span className="hint">{tool.description}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <div className="actions">
        {form.known && (
          <button
            type="button"
            className={deleting ? "danger" : "quiet"}
            onClick={() => (deleting ? void onDelete(form.name) : setDeleting(true))}
          >
            {deleting ? t.deleteSkillConfirm : t.deleteSkill}
          </button>
        )}
        <button type="button" onClick={onClose}>
          {t.cancel}
        </button>
        <button type="button" disabled={!complete || busy} onClick={() => void tryIt()}>
          {t.tryConnector}
        </button>
        <button className="primary" disabled={!complete || busy}>
          {t.save}
        </button>
      </div>
    </form>
  );
}
