/** What an action of an agent is called, and what it gave back. Each agent tells a part of it. */
import type { Tool } from "./api";

/** What it runs. Conversations of before only have it as the title, when the agent also says why. */
export const commandOf = ({ command, kind, title, about }: Tool): string | undefined =>
  command ?? (kind === "execute" && about && about !== title ? title : undefined);

/** A long line of several commands, one under the other. A line that ends so goes on for any shell: what is copied still runs. */
export function laidOut(command: string): string {
  if (command.includes("\n")) return command;
  // What is between quotes or escaped is left alone.
  return command.replace(/\\.|'[^']*'|"(?:\\.|[^"\\])*"|(;|&&|\|\|)\s+(?=\S)/g, (all, end?: string) => (end ? `${end}\n` : all));
}

/** Its name on one line. A command says why it runs, when the agent tells. */
export function nameOf(tool: Tool): string {
  const command = commandOf(tool);
  if (command && tool.about) return tool.about;
  // Only the name of the tool: what it looks for says more.
  if (tool.about && /^[\w.-]+$/.test(tool.title)) return `${tool.title} ${tool.about}`;
  return (tool.title || command || "").trim().split("\n", 1)[0]!;
}

/** What comes from a file or a program: never a text to lay out. */
const RAW = new Set(["read", "search", "execute"]);

/** What it gave back. Some agents first repeat there why they do it. */
export const outputOf = ({ output, about }: Tool): string => (output.trim() === about ? "" : output);

/** What it gave back, when it is to be shown as it is. null: the agent laid it out. */
export function rawOutput({ kind, output }: Tool): string | null {
  const [, , inside] = /^\s*(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n?\1\s*$/.exec(output) ?? [];
  if (inside !== undefined && !/^(`{3,}|~{3,})/m.test(inside)) return inside;
  return RAW.has(kind ?? "") ? output : null;
}
