/** What the user is typing right before the caret: a `/command` or an `@file`. */
interface Trigger {
  kind: "command" | "file";
  query: string;
  start: number;
}

export function trigger(text: string, caret: number): Trigger | null {
  const before = text.slice(0, caret);
  const command = /^\/(\S*)$/.exec(before);
  if (command) return { kind: "command", query: command[1]!, start: 0 };
  const file = /(?:^|\s)@(\S*)$/.exec(before);
  if (file) return { kind: "file", query: file[1]!, start: caret - file[1]!.length - 1 };
  return null;
}

/** A file, as the message names it. */
export const mention = (path: string) => `@${/\s/.test(path) ? `"${path}"` : path}`;

/** Puts words where the caret is, apart from those around it. */
export function insert(text: string, caret: number, words: string) {
  const before = text.slice(0, caret);
  const start = before + (before === "" || /\s$/.test(before) ? "" : " ") + words + " ";
  return { text: start + text.slice(caret).replace(/^ /, ""), caret: start.length };
}

export function complete(text: string, caret: number, at: Trigger, value: string) {
  const word = `${at.kind === "file" ? mention(value) : `/${value}`} `;
  return {
    text: text.slice(0, at.start) + word + text.slice(caret).trimStart(),
    caret: at.start + word.length,
  };
}

/** Best matches first: name starts with the query, name contains it, anything contains it. */
export function search<T>(items: T[], query: string, name: (item: T) => string, limit = 50): T[] {
  const wanted = query.toLowerCase();
  const ranks: [T[], T[], T[]] = [[], [], []];
  for (const item of items) {
    const label = name(item).toLowerCase();
    const whole = typeof item === "string" ? item.toLowerCase() : label;
    if (label.startsWith(wanted)) ranks[0].push(item);
    else if (label.includes(wanted)) ranks[1].push(item);
    else if (whole.includes(wanted)) ranks[2].push(item);
  }
  return ranks.flat().slice(0, limit);
}

/** Known files the text refers to with `@`. */
export function mentioned(text: string, files: string[]): string[] {
  const known = new Set(files);
  const found = new Set<string>();
  for (const [, quoted, plain] of text.matchAll(/(?:^|\s)@(?:"([^"]+)"|(\S+))/g)) {
    const path = quoted ?? plain!;
    const match = [path, path.replace(/[.,;:!?)]+$/, "")].find((item) => known.has(item));
    if (match) found.add(match);
  }
  return [...found];
}

/** A code block that ends where it should, whatever it holds. */
export function fenced(text: string, language = ""): string {
  let fence = "```";
  while (text.includes(fence)) fence += "`";
  return `${fence}${language}\n${text}\n${fence}`;
}
