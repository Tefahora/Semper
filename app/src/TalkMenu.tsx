import type { ReactNode, Ref } from "react";
import type { Conversation } from "./api";
import { Archive, Beside, Copy, Pencil, Pin, Project, Tag, Trash } from "./icons";
import { OpenWith } from "./OpenWith";
import { t } from "./strings";

/** What can be done with a conversation, from the list or from its title. */
export interface TalkActions {
  onRename: (id: number) => void;
  /** Without `group`, it stays in its own. */
  onArrange: (conversation: Conversation, pinned: boolean, group?: string) => void;
  onGroup: (conversation: Conversation) => void;
  onError: (error: string) => void;
  onArchive: (id: number, archived: boolean) => void;
  /** Missing when none was opened from it. */
  archiveChildren: (conversation: Conversation) => (() => void) | undefined;
  onMakeProject: (conversation: Conversation) => void;
  onDelete: (conversation: Conversation) => void;
  onDuplicate: (conversation: Conversation) => void;
  duplicating: boolean;
  /** Missing for one that is on the screen, or when there is nothing to be beside. */
  beside: (conversation: Conversation) => (() => void) | undefined;
}

export function TalkMenu(props: {
  id: string;
  target: Conversation | null;
  /** Its agent is at work. */
  working: boolean;
  actions: TalkActions;
  menu?: Ref<HTMLDivElement>;
  onToggle?: (open: boolean) => void;
  children?: ReactNode;
}) {
  const { id, target, working, actions, menu, onToggle, children } = props;
  const close = () => document.getElementById(id)?.hidePopover();
  const beside = target && actions.beside(target);
  const archiveChildren = target && actions.archiveChildren(target);
  const run = (work: () => void) => {
    close();
    work();
  };
  return (
    <div
      className="menu actions-menu"
      id={id}
      popover="auto"
      ref={menu}
      onToggle={(event) => onToggle?.(event.newState === "open")}
    >
      {target && !target.aside && (
        <>
          {beside && (
            <button title={t.besideHint} onClick={() => run(beside)}>
              <Beside />
              {t.beside}
            </button>
          )}
          <button onClick={() => run(() => actions.onRename(target.id))}>
            <Pencil />
            {t.rename}
          </button>
          <button onClick={() => run(() => actions.onArrange(target, !target.pinned))}>
            <Pin />
            {target.pinned ? t.unpin : t.pin}
          </button>
          <button onClick={() => run(() => actions.onGroup(target))}>
            <Tag />
            {t.group}
          </button>
          <button
            disabled={actions.duplicating || target.copy !== null || working}
            title={target.copy ? t.branchProblem("apart") : undefined}
            onClick={() => run(() => actions.onDuplicate(target))}
          >
            <Copy />
            {t.duplicate}
          </button>
          {target.loose && (
            <button title={t.makeProjectNote} onClick={() => run(() => actions.onMakeProject(target))}>
              <Project />
              {t.makeProject}
            </button>
          )}
          <hr />
          {!target.archived && (
            <>
              <OpenWith id={target.id} path={target.folder} onDone={close} onError={actions.onError} />
              <hr />
            </>
          )}
          {children}
          <button onClick={() => run(() => actions.onArchive(target.id, !target.archived))}>
            <Archive />
            {target.archived ? t.unarchive : t.archive}
          </button>
          {archiveChildren && (
            <button onClick={() => run(archiveChildren)}>
              <Archive />
              {t.archiveChildren}
            </button>
          )}
        </>
      )}
      {target && (
        <button className="deletes" onClick={() => run(() => actions.onDelete(target))}>
          <Trash />
          {t.delete}
        </button>
      )}
    </div>
  );
}
