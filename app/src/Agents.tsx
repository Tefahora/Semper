/** The agents of the user, how to connect another one, and the page of each. */
import { useEffect, useState } from "react";
import { AgentList } from "./AgentList";
import { AgentPage, Command, commandOf, stateOf, written } from "./AgentPage";
import { UpdateButton } from "./AgentUpdates";
import { type AgentDraft, type AgentSheet, type AgentsPage, api, type OfferedAgent } from "./api";
import { Line } from "./Line";
import { useLogins } from "./logins";
import { Mark } from "./Mark";
import { OwnFile } from "./OwnFile";
import { BackTo } from "./Providers";
import { Row } from "./Rows";
import { type Secret, secretsOf } from "./Secrets";
import { agentBrand } from "./state";
import { t } from "./strings";
import { Switch } from "./Switch";
import { useUpdates } from "./updates";

/** An agent of the user, one to describe, or a list. */
type View = { id: string } | { sheet: AgentSheet } | "add" | "rules" | null;

/** One that Semper does not know. */
const UNKNOWN: AgentSheet = {
  id: "",
  base: null,
  name: "",
  brand: null,
  account: null,
  accounts: {},
  on: true,
  found: true,
  program: null,
  usual: "",
  args: [],
  variables: [],
  start: {},
  install: null,
  links: false,
  site: null,
  own_files: [],
};

export function Agents(props: {
  /** Opens on the list of those that can be added. */
  adding?: boolean | undefined;
  /** Changes each time an agent tells what it offers. */
  offers: number;
  onAgents: (agents: AgentSheet[]) => void;
  onError: (problem: string | null) => void;
}) {
  const { onAgents, onError } = props;
  const { offered } = useUpdates();
  const logins = useLogins();
  const [page, setPage] = useState<AgentsPage | null>(null);
  const [view, setView] = useState<View>(props.adding ? "add" : null);
  const attempt = async (work: Promise<AgentsPage>) => {
    try {
      const next = await work;
      setPage(next);
      onAgents(next.agents);
      onError(next.problems.map(t.agentProblem).join("\n") || null);
      return next;
    } catch (reason) {
      onError(t.agentProblem(String(reason)));
      return null;
    }
  };
  useEffect(() => void attempt(api.agents()), [props.offers]);
  if (!page) return null;

  const close = () => {
    onError(null);
    setView(null);
  };
  /** Its page opens: there is often something left to do, such as signing in. */
  const connect = async (base: string | null, draft: AgentDraft) => {
    const known = new Set(page.agents.map(({ id }) => id));
    const next = await attempt(api.saveAgent(null, base, draft));
    const added = next?.agents.find(({ id }) => !known.has(id));
    if (next) setView(added ? { id: added.id } : null);
  };
  const again = (sheet: AgentSheet, base: string) =>
    setView({ sheet: { ...sheet, id: "", base, name: `${sheet.name} 2`, variables: [] } });
  const choose = (one: OfferedAgent) => {
    const there = page.agents.find(({ base }) => base === one.id);
    // A second time is for another account, which its variables tell.
    if (there) return again(there, there.id);
    void connect(one.id, { name: one.name, program: null, args: one.args, variables: {}, start: {} });
  };

  if (view === "rules") return <OwnFile agent={null} path="AGENTS.md" onClose={close} onError={onError} />;
  if (view === "add") {
    return (
      <section className="skills agents">
        <BackTo name={t.addAgent} onBack={close} />
        <p className="hint">{t.addAgentNote}</p>
        <AgentList offered={page.offered} onChoose={choose}>
          <div className="actions">
            <button onClick={() => setView({ sheet: UNKNOWN })}>{t.otherAgent}</button>
          </div>
        </AgentList>
      </section>
    );
  }
  if (view && "sheet" in view) {
    const { sheet } = view;
    return <Describe sheet={sheet} onSave={(draft) => connect(sheet.base, draft)} onClose={close} />;
  }
  const seen = view && page.agents.find(({ id }) => id === view.id);
  if (seen) {
    return (
      <AgentPage
        key={seen.id}
        sheet={seen}
        settings={page.settings[seen.id] ?? []}
        onSave={async (draft) => !!(await attempt(api.saveAgent(seen.id, null, draft)))}
        onSwitch={(on) => void attempt(api.setAgent(seen.id, on))}
        onDelete={() => void attempt(api.removeAgent(seen.id)).then((next) => next && setView(null))}
        onDuplicate={() => again(seen, seen.id)}
        onChanged={() => void attempt(api.agents())}
        onClose={close}
        onError={onError}
      />
    );
  }
  return (
    <section className="skills agents">
      <div className="lead">
        <p className="hint">{t.agentsNote}</p>
        <button onClick={() => setView("add")}>{t.addAgent}</button>
      </div>
      <ul className="rows">
        {page.agents.map((sheet) => {
          const offer = offered.find(({ agent }) => agent === sheet.id);
          return (
            <Row
              key={sheet.id}
              icon={<Mark brand={agentBrand(sheet)} />}
              name={sheet.name}
              about={stateOf(sheet, logins[sheet.id]?.state === "signed_out")}
              failed={sheet.on && !sheet.found}
              onOpen={() => setView({ id: sheet.id })}
            >
              {offer && sheet.on && (
                <UpdateButton
                  agent={sheet}
                  offer={offer}
                  onError={(problem) => onError(t.agentProblem(problem))}
                />
              )}
              <Switch
                label={sheet.name}
                on={sheet.on}
                onChange={(on) => void attempt(api.setAgent(sheet.id, on))}
              />
            </Row>
          );
        })}
      </ul>
      <h3>{t.commonFile}</h3>
      <Line label="AGENTS.md" note={t.commonFileNote}>
        <button onClick={() => setView("rules")}>{t.edit}</button>
      </Line>
    </section>
  );
}

/** One that Semper does not know, or the same agent with another account: nothing can be guessed. */
function Describe(props: { sheet: AgentSheet; onSave: (draft: AgentDraft) => Promise<void>; onClose: () => void }) {
  const { sheet, onSave, onClose } = props;
  const [name, setName] = useState(sheet.name);
  const [program, setProgram] = useState(written(sheet));
  const [variables, setVariables] = useState<Secret[]>([]);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="connector agent"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        await onSave({ name, ...commandOf(sheet, program), variables: secretsOf(variables), start: sheet.start });
        setBusy(false);
      }}
    >
      <BackTo name={sheet.base ? t.otherAccount : t.otherAgent} onBack={onClose} />
      <label>
        {t.agentName}
        <input autoFocus value={name} maxLength={40} spellCheck={false} onChange={(event) => setName(event.target.value)} />
      </label>
      <Command sheet={sheet} program={program} onProgram={setProgram} variables={variables} onVariables={setVariables} />
      <div className="actions">
        <button type="button" onClick={onClose}>
          {t.cancel}
        </button>
        <button className="primary" disabled={busy || !name.trim() || (!sheet.usual && !program.trim())}>
          {t.connectAgent}
        </button>
      </div>
    </form>
  );
}
