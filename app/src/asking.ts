/** What a request of an agent is, in one sentence that anybody understands. What it says exactly is shown under it. */
import type { Permission } from "./api";
import { baseName } from "./state";
import { t } from "./strings";

/** A tool of a server, as most agents write it. */
const OF_SERVER = /^mcp__(.+?)__(.+)$/;

/** The name of a tool, when the title is only that. */
export function toolOf({ title, kind }: Pick<Permission, "title" | "kind">): { name: string; server?: string } | null {
  const [, server, name] = OF_SERVER.exec(title) ?? [];
  if (server && name) return { name, server };
  return (kind ?? "other") === "other" && /^[\w.-]+$/.test(title) ? { name: title } : null;
}

export function asked(permission: Permission): string {
  const { site, plan, diffs, kind, file } = permission;
  if (site) return t.siteTitle(site.site, site.access);
  if (plan) return t.approvePlan;
  const paths = new Set(diffs.map(({ path }) => path));
  if (paths.size > 1) return t.asks.changeMany(paths.size);
  if (diffs[0]) return (diffs[0].old === null ? t.asks.create : t.asks.change)(baseName(diffs[0].path));
  const tool = toolOf(permission);
  if (tool) return t.asks.use(tool.name);
  switch (kind) {
    case "execute":
      return t.asks.run;
    case "edit":
      return file ? t.asks.change(file) : t.asks.other;
    case "delete":
      return t.asks.remove(file);
    case "move":
      return t.asks.move(file);
    case "read":
      return t.asks.read(file);
    case "fetch":
      return t.asks.web;
    default:
      return t.asks.other;
  }
}
