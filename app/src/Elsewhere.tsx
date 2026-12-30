/** The conversations that the user had in a project with their agents, outside Semper. A click goes on with one. */
import { useEffect, useState } from "react";
import { type Agent, api, type Conversation, type Elsewhere as Session } from "./api";
import { Mark } from "./Mark";
import { holds, LONG, Row, RowTools } from "./Rows";
import { agentBrand, baseName } from "./state";
import { t } from "./strings";

interface Found extends Session {
  agent: Agent;
  /** When it was last used. */
  when: number;
}

export function Elsewhere(props: { folder: string; agents: Agent[]; onTaken: (conversation: Conversation) => void }) {
  const { folder, agents, onTaken } = props;
  const [all, setAll] = useState<Found[]>([]);
  const [asked, setAsked] = useState(agents.length);
  const [silent, setSilent] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [taking, setTaking] = useState<string | null>(null);
  const [words, setWords] = useState("");
  useEffect(() => {
    let there = true;
    for (const agent of agents) {
      api
        .elsewhere(agent.id, folder)
        .then((list) => {
          if (!there) return;
          if (!list) return setSilent((names) => [...names, agent.name]);
          const found = list.map((one) => ({ ...one, agent, when: Date.parse(one.at ?? "") || 0 }));
          setAll((before) => [...before, ...found].sort((a, b) => b.when - a.when));
        })
        // One that is not on this computer has none.
        .catch((reason) => there && reason !== "agent_absent" && setProblem(`${agent.name}: ${t.agentProblem(String(reason))}`))
        .finally(() => there && setAsked((left) => left - 1));
    }
    return () => void (there = false);
  }, []);
  const take = async ({ agent, session, title, at }: Found) => {
    setTaking(session);
    setProblem(null);
    try {
      onTaken(await api.takeUp(agent.id, folder, { session, title, at }));
    } catch (reason) {
      setProblem(t.agentProblem(String(reason)));
      setTaking(null);
    }
  };
  const shown = all.filter(({ title, agent }) => holds(words, title, agent.name));
  return (
    <section className="elsewhere">
      <h1>{t.elsewhereIn(baseName(folder))}</h1>
      <p className="hint">{t.elsewhereNote}</p>
      <RowTools label={t.search} words={words} onWords={setWords} search={all.length > LONG} />
      {problem && <p role="alert">{problem}</p>}
      <ul className="rows" inert={taking !== null}>
        {shown.map((one) => (
          <Row
            key={`${one.agent.id} ${one.session}`}
            icon={<Mark brand={agentBrand(one.agent)} />}
            name={one.title || t.newConversation}
            about={taking === one.session ? t.elsewhereTaking : [one.agent.name, one.when && t.ago(one.when)].filter(Boolean).join(", ")}
            onOpen={() => void take(one)}
          >
            {null}
          </Row>
        ))}
      </ul>
      {asked > 0 ? (
        <p className="hint" role="status">
          {t.elsewhereLooking}
        </p>
      ) : (
        shown.length === 0 && !problem && <p className="hint">{t.nothingFound}</p>
      )}
      {silent.length > 0 && <p className="hint">{t.elsewhereSilent(silent)}</p>}
    </section>
  );
}
