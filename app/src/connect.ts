import type { ConnectorDraft, Reach } from "./api";

/** Words of a command line, with the quotes of the usual shells. */
export function words(line: string): string[] {
  const found = line.match(/(?:"[^"]*"|'[^']*'|[^\s"'])+/g) ?? [];
  return found.map((word) => word.replace(/"([^"]*)"|'([^']*)'/g, (_, a, b) => a ?? b));
}

/** The other way round, to be changed by the user. */
export function line(reach: Reach): string {
  if (reach.type === "address") return reach.url;
  return [reach.command, ...reach.args]
    .map((word) => (/^[^\s"']+$/.test(word) ? word : word.includes('"') ? `'${word}'` : `"${word}"`))
    .join(" ");
}

export function reach(text: string): Reach {
  const trimmed = text.trim();
  if (/^\w+:\/\//.test(trimmed)) return { type: "address", url: trimmed };
  const [command = "", ...args] = words(trimmed);
  return { type: "program", command, args };
}

export const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30)
    .replace(/-+$/, "");

/** An address or a command line that anyone would name that way. */
export function guess(reach: Reach): string {
  if (reach.type === "address") {
    const host = /^\w+:\/\/([^/:?#]+)/.exec(reach.url)?.[1] ?? "";
    return slug(host.replace(/^(mcp|api|www)\.|\.\w+$/g, "").replace(/^(mcp|api|www)\./, ""));
  }
  const bundle = reach.args.find((arg) => !arg.startsWith("-")) ?? reach.command;
  const parts = bundle.replace(/(.)@[^/@]*$/, "$1").split(/[\\/]/);
  // `@playwright/mcp` is named by its owner.
  const last = (parts.at(-1) === "mcp" && parts.at(-2)) || (parts.at(-1) ?? "");
  return slug(last.replace(/\.\w+$/, "").replace(/^(mcp-)?server-|^mcp-|-mcp(-server)?$/g, ""));
}

type Written = {
  command?: unknown;
  args?: unknown;
  env?: unknown;
  url?: unknown;
  headers?: unknown;
};

/** The settings that the page of a server gives to copy, whatever the program
 * they are made for. Null if it is something else. */
export function settings(text: string): ConnectorDraft[] | null {
  let all: unknown;
  try {
    all = JSON.parse(text);
  } catch {
    try {
      // Some pages leave the outer braces out.
      all = JSON.parse(`{${text}}`);
    } catch {
      return null;
    }
  }
  const inside = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);
  if (!inside(all)) return null;
  const holder = all.mcpServers ?? all.servers ?? (inside(all.mcp) ? (all.mcp.servers ?? all.mcp) : all);
  if (!inside(holder)) return null;
  const alone = "command" in holder || "url" in holder;
  const found = (alone ? [["", holder]] : Object.entries(holder)) as [string, unknown][];
  const drafts = found.flatMap(([name, value]): ConnectorDraft[] => {
    if (!inside(value)) return [];
    const { command, args, env, url, headers } = value as Written;
    const texts = (list: unknown) => (Array.isArray(list) ? list.map(String) : []);
    let made: Reach;
    if (typeof url === "string") made = { type: "address", url };
    else if (typeof command === "string") made = { type: "program", command, args: texts(args) };
    else if (Array.isArray(command)) {
      const [first = "", ...rest] = texts(command);
      made = { type: "program", command: first, args: rest };
    } else return [];
    const kept = made.type === "address" ? headers : (env ?? value.environment);
    const secrets = Object.entries(inside(kept) ? kept : {}).map(([key, secret]) => [key, String(secret)]);
    return [{ name: slug(name) || guess(made), reach: made, secrets: Object.fromEntries(secrets) }];
  });
  return drafts.length > 0 ? drafts : null;
}
