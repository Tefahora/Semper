/** What an agent does now, said as it would say it. Its own words come first: we only fill in when it gives none. */
import type { Entry, Tool } from "./api";
import type { Move } from "./alive";
import { t } from "./strings";

export type Doing = Act | Calm;
interface Act {
  move: Move;
  tool: Tool;
  seq: number;
}
/** `write` here is to the user. `was`: what ended just before, most often too fast to be seen. */
interface Calm {
  move: "think" | "wait" | "write";
  /** Of the conversation, to make room. */
  sums?: true;
  was?: Act | undefined;
}

export const THINKS: Doing = { move: "think" };
export const WAITS: Doing = { move: "wait" };
export const SUMS: Doing = { move: "think", sums: true };

const MOVES: Record<string, Move> = {
  read: "read",
  fetch: "read",
  edit: "write",
  delete: "write",
  move: "write",
  search: "search",
  execute: "run",
  other: "run",
};
const over = ({ status }: Tool) => status === "completed" || status === "failed";

/** What a new entry of the conversation says of it. */
export function after(before: Doing, { kind, tool, seq }: Entry): Doing {
  const was = "tool" in before ? before : before.was;
  if (kind === "thought") return { move: "think", was };
  if (kind === "assistant") return { move: "write", was };
  if (!tool) return before;
  const act: Act = { move: MOVES[tool.kind ?? "other"] ?? "think", tool, seq };
  if (!over(tool)) return act;
  // Another action can still go on.
  return "tool" in before && before.seq !== seq ? before : { move: "think", was: act };
}

export function say(doing: Doing): string {
  if ("sums" in doing) return t.doing.sums;
  if (!("tool" in doing)) return doing.move === "write" ? t.doing.answer : t.doing[doing.move];
  const { kind, title, file, about } = doing.tool;
  switch (kind) {
    case "read":
      return t.doing.read(file);
    case "edit":
      return t.doing.write(file);
    case "delete":
      return t.doing.remove(file);
    case "move":
      return t.doing.move(file);
    case "search":
      return t.doing.search(about);
    case "fetch":
      return t.doing.fetch(about);
    case "execute":
      return about ?? t.doing.run;
    // Most often, another agent that it started: the title is the task.
    case "think":
      return title || t.doing.think;
    case "switch_mode":
      return t.doing.think;
    default:
      return title ? t.doing.use(title) : t.working;
  }
}
