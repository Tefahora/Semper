import { useEffect, useRef, useState } from "react";
import { api, type Work } from "./api";
import { Chevron } from "./icons";
import { t } from "./strings";

/** What goes on beside the conversation, each with its own stop button. */
export function Background(props: {
  id: number;
  work: Work[];
  onStop: (work: string) => Promise<unknown>;
}) {
  const { id, work, onStop } = props;
  const [shown, setShown] = useState<string | null>(null);
  const running = work.filter((item) => item.state === "running");
  const now = useNow(running.length > 0);
  if (work.length === 0) return null;
  const latest = running.at(-1);
  return (
    <details className="plan background">
      <summary>
        <strong>{t.background}</strong>
        <span className="title">
          {latest ? latest.title : t.backgroundDone}
          {running.length > 1 && ` ${t.backgroundMore(running.length - 1)}`}
        </span>
        <Chevron />
      </summary>
      <ul>
        {work.map((item) => (
          <li key={item.id} className={item.state}>
            <div>
              <span className="mark" aria-hidden="true" />
              <span className="what">
                <span className="title" title={item.title}>
                  {item.title || t.workKind[item.kind]}
                </span>
                <small>
                  {[
                    t.workKind[item.kind],
                    item.state !== "running" && t.workState[item.state],
                    t.duration((item.ended ?? now) - item.started),
                    item.state === "running" && item.step,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </small>
              </span>
              <button
                className="quiet"
                aria-expanded={shown === item.id}
                onClick={() => setShown(shown === item.id ? null : item.id)}
              >
                {shown === item.id ? t.hide : t.look}
              </button>
              {item.state === "running" && item.stoppable && (
                <Stop key={item.id} title={item.title} onStop={() => onStop(item.id)} />
              )}
            </div>
            {shown === item.id && <Output id={id} work={item} />}
          </li>
        ))}
      </ul>
    </details>
  );
}

function Stop({ title, onStop }: { title: string; onStop: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      disabled={busy}
      aria-label={`${t.stop} ${title}`}
      onClick={async () => {
        setBusy(true);
        await onStop();
        // It leaves when the work has ended. If it goes on, allow another try.
        setTimeout(() => setBusy(false), 5000);
      }}
    >
      {t.stop}
    </button>
  );
}

function Output({ id, work }: { id: number; work: Work }) {
  const [text, setText] = useState<string | null>(null);
  const box = useRef<HTMLPreElement>(null);
  const atEnd = useRef(true);
  const running = work.state === "running";
  useEffect(() => {
    const read = () => api.workOutput(id, work.id).then(setText, console.warn);
    void read();
    if (!running) return;
    const timer = setInterval(read, 1000);
    return () => clearInterval(timer);
  }, [id, work.id, running]);
  useEffect(() => {
    if (atEnd.current) box.current?.scrollTo(0, box.current.scrollHeight);
  }, [text]);
  return (
    <pre
      ref={box}
      tabIndex={0}
      onScroll={({ currentTarget: { scrollTop, scrollHeight, clientHeight } }) => {
        atEnd.current = scrollHeight - scrollTop - clientHeight < 20;
      }}
    >
      {text === "" ? t.noOutput : text}
    </pre>
  );
}

function useNow(ticking: boolean): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!ticking) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [ticking]);
  return now;
}
