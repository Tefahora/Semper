/** What agents write in their answers beyond Markdown: framed notes, and a few HTML tags. Any other tag stays as written. */
interface Node {
  type: string;
  value?: string;
  children?: Node[];
  data?: { hName?: string; hProperties?: Record<string, string> };
}

const NOTES = ["note", "tip", "important", "warning", "caution"] as const;
export type Note = (typeof NOTES)[number];

const NOTE = new RegExp(`^\\[!(${NOTES.join("|")})\\]\\s*`, "i");
const INLINE = /^<(kbd|sub|sup)>$/i;
const OPEN = /^\s*<details(?:\s+open)?\s*>\s*<summary>([^]*?)<\/summary>([^]*)$/i;
const CLOSE = /^\s*<\/details>\s*$/i;
const plain = (html: string) => html.replace(/<\/?(?:b|strong|i|em|code)>/gi, "").trim();

const element = (hName: string, children: Node[]): Node => ({ type: "element", data: { hName }, children });
const words = (value: string): Node => ({ type: "text", value });

function note(node: Node) {
  const first = node.children?.[0];
  const start = first?.type === "paragraph" ? first.children?.[0] : undefined;
  const kind = start?.type === "text" ? NOTE.exec(start.value!) : null;
  if (!kind) return;
  start!.value = start!.value!.slice(kind[0].length);
  if (!start!.value) first!.children!.shift();
  if (!first!.children!.length) node.children!.shift();
  node.data = { hProperties: { dataNote: kind[1]!.toLowerCase() } };
}

/** The place of the tag that closes the one at `from`. */
function end(nodes: Node[], from: number, open: (html: string) => boolean, close: RegExp): number {
  let depth = 0;
  for (let at = from + 1; at < nodes.length; at++) {
    const { type, value = "" } = nodes[at]!;
    if (type !== "html") continue;
    if (open(value)) depth++;
    else if (close.test(value) && depth-- === 0) return at;
  }
  return -1;
}

function tags(nodes: Node[]): Node[] {
  const made: Node[] = [];
  for (let at = 0; at < nodes.length; at++) {
    const node = nodes[at]!;
    const html = node.type === "html" ? node.value! : "";
    if (/^<br\s*\/?>$/i.test(html)) {
      made.push({ type: "break" });
      continue;
    }
    const inline = INLINE.exec(html)?.[1]?.toLowerCase();
    if (inline) {
      const last = end(nodes, at, (other) => other.toLowerCase() === `<${inline}>`, new RegExp(`^</${inline}>$`, "i"));
      if (last > 0) {
        made.push(element(inline, tags(nodes.slice(at + 1, last))));
        at = last;
        continue;
      }
    }
    const [, title = "", rest = ""] = OPEN.exec(html) ?? [];
    const summary = plain(title);
    if (summary && !/[<>]/.test(summary)) {
      const head = element("summary", [words(summary)]);
      // All in one piece, without an empty line.
      const inside = plain(rest.replace(/<\/details>\s*$/i, ""));
      if (rest.trim() && /<\/details>\s*$/i.test(rest) && !/<\/?[a-z]/i.test(inside)) {
        made.push(element("details", [head, { type: "paragraph", children: [words(inside)] }]));
        continue;
      }
      const last = rest.trim() ? -1 : end(nodes, at, (other) => OPEN.test(other), CLOSE);
      if (last > 0) {
        made.push(element("details", [head, ...tags(nodes.slice(at + 1, last))]));
        at = last;
        continue;
      }
    }
    made.push(node);
  }
  return made;
}

function walk(node: Node) {
  if (!node.children) return;
  if (node.type === "blockquote") note(node);
  node.children = tags(node.children);
  node.children.forEach(walk);
}

export const blocks = () => walk;
