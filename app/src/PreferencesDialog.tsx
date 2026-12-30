import { useState } from "react";
import { Agents } from "./Agents";
import { AppearancePage } from "./AppearancePage";
import type { Agent } from "./api";
import { Connectors } from "./Connectors";
import { Dialog } from "./Dialogs";
import { GeneralPage } from "./GeneralPage";
import { Close, pageIcon } from "./icons";
import { KeysPage } from "./KeysPage";
import { Memory } from "./Memory";
import { Permissions } from "./Permissions";
import { Skills } from "./Skills";
import { t } from "./strings";

/** What is about the app, then what every agent gets. */
const GROUPS = {
  app: ["general", "appearance", "keys"],
  agents: ["agents", "memory", "skills", "tools", "security"],
} as const;
export const PAGES = [...GROUPS.app, ...GROUPS.agents];
export type Page = (typeof PAGES)[number];

export function PreferencesDialog(props: {
  name: string;
  agents: Agent[];
  offers: number;
  onAgents: (agents: Agent[]) => void;
  /** Folders of the known projects. */
  projects: string[];
  /** The one to begin with. */
  first: Page;
  /** The page of the agents opens on those that can be added. */
  addsAgent: boolean;
  onResetLayout: () => void;
  onClose: () => void;
}) {
  const { name, agents, onAgents, projects, first, onResetLayout, onClose } = props;
  const [problem, setProblem] = useState<string | null>(null);
  const [page, setPage] = useState(first);
  const [adding, setAdding] = useState(props.addsAgent);
  const link = (one: Page) => {
    const Icon = pageIcon[one];
    return (
      <button
        key={one}
        aria-current={page === one ? "page" : undefined}
        // Where the keys go when it opens.
        autoFocus={one === first}
        onClick={() => {
          setPage(one);
          setAdding(false);
          setProblem(null);
        }}
      >
        <Icon />
        <span>{t.settingsPages[one]}</span>
      </button>
    );
  };
  return (
    <Dialog label={t.settings} onClose={onClose} className="settings">
      <nav className="pages">
        <h2>{t.settings}</h2>
        {GROUPS.app.map(link)}
        <p>{t.forAgents}</p>
        {GROUPS.agents.map(link)}
      </nav>
      <main>
        <header>
          <h2>{t.settingsPages[page]}</h2>
          <button className="quiet" title={t.close} aria-label={t.close} onClick={onClose}>
            <Close />
          </button>
        </header>
        {problem && (
          <p className="notice failed" role="alert">
            {problem}
          </p>
        )}
        <div className="page" key={page}>
          {page === "general" && <GeneralPage name={name} />}
          {page === "appearance" && <AppearancePage onResetLayout={onResetLayout} />}
          {page === "keys" && <KeysPage />}
          {page === "agents" && <Agents adding={adding} offers={props.offers} onAgents={onAgents} onError={setProblem} />}
          {page === "memory" && <Memory agents={agents} projects={projects} onError={setProblem} />}
          {page === "skills" && <Skills agents={agents} onError={setProblem} />}
          {page === "tools" && <Connectors agents={agents} onError={setProblem} />}
          {page === "security" && <Permissions onError={setProblem} />}
        </div>
      </main>
    </Dialog>
  );
}
