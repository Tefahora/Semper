import { useEffect, useState } from "react";
import { api, type Branches } from "./api";
import { Line, Twin } from "./icons";
import { Picker } from "./Settings";
import { baseName } from "./state";
import { t } from "./strings";

/** Where the agent works: in the folder, or in a separate copy of the project, and on which
    Git branch. Chosen before the conversation begins. */
export function Apart(props: {
  project: string;
  /** The other folders of the project. */
  folders: string[];
  apart: boolean;
  /** The branch a copy starts from, if not the one the project is on. */
  from: string | null;
  onChange: (apart: boolean, from: string | null) => void;
  onError: (error: string | null) => void;
}) {
  const { project, folders, apart, from, onChange, onError } = props;
  const [git, setGit] = useState<Branches | null>(null);
  const [starts, setStarts] = useState<{ name: string; branch: string | null }[]>([]);
  const look = async () => {
    const [found, branches] = await Promise.all([api.branches(project), api.startingPoints(folders)]);
    setGit(found);
    setStarts(folders.map((folder, index) => ({ name: baseName(folder), branch: branches[index]! })));
  };
  useEffect(() => {
    const refresh = () => void look().catch(console.warn);
    refresh();
    // It may have been changed outside Semper.
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
    // The same folders may come in another list.
  }, [project, folders.join("|")]);
  if (!git) return null;
  if (!git.current && !starts.some(({ branch }) => branch)) {
    return (
      <span className="where-only" title={t.noGitNote}>
        {t.inFolder}
      </span>
    );
  }

  const all = [{ name: baseName(project), branch: git.current && (from ?? git.current) }, ...starts];
  const branch = all[0]!.branch;
  // Git opens a branch in one folder at a time.
  const offered = git.all.filter(({ elsewhere }) => apart || !elsewhere);
  const plain = { category: null, description: null };
  const go = async (name: string) => {
    onError(null);
    try {
      await api.switchBranch(project, name);
    } catch (reason) {
      onError(t.switchProblem(name, String(reason)));
    }
    await look();
  };
  return (
    <Picker
      name="where"
      icon={apart ? <Twin /> : <Line />}
      after={branch && <small>{branch}</small>}
      settings={[
        {
          id: "where",
          label: t.whereToWork,
          category: null,
          value: apart ? "copy" : "folder",
          options: [
            { value: "folder", label: t.inFolder, description: t.inFolderNote },
            { value: "copy", label: t.inCopy, description: t.apartNote(all) },
          ],
        },
        ...(offered.length > 0
          ? [
              {
                id: "branch",
                label: apart ? t.copyFrom : t.branch,
                category: null,
                value: branch ?? "",
                options: offered.map(({ name }) => ({ ...plain, value: name, label: name })),
              },
            ]
          : []),
      ]}
      onSet={(id, value) => {
        if (id === "where") onChange(value === "copy", null);
        else if (apart) onChange(true, value === git.current ? null : value);
        else void go(value);
      }}
    />
  );
}

/** The branch a folder is on now. It is looked at again when the user comes back to it. */
export function useBranch(folder: string | null, busy: boolean) {
  const [found, setFound] = useState<{ folder: string; branch: string | null } | null>(null);
  const look = () => {
    if (!folder) return;
    api.startingPoints([folder]).then(([branch]) => setFound({ folder, branch: branch ?? null }), console.warn);
  };
  useEffect(() => {
    look();
    window.addEventListener("focus", look);
    return () => window.removeEventListener("focus", look);
  }, [folder, busy]);
  return { branch: found && found.folder === folder ? found.branch : null, look };
}

/** The project is on another branch than when this conversation last worked. */
export function BranchMoved(props: { was: string; now: string; onBack: () => void }) {
  return (
    <div className="moved" role="status">
      <p>{t.branchMoved(props.was, props.now)}</p>
      <button className="quiet" onClick={props.onBack}>
        {t.backToBranch(props.was)}
      </button>
    </div>
  );
}
