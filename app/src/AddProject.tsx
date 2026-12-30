import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { api } from "./api";
import { Folder, Online, Project, Talk } from "./icons";
import { withoutGit } from "./notice";
import { t } from "./strings";

/** Every way to bring a project: what is on the PC, what is online, or nothing yet. */
export function AddProject(props: {
  /** Null under the title of a page that asks the same. */
  title: string | null;
  onFolder: () => void;
  /** It is on the PC now. */
  onAdded: (folder: string) => void;
  /** To begin without any. */
  onLoose?: () => void;
  /** Under the title of a page. */
  within?: boolean;
  /** Not yet: something else comes first. */
  waits?: boolean;
}) {
  const { title, onFolder, onAdded, onLoose, within, waits } = props;
  const [way, setWay] = useState<"online" | "new" | null>(null);
  const [parent, setParent] = useState("");
  useEffect(() => {
    api.projectsFolder().then(setParent, console.warn);
    // Leaving is giving up.
    return () => void api.stopDownload();
  }, []);
  const form = { parent, onParent: setParent, onBack: () => setWay(null), onAdded, within };
  if (way === "online") return <Address {...form} />;
  if (way === "new") return <Empty {...form} />;
  return (
    <section className="add-project">
      {title && (within ? <h2>{title}</h2> : <h1>{title}</h1>)}
      {waits && <p className="hint">{t.noAgent}</p>}
      <fieldset className="ways" disabled={waits}>
        <Way icon={<Folder />} name={t.fromFolder} note={t.fromFolderNote} onClick={onFolder} />
        <Way icon={<Online />} name={t.fromAddress} note={t.fromAddressNote} onClick={() => setWay("online")} />
        <Way icon={<Project />} name={t.newProject} note={t.newProjectNote} onClick={() => setWay("new")} />
        {onLoose && <Way icon={<Talk />} name={t.justTalk} note={t.justTalkNote} onClick={onLoose} />}
      </fieldset>
    </section>
  );
}

function Way(props: { icon: ReactNode; name: string; note: string; onClick: () => void }) {
  const { icon, name, note, onClick } = props;
  return (
    <button className="card" onClick={onClick}>
      {icon}
      <span className="lines">
        <strong>{name}</strong>
        <span>{note}</span>
      </span>
    </button>
  );
}

interface FormProps {
  parent: string;
  onParent: (parent: string) => void;
  onBack: () => void;
  onAdded: (folder: string) => void;
  within?: boolean;
}

/** The name of the way that was chosen, as it was on its card. */
function Title(props: { icon: ReactNode; name: string; within?: boolean }) {
  const Heading = props.within ? "h2" : "h1";
  return (
    <Heading>
      {props.icon}
      {props.name}
    </Heading>
  );
}

/** Only this way, without the others. */
export function FromAddress(props: Pick<FormProps, "onBack" | "onAdded">) {
  const [parent, setParent] = useState("");
  useEffect(() => {
    api.projectsFolder().then(setParent, console.warn);
    // Leaving is giving up.
    return () => void api.stopDownload();
  }, []);
  return <Address {...props} parent={parent} onParent={setParent} within />;
}

function Address({ parent, onParent, onBack, onAdded, within }: FormProps) {
  const [address, setAddress] = useState("");
  const { busy, problem, submit } = useAdding(async () => onAdded(await api.cloneRepository(address, parent)));
  return (
    <form className="add-project" onSubmit={submit}>
      <Title icon={<Online />} name={t.fromAddress} within={within} />
      <div className="row">
        <label htmlFor="address">{t.projectAddress}</label>
        <input
          id="address"
          value={address}
          placeholder="https://github.com/…"
          spellCheck={false}
          autoComplete="off"
          autoFocus
          disabled={busy}
          onChange={(event) => setAddress(event.target.value)}
        />
      </div>
      <Place parent={parent} disabled={busy} onParent={onParent} />
      <Problem text={problem} />
      <div className="actions">
        {busy ? (
          <>
            <span role="status">
              <span className="spinner" />
              {t.downloading}
            </span>
            <button type="button" onClick={() => void api.stopDownload()}>
              {t.stopDownload}
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={onBack}>
              {t.stepBack}
            </button>
            <button className="primary" disabled={!address.trim() || !parent}>
              {t.download}
            </button>
          </>
        )}
      </div>
    </form>
  );
}

function Empty({ parent, onParent, onBack, onAdded, within }: FormProps) {
  const [name, setName] = useState("");
  const { busy, problem, submit } = useAdding(async () => onAdded(await api.newProject(parent, name)));
  return (
    <form className="add-project" onSubmit={submit}>
      <Title icon={<Project />} name={t.newProject} within={within} />
      <div className="row">
        <label htmlFor="project-name">{t.projectName}</label>
        <input
          id="project-name"
          value={name}
          spellCheck={false}
          autoComplete="off"
          autoFocus
          disabled={busy}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <Place parent={parent} name={name.trim()} disabled={busy} onParent={onParent} />
      <Problem text={problem} />
      <div className="actions">
        <button type="button" disabled={busy} onClick={onBack}>
          {t.stepBack}
        </button>
        <button className="primary" disabled={busy || !name.trim() || !parent}>
          {t.createProject}
        </button>
      </div>
    </form>
  );
}

/** The folder that gets the one of the project, and the name of that one as it is written. */
function Place(props: { parent: string; name?: string; disabled: boolean; onParent: (parent: string) => void }) {
  const { parent, name, disabled, onParent } = props;
  return (
    <div className="row">
      <span>{t.putIn}</span>
      <div className="put-in">
        <Folder />
        <span className="path">
          {parent}
          {name && (
            <strong>
              {parent.endsWith("\\") ? "" : "\\"}
              {name}
            </strong>
          )}
        </span>
        <button
          type="button"
          className="quiet"
          disabled={disabled}
          onClick={async () => {
            const folder = await openDialog({ directory: true, title: t.putIn, defaultPath: parent });
            if (folder) onParent(folder);
          }}
        >
          {t.change}
        </button>
      </div>
    </div>
  );
}

function Problem({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p className="notice failed" role="alert">
      {text}
    </p>
  );
}

function useAdding(add: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem("");
    try {
      await add();
    } catch (reason) {
      if (reason !== "stopped") setProblem(t.projectProblem(withoutGit(String(reason)) ? t.noGit : String(reason)));
    } finally {
      setBusy(false);
    }
  };
  return { busy, problem, submit };
}
