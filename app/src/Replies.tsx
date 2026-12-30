import { useEffect, useRef, useState } from "react";
import { api, type Reply } from "./api";
import { Close } from "./icons";
import { t } from "./strings";

/** Before that, in milliseconds, nobody has read what is offered. */
const TO_SEE = 400;

/** The answers that the agent offers to its last question. A click sends one, writing anything else is as good. */
export function Replies(props: { id: number; replies: Reply[]; attempt: (work: () => Promise<unknown>) => Promise<unknown> }) {
  const { id, replies, attempt } = props;
  const [sent, setSent] = useState(false);
  const [closed, setClosed] = useState(false);
  const box = useRef<HTMLElement>(null);
  const since = useRef(performance.now());
  // Others took their place: they were not read either.
  const texts = replies.map(({ text }) => text).join("\n");
  const seen = useRef(texts);
  if (seen.current !== texts) {
    seen.current = texts;
    since.current = performance.now();
  }

  /** The keyboard goes on from the message field. */
  const toField = () => box.current?.closest(".talk")?.querySelector<HTMLElement>(".composer textarea")?.focus();
  const send = (reply: Reply | undefined) => {
    if (!reply || sent || performance.now() - since.current < TO_SEE) return;
    toField();
    setSent(true);
    // They go away with the message, unless that failed.
    void attempt(() => api.send(id, { text: reply.text, images: [], files: [] })).finally(() => setSent(false));
  };

  const latest = useRef(send);
  latest.current = send;
  const first = useRef(replies[0]);
  first.current = replies[0];
  useEffect(() => {
    if (closed) return;
    // From the empty message field: with words in it, the same keys send them.
    const press = (event: KeyboardEvent) => {
      const { target } = event;
      if (event.key !== "Enter" || !event.ctrlKey || event.shiftKey || event.altKey || event.repeat) return;
      if (!(target instanceof HTMLTextAreaElement) || target.value.trim()) return;
      const talk = box.current?.closest(".talk");
      if (!talk || target.closest(".talk") !== talk || !target.closest(".composer")) return;
      if (talk.querySelector(".composer .images")) return;
      event.preventDefault();
      event.stopPropagation();
      latest.current(first.current);
    };
    window.addEventListener("keydown", press, true);
    return () => window.removeEventListener("keydown", press, true);
  }, [closed]);

  if (closed) return null;
  const close = () => {
    toField();
    setClosed(true);
    void attempt(() => api.closeReplies(id));
  };
  return (
    <section
      ref={box}
      className="choices"
      aria-label={t.replies}
      onKeyDown={(event) => {
        if (event.ctrlKey || event.altKey || event.metaKey) return;
        const chosen = replies[letters.indexOf(event.key.toUpperCase())];
        if (event.key === "Escape") close();
        else if (chosen) send(chosen);
        else return;
        event.preventDefault();
      }}
    >
      {replies.map((reply, index) => (
        <button key={reply.text} disabled={sent} aria-keyshortcuts={letters[index]} onClick={() => send(reply)}>
          <kbd aria-hidden>{letters[index]}</kbd>
          <span className="said">
            <strong>{reply.text}</strong>
            {reply.advised && <em>{t.advised}</em>}
            {reply.about && <small>{reply.about}</small>}
          </span>
          {index === 0 && <kbd title={t.repliesKeys}>Ctrl+↵</kbd>}
        </button>
      ))}
      <button className="quiet" title={t.close} aria-label={t.close} onClick={close}>
        <Close />
      </button>
    </section>
  );
}

const letters = ["A", "B", "C", "D"];
