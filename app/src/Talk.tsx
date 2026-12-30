import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { api, type Conversation, type Entry, type Shown } from "./api";
import { BranchMoved, useBranch } from "./Apart";
import { Background } from "./Background";
import { Composer, type Quote } from "./Composer";
import { Decision } from "./Decision";
import { ErrorBar } from "./ErrorBar";
import { focusField } from "./focus";
import { KnownFiles } from "./KnownFiles";
import { Later } from "./Later";
import { Where, OtherFolders } from "./Folders";
import { Context } from "./Progress";
import { Question } from "./Question";
import { Place, Settings } from "./Settings";
import { Replies } from "./Replies";
import { reply } from "./Reply";
import type { Seek } from "./Seek";
import { recentOf } from "./recent";
import { againAt, agentBrand, IDLE, inUse, NO_PROGRESS, NO_SETUP, projectOf, sentIn, type State } from "./state";
import { t } from "./strings";
import { Thread } from "./Thread";

/** A conversation: what was said, what waits for the user, and where to write. */
export function Talk(props: {
  conversation: Conversation;
  /** `null` while it loads. */
  entries: Entry[] | null;
  state: State;
  error: string | null;
  quote: RefObject<Quote>;
  attempt: (work: () => Promise<unknown>) => Promise<boolean>;
  onError: (error: string | null) => void;
  onChanges: (path?: string) => void;
  onBack: (entry: Entry) => void;
  onDiagram: (seq: number) => void;
  onArtifact: (shown: Shown) => void;
  onKeepVisual: (shown: Shown) => void;
  /** Goes to another conversation. */
  onOpen: (id: number) => void;
  /** Goes on with another agent. */
  onSwitch: () => void;
  onAsk: (words: string) => void;
  seek: Seek | null;
  onSeekEnd: () => void;
  onAddFolder: (project: string) => void;
  onRemoveFolder: (project: string, folder: string) => void;
}) {
  const { conversation, entries, state, error, attempt, onError, onSwitch } = props;
  const { id, folder, folders, copy, loose } = conversation;
  const project = projectOf(conversation);
  const status = state.status[id] ?? IDLE;
  const setup = state.setup[id] ?? NO_SETUP;
  const progress = state.progress[id] ?? NO_PROGRESS;
  const later = state.later[id] ?? [];
  const again = againAt(state.limits[conversation.agent] ?? []);
  const question = status.questions[0];
  const agent = state.overview?.agents.find((item) => item.id === conversation.agent);
  const ready = inUse(state.overview?.agents);
  const others = ready.some((item) => item.id !== conversation.agent);
  const { branch, look } = useBranch(copy ? null : folder, status.running);
  const was = conversation.branch;
  // Chosen here: no need to say that it changed.
  const [went, setWent] = useState<string | null>(null);
  const goTo = (name: string, isNew: boolean) =>
    attempt(async () => {
      await api.switchBranch(folder, name, isNew).catch((reason) => {
        throw t.switchProblem(name, String(reason));
      });
      // One that was only online is here now, without the name of its site.
      const [now] = await api.startingPoints([folder]);
      setWent(now ?? null);
      // As when the user comes back from another program: all that shows Git looks again.
      window.dispatchEvent(new Event("focus"));
    });
  // What was asked has its answer: the keyboard goes on from the message field.
  const asked = status.permissions[0]?.id ?? question?.id;
  const deciding = useRef(false);
  useEffect(
    () => () => {
      if (!deciding.current) return;
      deciding.current = false;
      requestAnimationFrame(() => document.activeElement === document.body && focusField());
    },
    [asked],
  );
  const offered = progress.replies.length > 0 && !status.running && !question && status.permissions.length === 0;
  const onReply = useCallback((text: string) => void reply(id, text, onError), [id, onError]);
  return (
    <OtherFolders value={folders}>
      <div className="talk" onFocus={({ target }) => {
          deciding.current = !!target.closest(".decision");
          if (target instanceof HTMLTextAreaElement) look();
        }}>
        {entries ? (
          <KnownFiles id={id} folder={folder} running={status.running}>
            <Thread
              entries={entries}
              status={status}
              folder={folder}
              agent={conversation.agent}
              tasks={progress.tasks}
              plans={progress.plans}
              work={state.work[id]}
              onChanges={props.onChanges}
              onBack={props.onBack}
              onDiagram={props.onDiagram}
              onArtifact={props.onArtifact}
              onKeepVisual={props.onKeepVisual}
              state={state}
              onOpen={props.onOpen}
              onSwitch={others ? onSwitch : undefined}
              resumeAt={again}
              onResume={
                again && !later.some(({ at }) => at !== null)
                  ? () => void attempt(() => api.sendLater(id, { text: t.resumeText, images: [], files: [] }, again))
                  : undefined
              }
              onAsk={props.onAsk}
              onReply={onReply}
              onError={onError}
              seek={props.seek}
              onSeekEnd={props.onSeekEnd}
            />
          </KnownFiles>
        ) : (
          <div className="thread" />
        )}
        {error && <ErrorBar text={error} onClose={() => onError(null)} />}
        <Decision
          permissions={status.permissions}
          folder={folder}
          project={project}
          conversation={conversation}
          state={state}
          onOpenChild={(permission, draft, settings) => api.openChild(id, permission, draft, settings)}
          onSendLetter={(permission, to, message) => api.sendLetter(id, permission, to, message)}
          onKeep={(permission, note) =>
            attempt(() =>
              api.keepNote(id, permission, note).catch((reason) => {
                throw t.noteProblem(String(reason));
              }),
            )
          }
          onAnswer={(permission, choice) => attempt(() => api.answer(id, permission, choice))}
        />
        {question && status.permissions.length === 0 && (
          <Question
            key={question.id}
            question={question}
            within={id}
            onReply={(answers) => attempt(() => api.reply(id, question.id, answers))}
          />
        )}
        <Background
          id={id}
          work={status.background}
          onStop={(work) => attempt(() => api.stopWork(id, work))}
        />
        {was && branch && was !== branch && branch !== went && !status.running && (
          <BranchMoved
            was={was}
            now={branch}
            onBack={() => goTo(was, false)}
          />
        )}
        <Later
          id={id}
          messages={later}
          attempt={attempt}
          onTake={({ message }) => props.quote.current(message.text, message.images)}
        />
        {offered && <Replies id={id} replies={progress.replies} attempt={attempt} />}
        <Composer
          id={id}
          place={id}
          status={status}
          commands={setup.commands}
          onError={onError}
          quote={props.quote}
          onStop={() => attempt(() => api.stop(id))}
          folder={folder}
          folders={folders}
          onLater={(message) => api.sendLater(id, message, null)}
          next={offered ? null : progress.next}
          sent={() => sentIn(entries)}
          onAddFolder={copy ? undefined : () => props.onAddFolder(project)}
        >
          <Place>
            <Where
              id={id}
              project={project}
              loose={loose}
              folder={folder}
              folders={folders}
              copy={copy}
              branch={branch}
              busy={status.running}
              onBranch={goTo}
              onRemove={copy ? undefined : (other) => props.onRemoveFolder(project, other)}
            />
            <Settings
              brand={agentBrand(agent)}
              settings={setup.settings}
              onSet={(setting, value) => attempt(() => api.set(id, setting, value))}
              recent={recentOf(state.conversations, conversation.agent)}
              own={{
                name: agent?.name ?? conversation.agent,
                onSwitch: others ? onSwitch : undefined,
                busy: status.running,
              }}
            >
              <Context usage={progress.usage} limits={state.limits[conversation.agent] ?? []} />
            </Settings>
          </Place>
        </Composer>
      </div>
    </OtherFolders>
  );
}
