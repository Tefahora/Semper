import { t } from "./strings";

/** Git is not on this computer. */
export const withoutGit = (problem: string) => problem.includes("Git could not be started");

/** Why the changes of a folder are not known, in the language of the user. */
export function changesProblem(problem: string): string {
  if (problem.includes("folder_gone")) return t.folderGone;
  return withoutGit(problem) ? t.noGit : problem;
}

/** What a notice says, in the language of the user. */
export function noticeText(code: string | undefined, text: string): string {
  if (code === "failed") return t.notice(code, t.agentProblem(text));
  if (code === "untracked") return t.notice(code, changesProblem(text));
  return (code === "ended" && t.endedWhy[text]) || t.notice(code, text.replace("this folder holds too many files", t.tooManyFiles));
}
