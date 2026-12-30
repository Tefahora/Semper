import { expect, test } from "vitest";
import { noticeText } from "./notice";
import { t } from "./strings";

test("without Git, a notice says what to do and not what failed", () => {
  const problem = "Git is needed to follow changes, and could not be started: Git could not be started: program not found";
  expect(noticeText("untracked", problem)).toBe(t.notice("untracked", t.noGit));
  const gone = "Git is needed to follow changes, and could not be started: folder_gone";
  expect(noticeText("untracked", gone)).toBe(t.notice("untracked", t.folderGone));
  expect(noticeText("untracked", "disk full")).toContain("disk full");
});
