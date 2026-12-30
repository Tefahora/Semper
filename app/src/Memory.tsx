import { useEffect, useState } from "react";
import { type Agent, api, type Draft, type Note } from "./api";
import { pageIcon } from "./icons";
import { Mark } from "./Mark";
import { isComplete, NoteFields } from "./NoteFields";
import { holds, LONG, Row, RowTools } from "./Rows";
import { agentBrand, baseName } from "./state";
import { t } from "./strings";
import { Switch } from "./Switch";

/** The notes that agents share. The user has the last word on each. */
export function Memory(props: {
  agents: Agent[];
  projects: string[];
  onError: (problem: string | null) => void;
}) {
  const { agents, projects, onError } = props;
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [off, setOff] = useState<string[]>([]);
  const [words, setWords] = useState("");
  /** The note being written: `id` is null for a new one. */
  const [open, setOpen] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const refresh = () =>
    api.memory().then(
      (memory) => {
        setNotes(memory.notes);
        setOff(memory.off);
      },
      (reason) => onError(String(reason)),
    );
  useEffect(() => void refresh(), []);
  const attempt = async (work: Promise<unknown>) => {
    try {
      await work;
      onError(null);
      return true;
    } catch (reason) {
      onError(t.noteProblem(String(reason)));
      return false;
    } finally {
      await refresh();
    }
  };
  const show = (next: typeof open) => {
    setOpen(next);
    setDeleting(false);
    onError(null);
  };

  const found = notes?.filter(
    (note) => note.id === open?.id || holds(words, note.title, note.text, note.project ?? ""),
  );

  const editor = open && (
    <form
      className="editor"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await attempt(api.saveNote(open.id, open.draft))) show(null);
      }}
    >
      <NoteFields
        note={open.draft}
        projects={projects}
        onChange={(draft) => setOpen({ ...open, draft })}
      />
      <div className="actions">
        {open.id !== null && (
          <button
            type="button"
            className={deleting ? "danger" : "quiet"}
            onClick={async () => {
              if (!deleting) setDeleting(true);
              else if (await attempt(api.deleteNote(open.id!))) show(null);
            }}
          >
            {deleting ? t.deleteNoteConfirm : t.deleteNote}
          </button>
        )}
        <button type="button" onClick={() => show(null)}>
          {t.cancel}
        </button>
        <button className="primary" disabled={!isComplete(open.draft)}>
          {t.save}
        </button>
      </div>
    </form>
  );

  return (
    <section className="skills memory">
      <p className="hint">{t.memoryNote}</p>
      <RowTools
        label={t.searchNotes}
        words={words}
        onWords={setWords}
        search={(notes?.length ?? 0) >= LONG}
      >
        <button onClick={() => show({ id: null, draft: { title: "", text: "", project: null } })}>
          {t.newNote}
        </button>
        <button onClick={() => api.showBrain().catch((reason) => onError(String(reason)))}>
          {t.openFolder}
        </button>
      </RowTools>
      {open?.id === null && editor}
      {notes?.length === 0 && !open && <p className="hint">{t.noNotes}</p>}
      {notes !== null && notes.length > 0 && found?.length === 0 && (
        <p className="hint">{t.noNoteFound}</p>
      )}
      <ul className="rows">
        {found?.map((note) =>
          note.id === open?.id ? (
            <li key={note.id}>{editor}</li>
          ) : (
            <Row
              key={note.id}
              icon={<pageIcon.memory />}
              name={note.title}
              about={note.text}
              onOpen={() =>
                show({
                  id: note.id,
                  draft: { title: note.title, text: note.text, project: note.project },
                })
              }
            >
              <span className="hint">{note.project ? baseName(note.project) : t.everyProject}</span>
            </Row>
          ),
        )}
      </ul>

      <h3>{t.whoRemembers}</h3>
      <ul className="rows">
        {agents.map((agent) => (
          <Row key={agent.id} icon={<Mark brand={agentBrand(agent)} />} name={agent.name}>
            <Switch
              label={agent.name}
              on={!off.includes(agent.id)}
              onChange={(on) => void attempt(api.setMemory(agent.id, on))}
            />
          </Row>
        ))}
      </ul>
    </section>
  );
}
