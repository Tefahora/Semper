import { fenced } from "./complete";

/** Longer, a pasted text hides the message that it comes with. */
const LONG = { letters: 2000, lines: 25 };

export const lineCount = (text: string) => text.trimEnd().split("\n").length;
export const isLong = (text: string) => text.length > LONG.letters || lineCount(text) > LONG.lines;

/** What the user wrote, then the long texts they pasted: one text, for the agent and for the conversation. */
export const pack = (text: string, pasted: string[]): string =>
  [text, ...pasted.map((long) => fenced(long, "pasted"))].filter((part) => part.trim()).join("\n\n");

export function unpack(message: string): { text: string; pasted: string[] } {
  const pasted: string[] = [];
  const text = message.replace(/(?:^|\n\n)(`{3,})pasted\n([^]*?)\n\1(?=\n\n|$)/g, (_, _fence, long: string) => {
    pasted.push(long);
    return "";
  });
  return { text: pasted.length > 0 ? text.replace(/^\n+/, "") : text, pasted };
}
