import { type ReactNode, useState } from "react";
import type { OfferedAgent } from "./api";
import { Mark } from "./Mark";
import { agentBrand } from "./state";
import { t } from "./strings";

/** Whether it is on this computer, in words. */
export const presence = ({ found, half }: OfferedAgent) => (found ? t.agentFound : half ? t.agentHalf : null);

/** Every agent that can be connected, the ones of this computer first. */
export function AgentList(props: {
  offered: OfferedAgent[];
  onChoose: (offered: OfferedAgent) => void;
  /** Between the search and the list. */
  children?: ReactNode;
}) {
  const { offered, onChoose, children } = props;
  const [search, setSearch] = useState("");
  const wanted = search.trim().toLowerCase();
  const shown = offered
    .filter(({ name, program }) => `${name} ${program}`.toLowerCase().includes(wanted))
    .sort((a, b) => Number(!!presence(b)) - Number(!!presence(a)));
  return (
    <div className="agent-list agents">
      <input
        autoFocus
        className="search"
        type="search"
        aria-label={t.searchAgent}
        placeholder={t.searchAgent}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {children}
      <ul className="every">
        {shown.map((agent) => (
          <li key={agent.id}>
            <button className="quiet" onClick={() => onChoose(agent)}>
              <strong>
                <Mark brand={agentBrand(agent)} />
                {agent.name}
              </strong>
              {presence(agent) && <span className="hint">{presence(agent)}</span>}
            </button>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="hint">{t.nothingFound}</p>}
    </div>
  );
}
