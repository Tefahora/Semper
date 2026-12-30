import { Fragment, memo, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Action, Chosen, Fold } from "./Action";
import { nameOf } from "./deed";
import type { Entry, Shown, Status, Task } from "./api";
import { OnWords } from "./Reply";
import { ArtifactCard } from "./Artifacts";
import { ChildCard } from "./Child";
import { DiagramCard } from "./Diagram";
import { Counts } from "./Diff";
import { useOtherFolders } from "./Folders";
import { Apart, Chevron, Copy, Down, Go, Rewind } from "./icons";
import { PDF } from "./images";
import { Markdown } from "./Markdown";
import { Pasted } from "./PastedText";
import { unpack } from "./pasted";
import { preferences, subscribe, useLanguage } from "./preferences";
import { Media } from "./Media";
import { Now, Plan, WrittenPlan } from "./Progress";
import { type Seek, SeekBar } from "./Seek";
import { couldNotGoOn, group, isAsking, isTurn, pageBefore, shorten, type State } from "./state";
import { SUMS, THINKS, WAITS } from "./doing";
import { noticeText } from "./notice";
import { SignIn } from "./SignIn";
import { t } from "./strings";
import { pageAsked } from "./understand";
import { TurnChanges, turnFiles } from "./TurnChanges";

/** What can be done with a message, and when it was written. Seen under the pointer. */
function Under({ entry, children }: { entry: Entry; children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const [age, setAge] = useState("");
  const bar = useRef<HTMLDivElement>(null);
  // Worked out when it is about to be read: a conversation can stay open for hours.
  useEffect(() => {
    const message = bar.current?.parentElement;
    const { at } = entry;
    if (!message || !at) return;
    const look = () => setAge(t.ago(at));
    message.addEventListener("pointerenter", look);
    message.addEventListener("focusin", look);
    return () => {
      message.removeEventListener("pointerenter", look);
      message.removeEventListener("focusin", look);
    };
  }, [entry.at]);
  const copy = async () => {
    await navigator.clipboard.writeText(entry.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="under-message" ref={bar}>
      <button className="quiet" title={t.copy} aria-label={t.copy} onClick={() => void copy()}>
        <Copy />
      </button>
      {children}
      <span role="status">{copied && t.copied}</span>
      {!copied && age && <time title={t.fullDate(entry.at!)}>{age}</time>}
    </div>
  );
}

/** Enough to know what a question is about: who answers has read the conversation. */
const beginning = (text: string) => (text.length > 300 ? `${text.slice(0, 300).trimEnd()}…` : text);

const EntryView = memo(function EntryView(props: {
  entry: Entry;
  folder: string;
  /** Shows everything at once. */
  open: boolean;
  onBack?: ((entry: Entry) => void) | undefined;
  /** Goes on with another agent. */
  onSwitch?: (() => void) | undefined;
  /** Goes on by itself, once the account can be used again. */
  onResume?: (() => void) | undefined;
  /** When, in milliseconds. */
  resumeAt?: number | null;
  /** The agent to sign in to. */
  signIn?: string | undefined;
  /** The last words of an answer, once it is over. */
  last?: boolean;
  onTake?: ((entry: Entry) => void) | undefined;
  /** Asks something apart about it. */
  onAsk?: ((words: string) => void) | undefined;
  onDiagram?: (seq: number) => void;
  onArtifact?: (shown: Shown) => void;
  onKeepVisual?: (shown: Shown) => void;
  /** Only for what shows another conversation: the others are not drawn again when it changes. */
  state?: State;
  onOpen?: (id: number) => void;
}) {
  useLanguage();
  const { entry, folder, open, last, signIn, resumeAt, onResume, onBack, onSwitch, onTake, onAsk, onDiagram, onArtifact, onKeepVisual } = props;
  const others = useOtherFolders();
  switch (entry.kind) {
    case "user": {
      const page = pageAsked(entry.text);
      const from = props.state?.conversations.find(({ id }) => entry.code === `agent:${id}`);
      if (page) {
        return (
          <details className="page-asked" data-seq={entry.seq}>
            <summary>
              {page}
              <Chevron />
            </summary>
            <p>{entry.text}</p>
          </details>
        );
      }
      // The words that a question is about.
      const { text, pasted } = unpack(entry.text);
      const quoted = /^(?:>.*\n)+\n*/.exec(text)?.[0] ?? "";
      return (
        <div className="sent">
          {entry.code?.startsWith("agent") && <small className="by-agent">{from ? t.byAgentOf(from.title || t.newConversation) : t.byAgent}</small>}
          <div className="user" data-seq={entry.seq}>
            {entry.images?.map((image, index) =>
              image.mime === PDF ? (
                <span key={index} className="document">
                  {image.name}
                </span>
              ) : (
                <img key={index} src={`data:${image.mime};base64,${image.data}`} alt="" />
              ),
            )}
            {quoted && <blockquote>{shorten(quoted.replace(/^> ?/gm, "").trimEnd(), others)}</blockquote>}
            {shorten(text.slice(quoted.length), others)}
            {pasted.map((long, index) => (
              <Pasted key={index} text={long} />
            ))}
          </div>
          <Under entry={entry}>
            {onBack && (
              <button className="quiet" onClick={() => onBack(entry)}>
                <Rewind />
                {t.goBack}
              </button>
            )}
          </Under>
        </div>
      );
    }
    case "assistant":
      return (
        <div className="said" data-seq={entry.seq}>
          <Markdown text={entry.text} />
          {entry.images && <Media images={entry.images} />}
          {last && onTake && (
            <button className="take" onClick={() => onTake(entry)}>
              <Go />
              {t.takeAside}
            </button>
          )}
          {last && entry.text && (
            <Under entry={entry}>
              {onAsk && (
                <button className="quiet" title={t.askApart} aria-label={t.askApart} onClick={() => onAsk(beginning(entry.text))}>
                  <Apart />
                </button>
              )}
            </Under>
          )}
        </div>
      );
    case "thought":
      return (
        <Fold seq={entry.seq} className="thought" open={open} line={<span className="title">{t.thought}</span>}>
          <Markdown text={entry.text} />
        </Fold>
      );
    case "tool":
      return entry.tool ? <Action seq={entry.seq} tool={entry.tool} folder={folder} open={open} /> : null;
    case "artifact":
      return (
        <ArtifactCard
          text={entry.text}
          onOpen={(shown) => onArtifact?.(shown)}
          onKeep={(shown) => onKeepVisual?.(shown)}
        />
      );
    case "child":
      return props.state ? <ChildCard text={entry.text} state={props.state} onOpen={(id) => props.onOpen?.(id)} /> : null;
    case "changes":
      return null;
    case "diagram":
      return <DiagramCard text={entry.text} onOpen={() => onDiagram?.(entry.seq)} />;
    case "notice":
      if (entry.code === "compacted" && entry.text) {
        return (
          <details className="thought">
            <summary>
              {t.compacted}
              <Chevron />
            </summary>
            <Markdown text={entry.text} />
          </details>
        );
      }
      return (
        <div className={`notice ${entry.code}`}>
          {noticeText(entry.code, shorten(entry.text, others))}
          {onResume && resumeAt && <button onClick={onResume}>{t.resumeOffer(new Date(resumeAt))}</button>}
          {signIn && <SignIn agent={signIn} />}
          {onSwitch && <button onClick={onSwitch}>{t.handoverOffer}</button>}
        </div>
      );
  }
});

/** Each action, one under the other. `open`: all of them, or only the last one, which is what the agent does now. */
const Steps = ({ entries, folder, open }: { entries: Entry[]; folder: string; open: "all" | "last" | "none" }) => (
  <div className="steps">
    {entries.map((entry, index) => (
      <EntryView
        key={entry.seq}
        entry={entry}
        folder={folder}
        open={open === "all" || (open === "last" && index === entries.length - 1)}
      />
    ))}
  </div>
);

/** What the agent did between two messages, on one line. */
const Activity = memo(function Activity(props: {
  entries: Entry[];
  folder: string;
  open: boolean;
  /** The user was reading it when it ended. */
  read: boolean;
}) {
  useLanguage();
  const others = useOtherFolders();
  const { entries, folder, open, read } = props;
  const [unfolded, setUnfolded] = useState(read);
  const tools = entries.flatMap((entry) => entry.tool ?? []);
  if (open || tools.length === 0) return <Steps entries={entries} folder={folder} open={open ? "all" : "none"} />;
  const missed = tools.filter((tool) => ["failed", "interrupted"].includes(tool.status)).length;
  return (
    <details
      className="activity"
      open={unfolded}
      onToggle={(event) => event.target === event.currentTarget && setUnfolded(event.currentTarget.open)}
    >
      <summary>
        <span>{t.activity(tools.map((tool) => shorten(nameOf(tool), others)))}</span>
        <Counts diffs={tools.filter((tool) => tool.status === "completed").flatMap((tool) => tool.diffs)} />
        {missed > 0 && <span className="missed">{t.missed(missed)}</span>}
        <Chevron />
      </summary>
      {unfolded && <Steps entries={entries} folder={folder} open="none" />}
    </details>
  );
},
  (before, now) =>
    before.folder === now.folder &&
    before.open === now.open &&
    before.entries.length === now.entries.length &&
    before.entries.every((entry, index) => entry === now.entries[index]),
);

/** How many messages of the user are drawn at first. */
const PAGE = 15;

export function Thread(props: {
  entries: Entry[];
  status: Status;
  folder: string;
  /** Who works in it. */
  agent?: string;
  tasks?: Task[];
  plans?: string[] | undefined;
  /** What the agent does, and since when. */
  work?: State["work"][number] | undefined;
  onChanges?: (path?: string) => void;
  /** Goes back to a message. */
  onBack?: (entry: Entry) => void;
  /** Goes on with another agent, if there is one. */
  onSwitch?: (() => void) | undefined;
  /** Goes on by itself at `resumeAt`, once the account can be used again. */
  onResume?: (() => void) | undefined;
  resumeAt?: number | null;
  /** Opens a diagram, by entry. */
  onDiagram?: (seq: number) => void;
  onArtifact?: (shown: Shown) => void;
  onKeepVisual?: (shown: Shown) => void;
  state?: State;
  /** Goes to another conversation. */
  onOpen?: (id: number) => void;
  /** Asks something apart about the words the user selected. */
  onAsk?: (words: string) => void;
  /** Sends a message about them. */
  onReply: (text: string) => void;
  onError: (error: string | null) => void;
  /** Takes an answer, with its question, to the main conversation. */
  onTake?: (asked: string, said: string) => void;
  /** Words to find in it. */
  seek?: Seek | null;
  onSeekEnd?: () => void;
}) {
  const { seek, onSeekEnd } = props;
  const { status, folder, tasks = [], work, resumeAt = null } = props;
  const { onResume, onChanges, onBack, onSwitch, onDiagram, onArtifact, onKeepVisual, onAsk, onReply, onError, onTake } = props;
  const { view } = useSyncExternalStore(subscribe, preferences);
  const others = useOtherFolders();
  const box = useRef<HTMLDivElement>(null);
  /** A long conversation is drawn from its end: what is before comes when the user goes up. */
  const [page, setPage] = useState(() => ({ from: pageBefore(props.entries, PAGE), size: PAGE }));
  /** What is below the top of the view when more comes above: it stays where it is. */
  const below = useRef<number>(undefined);
  const start = props.entries.findIndex(({ seq }) => seq >= page.from);
  const entries = useMemo(() => (start > 0 ? props.entries.slice(start) : props.entries), [props.entries, start]);
  const drawMore = () => {
    const el = box.current;
    if (!el || start <= 0 || el.scrollTop > el.clientHeight) return;
    below.current = el.scrollHeight - el.scrollTop;
    // Twice as many each time: the beginning is never far.
    setPage(({ from, size }) => ({ from: pageBefore(props.entries, size, from), size: size * 2 }));
  };
  // Words are looked for everywhere.
  useLayoutEffect(() => {
    if (!seek || !box.current || start <= 0) return;
    below.current = box.current.scrollHeight - box.current.scrollTop;
    setPage(({ size }) => ({ from: 0, size }));
  }, [seek]);
  const follow = useRef(true);
  const seen = useRef<number>(undefined);
  const end = entries.findLast(({ kind }) => kind !== "changes");
  /** How far the conversation went. The user reads above since then. */
  const reached = end ? `${end.seq}:${end.text.length}` : "";
  const [away, setAway] = useState<string | null>(null);
  const toEnd = () => {
    follow.current = true;
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  };
  const groups = useMemo(
    () => group(entries.filter(({ kind }) => kind !== "changes"), view === "thinking"),
    [entries, view],
  );
  /** What goes on is behind the line that says it, unless everything is shown. */
  const latest = groups.at(-1);
  const live = status.running && view !== "detailed" && Array.isArray(latest) ? latest : null;
  /** The user wants to see it, for as long as the agent works. */
  const [watched, setWatched] = useState(false);
  useEffect(() => {
    if (!status.running) setWatched(false);
  }, [status.running]);
  const [chosen] = useState(() => new Map<number, boolean>());
  /** The files of each message, once they are known. They may come after the next one. */
  const files = useMemo(() => {
    const known = entries.flatMap((entry) => (entry.kind === "changes" ? (turnFiles(entry) ?? []) : []));
    return new Map(known.map((turn) => [turn.message, turn]));
  }, [entries]);
  /** What was done for each message, under its last part. */
  const turns = useMemo(() => {
    const ends = new Map<number, Entry[]>();
    let from = 0;
    groups.forEach((_, index) => {
      const next = groups[index + 1];
      if (next && (Array.isArray(next) || !isTurn(next))) return;
      if (next || !status.running) ends.set(index, groups.slice(from, index + 1).flat());
      from = index + 1;
    });
    return ends;
  }, [groups, status.running]);
  /** The last words of the agent for each message. */
  const answers = useMemo(() => {
    const ends = new Set<Entry | undefined>();
    let said: Entry | undefined;
    for (const entry of entries) {
      if (isTurn(entry)) ends.add(said);
      if (isTurn(entry) || entry.kind === "assistant") said = entry;
    }
    if (!status.running) ends.add(said);
    return ends;
  }, [entries, status.running]);
  const take = (entry: Entry) => {
    const before = props.entries.slice(0, props.entries.indexOf(entry));
    onTake?.(before.findLast(({ kind }) => kind === "user")?.text ?? "", entry.text);
  };

  // Follow new text, unless the user scrolled up to read.
  useLayoutEffect(() => {
    // They just wrote: what comes is the answer.
    if (end?.kind === "user" && end.seq !== seen.current) follow.current = true;
    seen.current = end?.seq;
    if (follow.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [entries, status, tasks, view, watched]);
  // What is read does not move. A view that is still not full asks for more.
  useLayoutEffect(() => {
    if (box.current && below.current !== undefined) box.current.scrollTop = box.current.scrollHeight - below.current;
    below.current = undefined;
    drawMore();
  }, [page, start]);
  // A panel that opens below takes room.
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      if (follow.current) element.scrollTop = element.scrollHeight;
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <Chosen value={chosen}>
      <div
        className="thread"
        ref={box}
        tabIndex={-1}
        onScroll={({ currentTarget: el }) => {
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
          setAway((since) => (follow.current ? null : (since ?? reached)));
          drawMore();
        }}
      >
        {seek && onSeekEnd && <SeekBar within={box} seek={seek} onClose={onSeekEnd} />}
        <div className="column">
          {entries.length === 0 && <p className="empty">{t.emptyConversation}</p>}
          {groups.map((item, index) => {
            const made = turns.get(index);
            if (item === live) return null;
            const part = Array.isArray(item) ? (
              <Activity entries={item} folder={folder} open={view === "detailed"} read={watched && !follow.current} />
            ) : (
              <EntryView
                entry={item}
                folder={folder}
                open={view !== "normal"}
                onBack={status.running ? undefined : onBack}
                last={answers.has(item)}
                onTake={onTake && take}
                onAsk={onAsk}
                {...(onDiagram && { onDiagram })}
                {...(onArtifact && { onArtifact })}
                {...(onKeepVisual && { onKeepVisual })}
                {...((item.kind === "child" || (item.kind === "user" && item.code)) && props.state && { state: props.state })}
                {...(item.kind === "child" && props.onOpen && { onOpen: props.onOpen })}
                {...(index === groups.length - 1 && item.code === "quota" && { onResume, resumeAt })}
                signIn={index === groups.length - 1 && item.code === "signed_out" ? props.agent : undefined}
                onSwitch={index === groups.length - 1 && couldNotGoOn(item) ? onSwitch : undefined}
              />
            );
            return (
              <Fragment key={Array.isArray(item) ? item[0]!.seq : item.seq}>
                {part}
                {made && (
                  <TurnChanges
                    entries={made}
                    known={files.get(made[0]!.seq)}
                    folder={folder}
                    onChanges={index === groups.length - 1 ? onChanges : undefined}
                  />
                )}
              </Fragment>
            );
          })}
          {(status.running || tasks.some((task) => task.status !== "completed")) && (
            <Plan tasks={tasks} working={status.running && !isAsking(status)} />
          )}
          {(props.plans ?? []).map((text, index) => (
            <WrittenPlan key={index} text={text} />
          ))}
          {(status.running || status.compacting) && (
            <div className="deeds-now">
              <Now
                doing={isAsking(status) ? WAITS : status.compacting ? SUMS : (work?.doing ?? THINKS)}
                folders={[folder, ...others]}
                since={work?.since}
                open={live ? watched : undefined}
                onOpen={setWatched}
              />
              {live && watched && <Steps entries={live} folder={folder} open="last" />}
            </div>
          )}
        </div>
        {away !== null && (
          <div className="to-end">
            <button title={t.toEnd} aria-label={t.toEnd} onClick={toEnd}>
              <Down />
              {away !== reached && t.newBelow}
            </button>
          </div>
        )}
        <OnWords within={box} onAsk={onAsk} onReply={onReply} onError={onError} />
      </div>
    </Chosen>
  );
}
