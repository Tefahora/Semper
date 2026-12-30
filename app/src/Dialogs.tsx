import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { api, type ChangesSince, type Conversation, type Entry, type MergePlan } from "./api";
import { learnLogins, useLogins } from "./logins";
import { baseName, putBack, relative, shown } from "./state";
import { t } from "./strings";
import { told } from "./told";

let open = 0;
const { subscribe, tell } = told();
const count = (more: number) => {
  open += more;
  tell();
};

/** Whether a dialog is open, wherever it is. */
export const useDialogs = () => useSyncExternalStore(subscribe, () => open > 0);

export function Dialog(props: {
  label: string;
  onClose: () => void;
  /** Something is being done: it stays to tell how it ends. */
  busy?: boolean;
  wide?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const { label, onClose, busy, wide, className, children } = props;
  const box = useRef<HTMLDialogElement>(null);
  const gone = useRef(false);
  useLayoutEffect(() => {
    const own = box.current!;
    gone.current = false;
    own.showModal();
    count(1);
    return () => {
      gone.current = true;
      count(-1);
      // Before it is removed: the keyboard goes back to where it was.
      own.close();
    };
  }, []);
  return (
    <dialog
      ref={box}
      className={className ?? (wide ? "wide" : undefined)}
      aria-label={label}
      closedby={busy ? "none" : "closerequest"}
      onClose={() => !gone.current && onClose()}
      onClick={(event) => {
        if (event.target === box.current && !busy) box.current.close();
      }}
    >
      <div>{children}</div>
    </dialog>
  );
}

export function ConfirmDelete(props: {
  conversation: Conversation;
  /** How many questions apart go with it. */
  asides: number;
  onDelete: (discard: boolean) => void;
  onClose: () => void;
}) {
  const { conversation, asides, onDelete, onClose } = props;
  const login = useLogins()[conversation.agent];
  /** Until the agent says that it cannot, the most is announced. */
  const erases = login?.erases !== false;
  useEffect(() => {
    if (login) return;
    const { agent } = conversation;
    api.agentLogin(agent).then(
      (now) => learnLogins({ [agent]: now }),
      () => {},
    );
  }, []);
  /** What would be lost: null when nothing is, undefined until it is known. */
  const [lost, setLost] = useState<string | null | undefined>(
    conversation.copy && !conversation.aside ? undefined : null,
  );
  useEffect(() => {
    if (!conversation.copy || conversation.aside) return;
    api.unsaved(conversation.id).then(
      (work) => setLost(work.files || work.commits ? t.unsavedWork(work) : null),
      () => setLost(t.copyUnknown),
    );
  }, [conversation]);
  return (
    <Dialog label={t.deleteTitle} onClose={onClose}>
      <h2>{t.deleteTitle}</h2>
      <p>{t.deleteText(conversation.title || t.newConversation, erases)}</p>
      {conversation.loose && !conversation.aside && <p>{t.deleteLoose(conversation.folder)}</p>}
      {asides > 0 && <p>{t.deleteAsides(asides)}</p>}
      {lost && <p className="warning">{lost}</p>}
      <div className="actions">
        <button autoFocus onClick={onClose}>
          {t.cancel}
        </button>
        <button className="danger" disabled={lost === undefined} onClick={() => onDelete(!!lost)}>
          {lost ? t.deleteAll : t.delete}
        </button>
      </div>
    </Dialog>
  );
}

/** Puts a conversation in a group: one that exists, or a new one. */
export function Regroup(props: {
  conversation: Conversation;
  groups: string[];
  onChoose: (group: string) => void;
  onClose: () => void;
}) {
  const { conversation, groups, onChoose, onClose } = props;
  const [name, setName] = useState("");
  return (
    <Dialog label={t.groupTitle} onClose={onClose}>
      <h2>{t.groupTitle}</h2>
      {groups.length > 0 && (
        <div className="known">
          {groups.map((group) => (
            <button
              key={group}
              aria-pressed={group === conversation.group}
              onClick={() => onChoose(group)}
            >
              {group}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) onChoose(name.trim());
        }}
      >
        <input
          autoFocus
          value={name}
          maxLength={60}
          placeholder={t.newGroup}
          aria-label={t.newGroup}
          onChange={(event) => setName(event.target.value)}
        />
        <div className="actions">
          {conversation.group && (
            <button type="button" onClick={() => onChoose("")}>
              {t.ungroup}
            </button>
          )}
          <button type="button" onClick={onClose}>
            {t.cancel}
          </button>
          <button className="primary" disabled={!name.trim()}>
            {t.createGroup}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

type Fate = "none" | "over" | "branch" | "kept" | "unknown";

/** What archiving does of the separate copy of a conversation: the rules of `worktree::remove`. */
async function fateOf({ id, copy }: Conversation): Promise<Fate> {
  if (!copy) return "none";
  const { files, commits } = await api.unsaved(id);
  if (files > 0 || commits) return "kept";
  const plans = await api.mergePlan(id);
  return plans.some((plan) => plan.commits > 0) ? "branch" : "over";
}

/** Puts away at once the conversations opened from another one, and says what becomes of their copies. */
export function ArchiveSeveral(props: {
  /** The one they come from, when it is put away too. */
  whole: Conversation | null;
  children: Conversation[];
  working: (id: number) => boolean;
  onArchive: (ids: number[]) => void;
  onClose: () => void;
}) {
  const { whole, children, working, onArchive, onClose } = props;
  const all = whole ? [...children, whole] : children;
  const [fates, setFates] = useState<Record<number, Fate>>({});
  // Archiving stops an agent: one at work is only taken if the user says so.
  const [left, setLeft] = useState(() => children.map(({ id }) => id).filter(working));
  useEffect(() => {
    for (const item of all) {
      const say = (fate: Fate) => setFates((now) => ({ ...now, [item.id]: fate }));
      fateOf(item).then(say, () => say("unknown"));
    }
  }, [all.length]);
  const taken = all.map(({ id }) => id).filter((id) => !left.includes(id));
  return (
    <Dialog label={t.archiveTitle} onClose={onClose}>
      <h2>{t.archiveTitle}</h2>
      <p>{t.archiveText}</p>
      <ul className="to-archive">
        {all.map((item) => {
          const fate = fates[item.id];
          return (
            <li key={item.id}>
              <label className="check">
                <input
                  type="checkbox"
                  checked={!left.includes(item.id)}
                  disabled={item === whole}
                  onChange={({ target }) =>
                    setLeft(target.checked ? left.filter((id) => id !== item.id) : [...left, item.id])
                  }
                />
                <span>
                  {item.title || t.newConversation}
                  {working(item.id) && <small className="stops">{t.archiveWorking}</small>}
                  <small>{fate ? t.archiveFate[fate] : t.mergeReading}</small>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="actions">
        <button autoFocus onClick={onClose}>
          {t.cancel}
        </button>
        <button className="primary" disabled={taken.length === 0} onClick={() => onArchive(taken)}>
          {t.archive} ({taken.length})
        </button>
      </div>
    </Dialog>
  );
}

/** Shows what would change in the project, then brings the work there. */
export function Merge(props: {
  conversation: Conversation;
  /** Prepares a message to the agent. */
  onAsk: (text: string) => void;
  onMerged: () => void;
  onArchive: () => void;
  onClose: () => void;
}) {
  const { conversation, onAsk, onMerged, onArchive, onClose } = props;
  const [plans, setPlans] = useState<MergePlan[] | null>(null);
  const [step, setStep] = useState<"ready" | "busy" | "done">("ready");
  const [note, setNote] = useState<string | null>(null);
  const { id } = conversation;
  const look = () => api.mergePlan(id).then(setPlans, (reason) => setNote(String(reason)));
  useEffect(() => void look(), [id]);

  const merge = async (agreed: MergePlan[]) => {
    setStep("busy");
    setNote(null);
    try {
      await api.merge(id, agreed);
      setStep("done");
      onMerged();
    } catch (reason) {
      setNote(reason === "moved" ? t.mergeMoved : String(reason));
      await look();
      setStep("ready");
    }
  };
  const ask = (text: string) => {
    onClose();
    onAsk(text);
  };

  const all = plans ?? [];
  const several = all.length > 1;
  const work = all.filter(({ commits }) => commits > 0);
  const stuck = all.some(isStuck);
  /** Nothing is said of a repository where nothing happened. */
  const told = several ? all.filter((plan) => plan.commits > 0 || plan.uncommitted > 0) : all;
  const conflicts = all.filter((plan) => plan.conflicts.length > 0);
  /** Nothing is left there that is not in the project. */
  const over = all.length > 0 && all.every((plan) => plan.uncommitted === 0 && (step === "done" || plan.commits === 0));
  const request =
    conflicts.length > 0
      ? conflicts
          .map(({ into, folder }) => t.askConflicts(into, several ? baseName(folder) : null))
          .join("\n\n")
      : all.some(({ uncommitted }) => uncommitted > 0)
        ? several
          ? t.askCommits
          : t.askCommit
        : null;
  return (
    <Dialog label={t.merge} onClose={onClose} busy={step === "busy"}>
      <h2>{t.merge}</h2>
      {note && (
        <p className="notice failed" role="alert">
          {note}
        </p>
      )}
      {!plans && !note && <p className="hint">{t.mergeReading}</p>}
      {step === "done" &&
        work.map(({ folder, into }) => (
          <p key={folder} role="status">
            {several && <strong>{baseName(folder)} </strong>}
            {t.merged(into)}
          </p>
        ))}
      {plans && step !== "done" && (
        <>
          {told.length === 0 && <p>{t.mergeNothingAnywhere}</p>}
          {told.map((plan) => (
            <section key={plan.folder}>
              {several && <h3>{baseName(plan.folder)}</h3>}
              <MergeOne plan={plan} />
            </section>
          ))}
          {several && work.length > 1 && <p className="hint">{stuck ? t.mergeStuck : t.mergeTogether}</p>}
        </>
      )}
      {over && <p className="hint">{t.mergeOver}</p>}
      <div className="actions">
        <button autoFocus disabled={step === "busy"} onClick={onClose}>
          {step === "done" ? t.close : t.cancel}
        </button>
        {over && (
          <button
            className={step === "done" ? "primary" : undefined}
            onClick={() => {
              onClose();
              onArchive();
            }}
          >
            {t.archive}
          </button>
        )}
        {request && step === "ready" && <button onClick={() => ask(request)}>{t.askAgent}</button>}
        {!stuck && work.length > 0 && step !== "done" && (
          <button className="primary" disabled={step === "busy"} onClick={() => merge(all)}>
            {step === "busy" ? t.merging : t.merge}
          </button>
        )}
      </div>
    </Dialog>
  );
}

const isStuck = (plan: MergePlan) => plan.conflicts.length > 0 || plan.blocked.length > 0;

function MergeOne({ plan }: { plan: MergePlan }) {
  const stuck = isStuck(plan);
  return (
    <>
      {plan.commits === 0 && <p>{t.mergeNothing(plan.into)}</p>}
      {plan.conflicts.length > 0 && <p>{t.mergeConflicts(plan.into)}</p>}
      {plan.blocked.length > 0 && <p>{t.mergeBlocked}</p>}
      {!stuck && plan.commits > 0 && <p>{t.mergeText(plan.commits, plan.files.length, plan.into)}</p>}
      {plan.commits > 0 && plan.started && <p>{t.mergeStarted(plan.started, plan.into)}</p>}
      <ul className="merged">
        {stuck
          ? [...plan.conflicts, ...plan.blocked].map((path) => (
              <li key={path} title={path}>
                <span className="title">{path}</span>
              </li>
            ))
          : plan.files.map(({ path, added, removed }) => (
              <li key={path} title={path}>
                <span className="title">{path}</span>
                <span className="counts">
                  {!!added && <ins>+{added}</ins>}
                  {!!removed && <del>−{removed}</del>}
                </span>
              </li>
            ))}
      </ul>
      {plan.uncommitted > 0 && <p className="hint">{t.mergeUncommitted(plan.uncommitted)}</p>}
    </>
  );
}

/** Goes back to before a message, here or in a second conversation. */
export function GoBack(props: {
  conversation: Conversation;
  entry: Entry;
  onBack: () => void;
  onDuplicated: (copy: Conversation) => void;
  onClose: () => void;
}) {
  const { conversation, entry, onBack, onDuplicated, onClose } = props;
  const { id } = conversation;
  /** null when it is not known, undefined until it is read. */
  const [changes, setChanges] = useState<ChangesSince | null | undefined>();
  const [files, setFiles] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const look = () => api.changesFrom(id, entry.seq).then(setChanges, () => setChanges(null));
  useEffect(() => void look(), [id, entry.seq]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await work();
      onClose();
    } catch (reason) {
      setProblem(t.branchProblem(String(reason)));
      await look();
      setBusy(false);
    }
  };
  const back = () =>
    run(async () => {
      const wanted = files && changes ? changes.folders.map((part) => putBack(part)) : [];
      await api.rewind(id, entry.seq, wanted.filter(({ paths }) => paths.length > 0));
      onBack();
    });
  const duplicate = () =>
    run(async () => {
      const title = t.copyOf(conversation.title || t.newConversation);
      onDuplicated(await api.duplicate(id, entry.seq, title));
    });

  const changed = (changes?.folders ?? []).flatMap(({ folder, files }) =>
    files.map((file) => ({
      ...file,
      path: shown(`${folder}/${file.path}`, conversation.folders),
      key: `${folder}/${file.path}`,
    })),
  );

  return (
    <Dialog label={t.goBackTitle} onClose={onClose} busy={busy}>
      <h2>{t.goBackTitle}</h2>
      <p>{t.goBackText}</p>
      {changes === null && <p className="hint">{t.goBackNoFiles}</p>}
      {changed.length > 0 && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={files}
              disabled={busy}
              onChange={(event) => setFiles(event.target.checked)}
            />
            {t.goBackFiles(changed.length)}
          </label>
          <p className="hint">{t.goBackFilesNote}</p>
          <ul className="merged">
            {changed.map(({ key, path, added, removed }) => (
              <li key={key} title={key}>
                <span className="title">{relative(path, conversation.folder)}</span>
                <span className="counts">
                  {added > 0 && <ins>+{added}</ins>}
                  {removed > 0 && <del>−{removed}</del>}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {!conversation.copy && <p className="hint">{t.duplicateHereNote}</p>}
      {problem && (
        <p className="notice failed" role="alert">
          {problem}
        </p>
      )}
      <div className="actions">
        <button autoFocus disabled={busy} onClick={onClose}>
          {t.cancel}
        </button>
        {!conversation.copy && (
          <button disabled={busy} onClick={duplicate}>
            {t.duplicateHere}
          </button>
        )}
        <button className="primary" disabled={busy || changes === undefined} onClick={back}>
          {busy ? t.oneMoment : t.goBackConfirm}
        </button>
      </div>
    </Dialog>
  );
}
