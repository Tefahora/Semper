import { useEffect, useId, useRef, useState } from "react";
import type { Limit, Task, Usage } from "./api";
import { Chevron } from "./icons";
import { type Doing, say } from "./doing";
import { Markdown } from "./Markdown";
import { Scene } from "./Scene";
import { shorten } from "./state";
import { current, isTight } from "./limits";
import { t } from "./strings";
import { useClock } from "./ProjectName";

/** A plan of the agent that is no list of steps. */
export function WrittenPlan({ text }: { text: string }) {
  return (
    <details className="plan">
      <summary>
        <strong>{t.plan}</strong>
        <span />
        <Chevron />
      </summary>
      <Markdown text={text} />
    </details>
  );
}

/** The steps the agent set itself, with the one it is on, which turns while it works. Once all are done, only a line. */
export function Plan({ tasks, working }: { tasks: Task[]; working: boolean }) {
  const done = tasks.filter((task) => task.status === "completed").length;
  const over = done === tasks.length;
  const [open, setOpen] = useState(!over);
  useEffect(() => setOpen(!over), [over]);
  if (tasks.length === 0) return null;
  return (
    <details className="plan" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <strong>{t.plan}</strong>
        <span>{over ? t.planDone : t.stepsDone(done, tasks.length)}</span>
        <Chevron />
      </summary>
      <ol>
        {tasks.map((task, index) => (
          <li key={index} className={task.status}>
            <Step status={task.status} working={working} />
            {task.text}
          </li>
        ))}
      </ol>
    </details>
  );
}

function Step({ status, working }: { status: string; working: boolean }) {
  if (working && status === "in_progress") return <span className="spinner" role="img" aria-label={t.toolStatus[status]} />;
  return (
    <svg className="icon" viewBox="0 0 16 16" role="img" aria-label={t.toolStatus[status]} fill="none">
      {status === "completed" ? (
        <>
          <circle cx="8" cy="8" r="7" fill="currentColor" />
          <path d="M5 8.2l2.1 2.1L11 6.200" stroke="var(--main)" strokeWidth="1.6" />
        </>
      ) : (
        <circle
          cx="8"
          cy="8"
          r="6.200"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray={status === "in_progress" ? undefined : "2.4 2.4"}
        />
      )}
      {status === "in_progress" && <circle cx="8" cy="8" r="2.5" fill="currentColor" />}
    </svg>
  );
}

/** Shorter than that, nobody has the time to read what it does. */
const READABLE = 1100;

/** What the agent does now, as it would say it, and for how long it works. */
export function Now(props: {
  doing: Doing;
  folders: string[];
  since: number | undefined;
  /** Whether what it does is shown under it. Missing when there is nothing to show. */
  open?: boolean | undefined;
  onOpen?: (open: boolean) => void;
}) {
  const { doing, folders, since, open, onOpen } = props;
  useClock(1000);
  const [shown, setShown] = useState(doing);
  const changed = useRef(0);
  const seen = useRef("tool" in doing ? doing.seq : (doing.was?.seq ?? 0));
  useEffect(() => {
    if (shown === doing) return;
    // Reading a file takes no time: it is still said, before what comes next.
    const was = "tool" in doing ? undefined : doing.was;
    const better = was && "tool" in shown && shown.seq === was.seq && say(shown) !== say(was);
    const missed = was && (better || was.seq > seen.current) ? was : null;
    const to = missed ?? doing;
    // The user who is waited for knows it at once, and an action often says its file just after it began.
    const same = "tool" in to && "tool" in shown && to.seq === shown.seq;
    const wait = same || doing.move === "wait" ? 0 : changed.current + READABLE - Date.now();
    const later = setTimeout(() => {
      if (!same) changed.current = Date.now();
      if ("tool" in to) seen.current = to.seq;
      setShown(to);
    }, Math.max(0, wait));
    return () => clearTimeout(later);
  }, [doing, shown]);
  return (
    <p className="working">
      <Scene move={shown.move} text={shorten(say(shown), folders)}>
        {since !== undefined && <time>{t.duration(Date.now() - since)}</time>}
        {open !== undefined && <Chevron />}
      </Scene>
      {/* Over the line, which stays the same: its scene would begin again. */}
      {open !== undefined && <button aria-label={t.seeWork} aria-expanded={open} onClick={() => onOpen?.(!open)} />}
    </p>
  );
}

/** From there, how much of the memory is used is written: it will soon be full. */
const NEARLY = 0.75;

/** The memory of the agent. The limits of its account only when one is near: the sidebar has them. */
export function Context({ usage, limits }: { usage: Usage | null; limits: Limit[] }) {
  const menu = useId();
  const known = current(limits);
  const near = known.filter(isTight).sort((a, b) => (b.percent ?? 100) - (a.percent ?? 100));
  const tight = near[0];
  const share = usage && usage.size > 0 ? Math.min(1, usage.used / usage.size) : null;
  if (share === null && !tight) return null;
  const title = share === null ? t.contextTitle : t.withValue(t.contextTitle, `${Math.round(share * 100)} %`);
  return (
    <>
      <button
        type="button"
        className={`quiet context ${tight || (share ?? 0) >= NEARLY ? "full" : ""}`}
        popoverTarget={menu}
        title={title}
        aria-label={title}
      >
        {share !== null && (
          <>
            <Ring share={share} />
            {share >= NEARLY && `${Math.round(share * 100)} %`}
          </>
        )}
        {tight && <span>{t.tight(tight.percent)}</span>}
      </button>
      <div className="menu context-menu" id={menu} popover="auto">
        {usage && share !== null && (
          <>
            <h3>{t.memory}</h3>
            <p>{t.context(usage.used, usage.size)}</p>
          </>
        )}
        {usage?.cost && (
          <>
            <h3>{t.cost}</h3>
            <p>{t.price(usage.cost)}</p>
          </>
        )}
        {tight && (
          <>
            <h3>{t.limits}</h3>
            <Limits limits={near} />
          </>
        )}
      </div>
    </>
  );
}

export function Ring({ share }: { share: number }) {
  return (
    <svg className="icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" strokeWidth="2.5">
      <circle cx="8" cy="8" r="6" stroke="var(--line)" />
      <circle
        cx="8"
        cy="8"
        r="6"
        stroke="currentColor"
        pathLength="1"
        strokeDasharray={`${share} 1`}
        transform="rotate(-90 8 8)"
      />
    </svg>
  );
}

/** What a limit covers, in a few words. */
function periodOf(limit: Limit, all: Limit[]): string | null {
  // The first pool is the plan itself: its name says nothing more.
  if (limit.pool !== all[0]!.pool) return limit.pool;
  return (limit.window && t.period[limit.window]) || limit.label;
}

export function Limits({ limits }: { limits: Limit[] }) {
  const known = current(limits);
  return (
    <ul className="limits">
      {known.map((limit, index) => {
        const name = periodOf(limit, known);
        const percent = limit.percent ?? 100;
        return (
          <li key={index} className={isTight(limit) ? "tight" : ""}>
            <span>{name ?? limit.pool}</span>
            <span>{Math.round(percent)} %</span>
            <progress max={100} value={percent} aria-label={name ?? undefined} />
            {limit.resetsAt && <small>{t.resets(new Date(limit.resetsAt))}</small>}
          </li>
        );
      })}
    </ul>
  );
}
