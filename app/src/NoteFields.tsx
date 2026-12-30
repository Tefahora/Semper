import type { Draft } from "./api";
import { baseName } from "./state";
import { t } from "./strings";

const LONGEST_TITLE = 120;
const LONGEST_TEXT = 4000;

/** What a note says, and for which project. */
export function NoteFields(props: {
  note: Draft;
  /** Folders the note may be about. */
  projects: string[];
  onChange: (note: Draft) => void;
}) {
  const { note, projects, onChange } = props;
  const known = projects.some((folder) => folder.toLowerCase() === note.project?.toLowerCase());
  const folders = note.project && !known ? [note.project, ...projects] : projects;
  const chosen = folders.find((folder) => folder.toLowerCase() === note.project?.toLowerCase());
  return (
    <div className="note">
      <input
        aria-label={t.noteTitle}
        placeholder={t.noteTitle}
        value={note.title}
        maxLength={LONGEST_TITLE}
        onChange={(event) => onChange({ ...note, title: event.target.value })}
      />
      <textarea
        aria-label={t.noteText}
        placeholder={t.noteText}
        value={note.text}
        maxLength={LONGEST_TEXT}
        onChange={(event) => onChange({ ...note, text: event.target.value })}
      />
      <label>
        {t.noteScope}
        <select
          value={chosen ?? ""}
          onChange={(event) => onChange({ ...note, project: event.target.value || null })}
        >
          <option value="">{t.everyProject}</option>
          {folders.map((folder) => (
            <option key={folder} value={folder} title={folder}>
              {baseName(folder)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export const isComplete = (note: Draft) => note.title.trim() !== "" && note.text.trim() !== "";
