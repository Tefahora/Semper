import { t } from "./strings";

/** What the user asked with the button of the page of a project: the message itself is for the agent. */
export function pageAsked(text: string): string | null {
  // The spaces of the languages may have changed since it was sent.
  const plain = (words: string) => words.replaceAll("\u00a0", " ");
  text = plain(text);
  if (text === plain(t.projectRequest)) return t.understand;
  const [before, between] = plain(t.blockRequest("\0", "\0")).split("\0") as [string, string];
  const end = text.indexOf(between, before.length);
  return text.startsWith(before) && end > 0 ? t.withValue(t.explainBlock, text.slice(before.length, end)) : null;
}
