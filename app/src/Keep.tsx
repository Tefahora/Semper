import type { Draft, Permission } from "./api";
import { pageIcon } from "./icons";
import { useKept } from "./kept";
import { isComplete, NoteFields } from "./NoteFields";
import { shortcut } from "./shortcuts";
import { t } from "./strings";

/** A note that the agent wants to keep. The user may change it first. */
export function Keep(props: {
  permission: Permission & { note: NonNullable<Permission["note"]> };
  /** How many other decisions wait. */
  more: number;
  project: string;
  onKeep: (note: Draft) => void;
  onRefuse: () => void;
}) {
  const { permission, more, project, onKeep, onRefuse } = props;
  const { replaces, ...proposed } = permission.note;
  const [note, setNote] = useKept<Draft>(JSON.stringify(permission), proposed);
  return (
    <section className="decision" aria-label={t.keepTitle} role="alert">
      <header>
        <pageIcon.memory />
        <strong>{t.keepTitle}</strong>
        {more > 0 && <span>{t.permissionMore(more)}</span>}
      </header>
      <div className="request">
        <NoteFields note={note} projects={[project]} onChange={setNote} />
        {replaces && (
          <p className="before">
            {t.replaces} {replaces.text}
          </p>
        )}
        <p className="hint">{t.keepNote}</p>
      </div>
      <footer>
        <button className="primary" title={shortcut("allow")} data-answer="allow" disabled={!isComplete(note)} onClick={() => onKeep(note)}>
          {t.keep}
        </button>
        <button title={shortcut("reject")} data-answer="reject" onClick={onRefuse}>{t.reject}</button>
      </footer>
    </section>
  );
}
