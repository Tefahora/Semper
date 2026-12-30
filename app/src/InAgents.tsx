import { useState } from "react";
import type { Agent } from "./api";
import { Chevron, pageIcon } from "./icons";
import { holds, type Kind, LONG, Row } from "./Rows";
import { agentBrand } from "./state";
import { t } from "./strings";

interface Item {
  name: string;
  /** Its name. */
  agent: string;
}

/** What agents have for themselves, and that the user can give to all of them. Folded when it is long. */
export function InAgents<T extends Item>(props: {
  kind: Kind;
  items: T[];
  agents: Pick<Agent, "name" | "brand">[];
  /** What is searched in the page. */
  words: string;
  about: (item: T) => string;
  /** Found by its name only: a command says little to who searches. */
  named?: boolean;
  /** Opens it, to be read before. */
  onRead?: (item: T) => void;
  onAdd: (items: T[]) => Promise<void>;
}) {
  const { kind, items, agents, words, about, named, onRead, onAdd } = props;
  const Icon = pageIcon[kind];
  const [busy, setBusy] = useState(false);
  const add = async (added: T[]) => {
    setBusy(true);
    await onAdd(added);
    setBusy(false);
  };
  const shown = items.filter((item) => holds(words, item.name, item.agent, named ? "" : about(item)));
  if (shown.length === 0) return null;
  return (
    <details className="fold" open={items.length < LONG || words.trim() !== ""}>
      <summary>
        <Chevron />
        {t.inAgents} <span className="hint">{shown.length}</span>
      </summary>
      <div className="lead">
        <p className="hint">{t.inAgentsNote}</p>
        {shown.length > 1 && shown.length === items.length && (
          <button disabled={busy} onClick={() => void add(items)}>
            {t.addAll}
          </button>
        )}
      </div>
      <ul className="rows">
        {shown.map((item) => (
          <Row
            key={item.name}
            icon={<Icon />}
            name={item.name}
            from={{ name: item.agent, brand: agentBrand(agents.find(({ name }) => name === item.agent)) }}
            about={about(item)}
            {...(onRead && { onOpen: () => onRead(item) })}
          >
            <button aria-label={`${t.acceptSkill} ${item.name}`} disabled={busy} onClick={() => void add([item])}>
              {t.acceptSkill}
            </button>
          </Row>
        ))}
      </ul>
    </details>
  );
}
