/** A file to show, as written by the agent: relative to the folder, or not. */
export interface FileLink {
  path: string;
  line?: number;
}

/** Reads `src/a.ts:12`, `src/a.ts#L12`, `C:\a.ts` or `file:///C:/a.ts`. */
export function fileLink(href: string): FileLink | null {
  let path = href;
  try {
    path = decodeURIComponent(href);
  } catch {
    // A lone "%" is part of the name.
  }
  path = path.replace(/^file:\/\/\//i, "");
  // One letter is a drive, more is another kind of link.
  if (/^[a-z][a-z0-9+.-]+:(?!\d)/i.test(path) || path.startsWith("#")) return null;
  const match = /^(.+?)(?::(\d+)(?:[:-]\d+)*|#L(\d+)\S*)?$/.exec(path);
  if (!match) return null;
  const line = Number(match[2] ?? match[3]);
  return line ? { path: match[1]!, line } : { path: match[1]! };
}

/** Finds the file of a project that words name: by its path, or by its name alone when only one has it. */
export function fileFinder(files: string[], folder: string): (words: string) => FileLink | null {
  const known = new Map<string, string | null>();
  // The copies where agents work apart are in a hidden folder: a part of a name never means one of them.
  const seen = files.filter((file) => !/(?:^|\/)\.[^/]*\//.test(file));
  for (const file of seen) {
    const name = file.slice(file.lastIndexOf("/") + 1).toLowerCase();
    known.set(name, known.has(name) ? null : file);
  }
  for (const file of files) known.set(file.toLowerCase(), file);
  const root = `${folder.replaceAll("\\", "/").replace(/\/+$/, "")}/`.toLowerCase();
  const name = root.slice(root.lastIndexOf("/", root.length - 2) + 1);
  /** Told from a folder of the project, such as `src/a.ts` for `app/src/a.ts`: when only one can be meant. */
  const under = (path: string) => {
    if (!/[^/]\/[^/]/.test(path) || /^(?:[a-z]:|\/|\.\.)/.test(path)) return null;
    const ends = seen.filter((file) => file.toLowerCase().endsWith(`/${path}`));
    return ends.length === 1 ? ends[0]! : null;
  };
  return (words) => {
    const link = fileLink(words);
    if (!link) return null;
    let path = link.path.replaceAll("\\", "/").replace(/^\.\//, "").toLowerCase();
    if (path.startsWith(root)) path = path.slice(root.length);
    // Told from the name of the project itself, as when two are compared.
    const inside = path.startsWith(name) && files.find((file) => file.toLowerCase() === path.slice(name.length));
    const found = known.get(path) ?? (under(path) || inside);
    return found ? { ...link, path: found } : null;
  };
}

/** The files that a line of a terminal names, and where: from the letter `from`, up to `to`. */
export interface Named {
  from: number;
  to: number;
  link: FileLink;
}

/** `src/a.ts:12:5`, `src/a.ts(12,5)`, `"C:\\my p\\a.py", line 12`: as tools write them. */
export function named(text: string, find: (words: string) => FileLink | null): Named[] {
  const found: Named[] = [];
  const words = /"([^"]+)"(?:, line (\d+))?|([^\s"'`<>|()[\]{},;=]+)(?:\((\d+)(?:,\d+)?\))?/g;
  for (const match of text.matchAll(words)) {
    const whole = match[1] ?? match[3]!;
    const name = whole.replace(/[:.]+$/, "");
    const line = Number(match[2] ?? match[4]);
    const link = name ? find(name) : null;
    if (!link) continue;
    const from = match.index + (match[1] === undefined ? 0 : 1);
    const to = line ? match.index + match[0].length : from + name.length;
    found.push({ from, to, link: line ? { ...link, line } : link });
  }
  return found;
}

const LANGUAGES: Record<string, string> = {
  cjs: "javascript",
  mjs: "javascript",
  cts: "typescript",
  mts: "typescript",
  csproj: "xml",
  htm: "xml",
  svg: "xml",
  toml: "ini",
  bat: "",
  md: "markdown",
  txt: "",
};

/** The name the code colouring knows, from the extension. */
export function language(path: string): string {
  const extension = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? "";
  return LANGUAGES[extension] ?? extension;
}
