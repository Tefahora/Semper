import { type KeyboardEvent, useEffect, useState } from "react";
import { api, type Branches } from "./api";
import { Plus } from "./icons";
import { t } from "./strings";

/** What is written as the name of a branch: Git takes no space in it. */
export const branchName = (words: string) => words.trim().replace(/\s+/g, "-");

/** Those that match, the one with this very name first, and whether a new one can have it. */
export function sought(all: Branches["all"], words: string) {
  const parts = words.toLowerCase().split(/\s+/);
  const name = branchName(words).toLowerCase();
  // One that is only online has the name of its site before it.
  const known = (branch: Branches["all"][number]) =>
    (branch.online ? branch.name.slice(branch.name.indexOf("/") + 1) : branch.name).toLowerCase();
  const found = all.filter(({ name }) => parts.every((part) => name.toLowerCase().includes(part)));
  return {
    // Git opens a branch in one folder at a time.
    found: found
      .filter(({ elsewhere }) => !elsewhere)
      .sort((a, b) => Number(known(b) === name) - Number(known(a) === name)),
    free: name !== "" && !all.some((branch) => known(branch) === name),
    elsewhere: all.some((branch) => branch.elsewhere && known(branch) === name),
  };
}

/** The arrows go from the field to the choices. Enter takes the first one. */
function keys(event: KeyboardEvent<HTMLElement>) {
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]:enabled')];
  if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
    event.preventDefault();
    items[0]?.click();
  }
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const index = items.indexOf(document.activeElement as HTMLElement);
  const next = index < 0 && step < 0 ? items.length - 1 : index + step;
  items[(next + items.length) % items.length]?.focus();
}

/** To go to another branch of a project, or to make one. */
export function BranchList(props: {
  folder: string;
  /** Its agent works: the branch cannot change under it. */
  busy: boolean;
  onGo: (name: string, isNew: boolean) => void;
}) {
  const { folder, busy, onGo } = props;
  const [git, setGit] = useState<Branches | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [words, setWords] = useState("");
  useEffect(() => {
    let shown = true;
    api.branches(folder).then((found) => shown && setGit(found), (reason) => shown && setProblem(t.agentProblem(String(reason))));
    return () => {
      shown = false;
    };
  }, [folder]);
  if (busy) return <p>{t.switchProblem("", "busy")}</p>;
  if (problem) return <p role="alert">{problem}</p>;
  const { found, free, elsewhere } = sought(git?.all ?? [], words);
  const name = branchName(words);
  return (
    <div className="branches" onKeyDown={keys}>
      <input
        type="search"
        autoFocus
        placeholder={t.findBranch}
        aria-label={t.findBranch}
        value={words}
        onChange={(event) => setWords(event.target.value)}
      />
      {elsewhere && <p className="hint">{t.branchElsewhere}</p>}
      <div role="menu" aria-label={t.branch}>
        {found.map(({ name }) => (
          <button
            key={name}
            type="button"
            role="menuitemradio"
            aria-checked={name === git?.current}
            onClick={() => onGo(name, false)}
          >
            {name}
          </button>
        ))}
        {git?.current && free && (
          <button type="button" role="menuitem" className="new-branch" onClick={() => onGo(name, true)}>
            <Plus />
            <strong>
              {t.newBranch(name)}
              <span>{t.newBranchFrom(git.current)}</span>
            </strong>
          </button>
        )}
      </div>
    </div>
  );
}
