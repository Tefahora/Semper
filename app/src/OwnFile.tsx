import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { api, type OwnFile as Read } from "./api";
import { Diff } from "./Diff";
import { baseName } from "./state";
import { t } from "./strings";

const Editor = lazy(() => import("./Editor"));

/** What was not saved, until the app closes. Never on the disk: these files may hold keys. */
const drafts = new Map<string, { text: string; version: string | null }>();

/** Why a JSON file could not be read by an agent. Agents allow comments, and a comma at the end. */
export function jsonProblem(text: string): string | null {
  const plain = text
    .replace(/("(?:\\.|[^"\\\n])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "$1")
    .replace(/("(?:\\.|[^"\\\n])*")|,(?=\s*[}\]])/g, "$1");
  try {
    if (plain.trim()) JSON.parse(plain);
    return null;
  } catch (reason) {
    return (reason as Error).message;
  }
}

/** A file where the user sets up an agent, or the one that they all get. */
export function OwnFile(props: {
  /** null: the one of every agent. */
  agent: string | null;
  path: string;
  onClose: () => void;
  onError: (problem: string | null) => void;
}) {
  const { agent, path, onClose, onError } = props;
  const [disk, setDisk] = useState<Read | null>(null);
  const [draft, setDraft] = useState(drafts.get(path));
  const [saving, setSaving] = useState(false);
  const read = useCallback(
    () => api.readOwn(agent, path).then(setDisk, (reason) => onError(String(reason))),
    [agent, path],
  );
  useEffect(() => void read(), [read]);

  const keep = (next: typeof draft) => {
    if (next) drafts.set(path, next);
    else drafts.delete(path);
    setDraft(next);
  };
  const leave = () => {
    onError(null);
    onClose();
  };
  const save = async (version: string | null) => {
    if (!draft || saving) return;
    const problem = /\.jsonc?$/.test(path) && jsonProblem(draft.text);
    if (problem) return onError(t.notJson(problem));
    setSaving(true);
    try {
      await api.writeOwn(agent, path, draft.text, version);
      keep(undefined);
      leave();
    } catch (reason) {
      onError(reason === "changed" ? null : t.notSaved(String(reason)));
      await read();
    }
    setSaving(false);
  };
  const conflict = disk && draft && draft.version !== disk.version;
  return (
    <section className="own-file">
      <h3>{baseName(path)}</h3>
      {agent && <p className="hint">{path}</p>}
      {disk?.locked && <p className="notice failed">{t.locked.format}</p>}
      {conflict && (
        <div className="conflict" role="alert">
          <p>{disk.version ? t.fileChanged : t.fileGone}</p>
          <Diff diff={{ path, old: disk.text, new: draft.text }} />
        </div>
      )}
      {disk?.locked && <pre>{disk.text}</pre>}
      {disk && !disk.locked && (
        <Suspense>
          <Editor
            path={path}
            text={draft?.text ?? disk.text}
            onChange={(text) => {
              const version = drafts.get(path)?.version ?? disk.version;
              keep(text === disk.text && version === disk.version ? undefined : { text, version });
            }}
            onSave={() => void save(drafts.get(path)?.version ?? null)}
          />
        </Suspense>
      )}
      <div className="actions">
        <button
          type="button"
          onClick={() => {
            keep(undefined);
            leave();
          }}
        >
          {conflict ? t.takeTheirs : draft ? t.discardEdit : t.close}
        </button>
        <button
          type="button"
          className="primary"
          disabled={!draft || !disk || saving}
          onClick={() => void save(conflict ? disk!.version : draft!.version)}
        >
          {conflict ? t.keepMine : t.save}
        </button>
      </div>
    </section>
  );
}
