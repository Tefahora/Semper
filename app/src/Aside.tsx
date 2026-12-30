import { type RefObject, useEffect, useRef } from "react";
import type { Conversation, Entry, Limit, Outgoing, Progress, Setup, Status } from "./api";
import { Composer, type Quote } from "./Composer";
import { Decision } from "./Decision";
import { APART, focusField } from "./focus";
import { Plus } from "./icons";
import { KnownFiles } from "./KnownFiles";
import { Context } from "./Progress";
import { Question } from "./Question";
import { reply } from "./Reply";
import { Chooser, Place, Settings } from "./Settings";
import type { Brand } from "./brands";
import { projectOf, sentIn, type State } from "./state";
import { recentOf } from "./recent";
import { t } from "./strings";
import { Thread } from "./Thread";

const NEW = "new";

/** Questions about a conversation, that leave it alone. */
export function AsidePanel(props: {
  /** The one they are about. */
  origin: Conversation;
  asides: Conversation[];
  /** The one on the screen: `null` for a new one, which begins with its first message. */
  open: Conversation | null;
  /** `null` while it loads. */
  entries: Entry[] | null;
  status: Status;
  setup: Setup;
  progress: Progress;
  limits: Limit[];
  brand: Brand | null;
  quote: RefObject<Quote>;
  /** Words to ask about, chosen before this was on the screen. */
  waiting: RefObject<string | null>;
  onOpen: (id: number | null) => void;
  onAsk: (message: Outgoing) => Promise<void>;
  onStop: (id: number) => Promise<unknown>;
  onSet: (id: number, setting: string, value: string) => void;
  onReply: (id: number, question: number, answers: Parameters<Parameters<typeof Question>[0]["onReply"]>[0]) => Promise<boolean>;
  onAnswer: (id: number, permission: number, choice: string) => void;
  state: State;
  /** Takes an answer to the conversation. The user sends it. */
  onTake: (text: string) => void;
  onError: (error: string | null) => void;
}) {
  const { origin, asides, open, entries, status, setup, progress, quote, waiting } = props;
  useEffect(() => {
    const words = waiting.current;
    waiting.current = null;
    if (words) quote.current(words);
  });
  const question = status.questions[0];
  // As in the conversation: once it has its answer, the keyboard goes on from the message field.
  const asked = status.permissions[0]?.id ?? question?.id;
  const deciding = useRef(false);
  useEffect(
    () => () => {
      if (!deciding.current) return;
      deciding.current = false;
      requestAnimationFrame(() => document.activeElement === document.body && focusField(APART));
    },
    [asked],
  );
  return (
    <section className="aside-panel" onFocus={({ target }) => (deciding.current = !!target.closest(".decision"))}>
      {asides.length > 0 && (
        <header>
          <Chooser
            name="aside"
            label={t.panels.aside}
            current={open ? String(open.id) : NEW}
            options={[
              ...(open ? [] : [{ value: NEW, label: t.newAside, description: null }]),
              ...asides.map(({ id, title }) => ({
                value: String(id),
                label: title || t.newConversation,
                description: null,
              })),
            ]}
            onChange={(value) => props.onOpen(value === NEW ? null : Number(value))}
          />
          {open && (
            <button className="quiet" title={t.newAside} aria-label={t.newAside} onClick={() => props.onOpen(null)}>
              <Plus />
            </button>
          )}
        </header>
      )}
      {!open ? (
        <div className="thread">
          <p className="hint">{t.asideNote}</p>
        </div>
      ) : entries ? (
        <KnownFiles key={`thread-${open.id}`} id={open.id} folder={open.folder} running={status.running}>
          <Thread
            entries={entries}
            status={status}
            folder={open.folder}
            onReply={(text) => void reply(open.id, text, props.onError)}
            onError={props.onError}
            onTake={(asked, said) => props.onTake(t.fromAside(withoutQuotes(asked), said))}
          />
        </KnownFiles>
      ) : (
        <div className="thread" />
      )}
      {open && (
        <Decision
          permissions={status.permissions}
          folder={open.folder}
          project={projectOf(open)}
          conversation={open}
          state={props.state}
          onAnswer={(permission, choice) => props.onAnswer(open.id, permission, choice)}
        />
      )}
      {open && question && status.permissions.length === 0 && (
        <Question
          key={`question-${question.id}`}
          question={question}
          within={open.id}
          onReply={(answers) => props.onReply(open.id, question.id, answers)}
        />
      )}
      <Composer
        key={`composer-${open?.id ?? NEW}`}
        id={open?.id ?? origin.id}
        // A question that has not begun has no number: its conversation lends its own.
        place={open?.id ?? -origin.id}
        status={status}
        commands={[]}
        onError={props.onError}
        quote={quote}
        onStop={async () => {
          if (open) await props.onStop(open.id);
        }}
        folder={origin.folder}
        folders={origin.folders}
        sent={() => sentIn(entries)}
        hint={t.asideHint}
        next={progress.next}
        {...(open ? {} : { onSend: props.onAsk })}
      >
        <Place>
          {open && (
            <Settings
              settings={setup.settings}
              brand={props.brand}
              own={{ name: props.state.overview?.agents.find(({ id }) => id === open.agent)?.name ?? open.agent }}
              recent={recentOf(props.state.conversations, open.agent)}
              onSet={(setting, value) => props.onSet(open.id, setting, value)}
            >
              <Context usage={progress.usage} limits={props.limits} />
            </Settings>
          )}
        </Place>
      </Composer>
    </section>
  );
}

/** The question itself, without the words it is about: the conversation has them. */
const withoutQuotes = (text: string) =>
  text
    .split("\n")
    .filter((line) => !line.startsWith(">"))
    .join("\n")
    .trim();
