import { useState } from "react";
import type { Conversation, Letter, Permission } from "./api";
import { Talk } from "./icons";
import { useKept } from "./kept";
import { shortcut } from "./shortcuts";
import { baseName, placeOf, reachable, type State } from "./state";
import { t } from "./strings";

const LONGEST = 20_000;

/** What the agent wants to write to another conversation. The user chooses which one, and may change the words. */
export function SendLetter(props: {
  permission: Permission & { letter: Letter };
  /** How many other decisions wait. */
  more: number;
  conversation: Conversation;
  state: State;
  /** Rejects when it could not be sent. */
  onSend: (to: number, message: string) => Promise<unknown>;
  onRefuse: () => void;
}) {
  const { permission, more, conversation, state, onSend, onRefuse } = props;
  const [letter, setLetter] = useKept(JSON.stringify(permission), permission.letter);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const others = reachable(state.conversations, conversation.id);
  const places = [...new Set(others.map(placeOf))];
  const to = others.find(({ id }) => id === letter.to);
  const agent = state.overview?.agents.find(({ id }) => id === to?.agent)?.name ?? to?.agent;
  const ready = to !== undefined && letter.message.trim() !== "" && !busy;
  const send = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await onSend(to!.id, letter.message);
    } catch (reason) {
      setProblem(String(reason));
      setBusy(false);
    }
  };
  return (
    <section className="decision" aria-label={t.letterTitle} role="alert">
      <header>
        <Talk />
        <strong>{t.letterTitle}</strong>
        {more > 0 && <span>{t.permissionMore(more)}</span>}
      </header>
      <div className="request">
        <div className="note child-draft">
          <label>
            {t.letterTo}
            <select
              value={to?.id ?? ""}
              disabled={busy}
              onChange={(event) => setLetter({ ...letter, to: Number(event.target.value) })}
            >
              {!to && (
                <option value="" disabled>
                  {t.letterChoose}
                </option>
              )}
              {places.map((place) => (
                <optgroup key={place} label={place ? baseName(place) : t.noProject}>
                  {others
                    .filter((item) => placeOf(item) === place)
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title || t.newConversation}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
          {!to && letter.name && <p className="hint">{t.letterNamed(letter.name)}</p>}
          <textarea
            aria-label={t.letterText}
            placeholder={t.letterText}
            value={letter.message}
            maxLength={LONGEST}
            disabled={busy}
            onChange={(event) => setLetter({ ...letter, message: event.target.value })}
          />
        </div>
        {agent && <p className="hint">{t.letterNote(agent)}</p>}
        {problem && (
          <p className="notice failed" role="alert">
            {problem}
          </p>
        )}
      </div>
      <footer>
        <button className="primary" title={shortcut("allow")} data-answer="allow" disabled={!ready} onClick={() => void send()}>
          {t.send}
        </button>
        <button title={shortcut("reject")} data-answer="reject" disabled={busy} onClick={onRefuse}>
          {t.reject}
        </button>
      </footer>
    </section>
  );
}
