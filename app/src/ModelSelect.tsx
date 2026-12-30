/** An agent, then one of its models, as under the message. */
import type { ReactNode } from "react";
import type { Agent, Conversation, Setting } from "./api";
import { Mark } from "./Mark";
import { recentOf } from "./recent";
import { Chooser, Who } from "./Settings";
import { agentBrand } from "./state";
import { t } from "./strings";

/** The models that each agent offers, null when it is not known. */
export type Models = Record<string, Setting | null>;
/** An agent, with values by setting, such as the model. */
export type Choice = { agent: string; settings: Record<string, string> };

interface Props {
  agents: Agent[];
  models: Models;
  value: Choice;
  /** Where the last models are read. */
  conversations: Conversation[];
  onChange: (choice: Choice) => void;
}

/** The model that served last with this agent. */
export const lastModel = (agent: string, model: Setting | null | undefined): Choice => ({
  agent,
  settings: model ? { [model.id]: model.value } : {},
});

/** On one line: two buttons with their menus. */
export function ModelSelect({ agents, onChange, ...rest }: Props) {
  const { value, models } = rest;
  return (
    <span className="chooses">
      <Chooser
        name="agent"
        label={t.agent}
        current={value.agent}
        options={agents.map(({ id, name }) => ({ value: id, label: name, description: null }))}
        onChange={(agent) => onChange(lastModel(agent, models[agent]))}
        mark={(id) => markOf(agents, id)}
      />
      <ModelOf agents={agents} onChange={onChange} {...rest} />
    </span>
  );
}

/** With room: all the agents are seen, and the models of the one that is chosen. */
export function AgentList({ agents, onChange, ...rest }: Props) {
  const { value, models } = rest;
  return (
    <div className="chooses">
      <div role="radiogroup" aria-label={t.agent}>
        {agents.map(({ id, name }) => (
          <label key={id}>
            <input
              type="radio"
              name="agent"
              autoFocus={id === value.agent}
              checked={id === value.agent}
              onChange={() => onChange(lastModel(id, models[id]))}
            />
            {markOf(agents, id)}
            {name}
          </label>
        ))}
      </div>
      <ModelOf agents={agents} onChange={onChange} {...rest} />
    </div>
  );
}

const markOf = (agents: Agent[], id: string): ReactNode => <Mark brand={agentBrand(agents.find((agent) => agent.id === id))} />;

function ModelOf({ agents, models, value, conversations, onChange }: Props) {
  const { agent, settings } = value;
  const model = models[agent];
  if (!model || model.options.length === 0) return <p className="hint">{t.usualModel}</p>;
  return (
    <Who
      key={agent}
      settings={[{ ...model, value: settings[model.id] ?? model.value }]}
      brand={agentBrand(agents.find(({ id }) => id === agent))}
      recent={recentOf(conversations, agent)}
      onSet={(setting, next) => onChange({ agent, settings: { ...settings, [setting]: next } })}
    />
  );
}
