import { createContext, useContext, useEffect, useRef, useState } from "react";
import { api, type Conversation } from "./api";
import { BranchList } from "./Branch";
import { Chevron, Close, Copy, Folder, Project, Talk } from "./icons";
import { baseName } from "./state";
import { t } from "./strings";

/** The other folders of the project on screen, to show their files with a short name. */
export const OtherFolders = createContext<string[]>([]);
export const useOtherFolders = () => useContext(OtherFolders);

/** The other folders of a project, even when all its conversations have a copy of it. */
export function useFolders(project: string | null, conversations: Conversation[]): string[] {
  const [known, setKnown] = useState<{ project: string; folders: string[] } | null>(null);
  useEffect(() => {
    if (!project) return;
    let current = true;
    api.folders(project).then((folders) => current && setKnown({ project, folders }), console.warn);
    return () => {
      current = false;
    };
  }, [project, conversations]);
  return known?.project === project ? known.folders : [];
}

/** Where the agent works, in one button: the name of the project, then its folders when there are several,
    and its branch, to go to another one. A copy keeps its own: its work is brought back from there. */
export function Where(props: {
  id: number;
  project: string;
  /** It has no project, only a folder of its own. */
  loose: boolean;
  folder: string;
  folders: string[];
  copy?: Conversation["copy"] | undefined;
  /** The one the folder is on, when it is not a copy. */
  branch: string | null;
  busy: boolean;
  onBranch: (name: string, isNew: boolean) => void;
  onRemove?: ((folder: string) => void) | undefined;
}) {
  const { id, project, loose, folder, folders, copy, busy, onBranch, onRemove } = props;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = () => box.current?.hidePopover();
  const Icon = loose ? Talk : Project;
  const own = copy?.folders[0]?.branch;
  const branch = own ?? props.branch;
  const where = own ? t.apartWhere(own, folder) : branch ? t.folderWhere(branch, folder) : folder;
  const name = (
    <>
      <span className="name">{loose ? t.noProject : baseName(project)}</span>
      {branch && <span className="branch">({branch})</span>}
    </>
  );
  if (folders.length === 0 && !branch) return (
    <span title={where}>
      <Icon />
      {name}
    </span>
  );
  // Two conversations can be on the screen.
  const menu = `folders-${id}`;
  return (
    <>
      <button type="button" className="quiet folders-button" popoverTarget={menu} title={where}>
        <Icon />
        {name}
        {folders.length > 0 && <small>+{folders.length}</small>}
        <Chevron />
      </button>
      <div
        className="menu where-menu"
        id={menu}
        popover="auto"
        ref={box}
        onToggle={(event) => setOpen(event.newState === "open")}
      >
        {folders.length > 0 && (
          <div className="its-folders">
            <p>{t.folderCount(folders.length + 1)}</p>
            <span title={where}>
              <Folder />
              {name}
            </span>
            <Folders folders={folders} copy={copy} onRemove={onRemove} />
          </div>
        )}
        {own && <p>{t.apartWhere(own, folder)}</p>}
        {open && branch && !own && (
          <BranchList
            folder={folder}
            busy={busy}
            onGo={(name, isNew) => {
              close();
              if (isNew || name !== branch) onBranch(name, isNew);
            }}
          />
        )}
        {branch && (
          <div className="end-of-menu">
            <button
              type="button"
              onClick={() => {
                close();
                void navigator.clipboard.writeText(branch);
              }}
            >
              <Copy />
              {t.copyBranch}
            </button>
          </div>
        )}
      </div>
    </>
  );
}

/** The folders added to a project. Their agents work in them as in the first one. */
export function Folders(props: {
  folders: string[];
  copy?: Conversation["copy"] | undefined;
  /** Not from a separate copy: it keeps those it was made with. */
  onRemove?: ((folder: string) => void) | undefined;
}) {
  const { folders, copy, onRemove } = props;
  const about = (folder: string) => {
    const copied = copy?.folders.find(({ to }) => to === folder);
    if (!copied) return folder;
    return copied.branch ? t.apartWhere(copied.branch, folder) : t.notCopied(folder);
  };
  return folders.map((folder) => (
    <span className="added-folder" key={folder} title={about(folder)}>
      <Folder />
      <span>{baseName(folder)}</span>
      {onRemove && (
        <button
          type="button"
          className="quiet"
          title={t.removeFolder(baseName(folder))}
          aria-label={t.removeFolder(baseName(folder))}
          onClick={() => onRemove(folder)}
        >
          <Close />
        </button>
      )}
    </span>
  ));
}
