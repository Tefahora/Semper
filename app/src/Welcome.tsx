/** The first screen: what Semper is, the agents to connect, and where to begin. It goes with the first conversation. No agent is
 *  connected before the user asks for it. Later, without any conversation, only where to begin: an agent is added elsewhere. */
import { openUrl } from "@tauri-apps/plugin-opener";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { AddProject } from "./AddProject";
import { AgentList, presence } from "./AgentList";
import { type AgentSheet, type AgentsPage, api, type OfferedAgent } from "./api";
import { Flower } from "./Flower";
import { learnLogins, useLogins } from "./logins";
import { Mark } from "./Mark";
import { agentBrand } from "./state";
import { useSignIn } from "./SignIn";
import { t } from "./strings";

const InstallTerminal = lazy(() => import("./InstallTerminal"));

const NODE = { name: "Node.js", install: "winget install OpenJS.NodeJS.LTS", site: "https://nodejs.org" };
/** How often the programs of this computer are looked for, until there is an agent. */
const LOOK = 2000;

/** A command that the user asked to run. Each one has its own terminal: an older one does not know the programs that came since. */
export type Given = { text: string } | { agent: string; way: string };
/** It stays when the user goes to another page and comes back. */
let last: Given | null = null;

/** An agent that is there. `fresh`: something was just installed. */
function Ready(props: { agent: AgentSheet; fresh: boolean; onError: (problem: string | null) => void }) {
  const { agent, fresh, onError } = props;
  const { login, ways, below, said } = useSignIn(agent.id, onError);
  const out = login?.state === "signed_out";
  // One that does not say whether it has an account: a new one has none.
  const maybe = fresh && login?.state === "unknown" && login.ways.length > 0;
  return (
    <li>
      <Mark brand={agentBrand(agent)} />
      <span className="lines">
        <strong>{agent.name}</strong>
        {out || !login ? <span role="status">{said}</span> : maybe && <span>{t.signInOnce}</span>}
      </span>
      {out || maybe || !login ? ways : <span>{t.agentReady}</span>}
      {below}
    </li>
  );
}

export function Welcome(props: {
  /** The user already has an agent. */
  known: boolean;
  onFolder: () => void;
  onAdded: (folder: string) => void;
  onLoose: () => void;
  onAgents: (agents: AgentSheet[]) => void;
  /** To say where an agent is. */
  onSettings: () => void;
  onError: (problem: string | null) => void;
}) {
  const { onFolder, onAdded, onLoose, onAgents, onSettings, onError } = props;
  const [page, setPage] = useState<AgentsPage | null>(null);
  const [given, setGiven] = useState(last);
  const [unknown, setUnknown] = useState(false);
  const [every, setEvery] = useState(false);
  // Once it is there it stays: the user may add several agents, or sign in, before beginning.
  const [first, setFirst] = useState(!props.known);
  const agents = (page?.agents ?? []).filter(({ on }) => on);
  const node = page?.installers.node ?? true;
  const ready = agents.filter(({ found, links }) => found && (node || !links));
  const connected = new Set(page?.agents.map(({ base }) => base));
  const offered = (page?.offered ?? []).filter(({ id }) => !connected.has(id));
  const here = offered.filter(presence);
  const names = ready.map(({ id }) => id).join("|");

  const latest = useRef(onAgents);
  latest.current = onAgents;
  useEffect(() => {
    // What they offer can be asked for now.
    if (page && names) latest.current(page.agents);
  }, [names]);

  const logins = useLogins();
  // An agent that does not say whether it has an account may work.
  const unusable = !!page && ready.every(({ id }) => logins[id]?.state === "signed_out");
  useEffect(() => {
    if (unusable) setFirst(true);
  }, [unusable]);
  useEffect(() => {
    if (first) return;
    for (const { id } of ready) api.agentLogin(id).then((login) => learnLogins({ [id]: login }), console.warn);
  }, [first, names]);

  const settled = !!names && (!given || !first);
  useEffect(() => {
    if (settled) return;
    let timer = 0;
    let shown = true;
    const look = () =>
      void api
        .agents()
        .then(
          (next) => shown && setPage(next),
          // Nothing is known: the user is not held here.
          (problem) => {
            console.warn(problem);
            if (shown) setUnknown(true);
          },
        )
        .finally(() => {
          if (shown) timer = window.setTimeout(look, LOOK);
        });
    look();
    return () => {
      shown = false;
      clearTimeout(timer);
    };
  }, [settled]);

  const give = (text: string) => {
    last = { text };
    setGiven(last);
  };
  const connect = (agent: OfferedAgent) =>
    api
      .saveAgent(null, agent.id, { name: agent.name, program: null, args: agent.args, variables: {}, start: {} })
      .then(
        (next) => {
          setPage(next);
          setEvery(false);
          // The first one was already told.
          if (names) onAgents(next.agents);
        },
        (reason) => onError(t.agentProblem(String(reason))),
      );
  const waits = !names && !unknown;
  const missing = agents.filter(({ found }) => !found);
  // npm brings most of them, or what links them to Semper.
  const needsNode = waits && !node && agents.some(({ links, install }) => links || install?.startsWith("npm "));
  const list = page && (every || (!agents.length && !here.length));
  const title = needsNode ? t.welcomeNode : list || (waits && !missing.length) ? t.welcomeAgent : waits ? t.welcomeInstall : null;
  const agentsPart = page && (
    <section>
      {title && <h2>{title}</h2>}
      {(needsNode || agents.length > 0 || (!list && here.length > 0)) && (
        <ul className="installs">
          {needsNode && (
            <li>
              <span className="lines">
                <strong>{NODE.name}</strong>
                {page.installers.winget && <code>{NODE.install}</code>}
              </span>
              <button className="primary" onClick={() => (page.installers.winget ? give(NODE.install) : void openUrl(NODE.site))}>
                {t.install}
              </button>
            </li>
          )}
          {!needsNode &&
            ready.map((agent) => (
              <Ready key={agent.id} agent={agent} fresh={given !== null} onError={onError} />
            ))}
          {!needsNode &&
            missing.map(({ id, brand, name, install, site }) => (
              <li key={id}>
                <Mark brand={agentBrand({ brand })} />
                <span className="lines">
                  <strong>{name}</strong>
                  {install ? <code>{install}</code> : <span>{t.agentToInstall}</span>}
                </span>
                {install ? (
                  <button onClick={() => give(install)}>{t.install}</button>
                ) : (
                  site && <button onClick={() => void openUrl(site)}>{t.agentSite}</button>
                )}
              </li>
            ))}
          {!list &&
            here.map((agent) => (
              <li key={agent.id}>
                <Mark brand={agentBrand(agent)} />
                <span className="lines">
                  <strong>{agent.name}</strong>
                  <span>{presence(agent)}</span>
                </span>
                <button onClick={() => void connect(agent)}>{t.connectAgent}</button>
              </li>
            ))}
        </ul>
      )}
      {given && (
        <Suspense>
          <InstallTerminal given={given} onError={onError} />
        </Suspense>
      )}
      {missing.some(({ install }) => install) && <p className="hint">{t.installNote}</p>}
      {list ? (
        <AgentList offered={offered} onChoose={(agent) => void connect(agent)} />
      ) : (
        <p className="hint">
          <button className="quiet" onClick={() => setEvery(true)}>
            {t.everyAgent}
          </button>
          {missing.length > 0 && (
            <button className="quiet" onClick={onSettings}>
              {t.installedElsewhere}
            </button>
          )}
        </p>
      )}
    </section>
  );
  if (!first)
    return (
      <section className="welcome">
        <header>
          <Flower mood="calm" />
          <h1>{t.welcomeStart}</h1>
        </header>
        <AddProject within title={null} onFolder={onFolder} onAdded={onAdded} onLoose={onLoose} />
      </section>
    );
  return (
    <section className="welcome">
      <header>
        <Flower mood="calm" />
        <h1>{t.welcomeTitle}</h1>
        <p>{t.welcomeNote}</p>
      </header>
      {!settled && agentsPart}
      {(page || unknown) && (
        <AddProject within waits={waits} title={t.welcomeStart} onFolder={onFolder} onAdded={onAdded} onLoose={onLoose} />
      )}
      {settled && agentsPart}
    </section>
  );
}
