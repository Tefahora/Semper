import { useEffect, useState } from "react";
import { type Agent, api, type Conversation } from "./api";
import { Dialog } from "./Dialogs";
import { AgentList, type Choice, lastModel, type Models } from "./ModelSelect";
import { t } from "./strings";

/** Gives the conversation to another agent. */
export function Handover(props: {
  /** Those that can take it. */
  agents: Agent[];
  conversations: Conversation[];
  onChoose: (choice: Choice) => Promise<void>;
  onClose: () => void;
}) {
  const { agents, conversations, onChoose, onClose } = props;
  const [models, setModels] = useState<Models>({});
  const [choice, setChoice] = useState<Choice | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const fail = (reason: unknown) => setProblem(t.handoverProblem(String(reason)));
  useEffect(() => {
    const first = agents[0]?.id ?? "";
    const begin = (known: Models) => {
      setModels(known);
      setChoice(lastModel(first, known[first]));
    };
    api.models().then(begin, fail);
  }, []);
  return (
    <Dialog label={t.handoverTitle} busy={busy} onClose={onClose}>
      <h2>{t.handoverTitle}</h2>
      <p>{t.handoverText}</p>
      {choice && <AgentList agents={agents} models={models} value={choice} conversations={conversations} onChange={setChoice} />}
      {problem && (
        <p className="notice failed" role="alert">
          {problem}
        </p>
      )}
      <div className="actions">
        <button disabled={busy} onClick={onClose}>
          {t.cancel}
        </button>
        <button
          className="primary"
          disabled={!choice || busy}
          onClick={async () => {
            setBusy(true);
            await onChoose(choice!).catch(fail);
            setBusy(false);
          }}
        >
          {t.handoverGo}
        </button>
      </div>
    </Dialog>
  );
}
