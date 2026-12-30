/** What each word of a code is, for the editor and for all that shows code. Heavy: loaded with the first code. */
import { LanguageDescription, type Language } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import type { Tree } from "@lezer/common";
import { highlightTree, tagHighlighter, tags as t } from "@lezer/highlight";

/** Names that agents write, or ends of files, that the list of languages does not have. */
const OTHERS: Record<string, string> = {
  bat: "", plaintext: "", text: "", txt: "", console: "shell", csproj: "xml", golang: "go", json5: "json", jsonc: "json", props: "xml",
  shellsession: "shell", slnx: "xml", targets: "xml", xaml: "xml", zsh: "shell",
};

/** `name`: of a file, or of a language. */
export function find(name: string): LanguageDescription | null {
  const known = LanguageDescription.matchFilename(languages, name);
  if (known) return known;
  const end = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  const other = OTHERS[end] ?? end;
  if (!other) return null;
  return (
    (name.includes(".") && !OTHERS[end] ? null : LanguageDescription.matchLanguageName(languages, other, false)) ??
    LanguageDescription.matchFilename(languages, `a.${other}`)
  );
}

/** Three of them, `word`, `call` and `member`, only say how it is written: `sense` says more. The others are colours. */
const roles = tagHighlighter([
  { tag: t.comment, class: "comment" },
  { tag: t.docComment, class: "doc" },
  { tag: [t.keyword, t.processingInstruction], class: "keyword" },
  { tag: [t.string, t.monospace], class: "string" },
  { tag: t.regexp, class: "regex" },
  { tag: t.escape, class: "escape" },
  { tag: [t.number, t.bool, t.null, t.atom, t.unit, t.color], class: "number" },
  { tag: [t.function(t.propertyName), t.function(t.definition(t.propertyName)), t.macroName], class: "name" },
  { tag: [t.function(t.variableName), t.function(t.definition(t.variableName))], class: "call" },
  { tag: [t.typeName, t.className], class: "type" },
  { tag: t.tagName, class: "tag" },
  { tag: [t.attributeName, t.labelName, t.annotation, t.meta, t.link, t.url], class: "attribute" },
  { tag: [t.variableName, t.namespace], class: "word" },
  { tag: t.propertyName, class: "member" },
  { tag: t.derefOperator, class: "punctuation" },
  { tag: t.operator, class: "operator" },
  { tag: t.punctuation, class: "punctuation" },
  { tag: t.heading, class: "heading" },
  { tag: t.strong, class: "strong" },
  { tag: t.emphasis, class: "emphasis" },
  { tag: t.inserted, class: "added" },
  { tag: t.deleted, class: "removed" },
]);

/** There, a capital says that others can use it, not that it is a type. */
const CAPITALS = /^(C#|VB\.NET|Go)$/;
/** Their grammars say nothing of the brackets and the commas. */
const NO_SIGNS = /^(C#|VB\.NET|Dart|Groovy|Julia|Kotlin|Lua|Objective-C|Objective-C\+\+|PowerShell|R|Ruby|Scala|Swift)$/;
const CALL = /^(<[\w\s,.<>?[\]]*>)?\s*\(/;
const NAMES_CALL = /\b(def|fn|func|function|sub)\s+$/i;
/** Python writes its own types as any other word. */
const OWN = /^(bool|bytes|dict|float|frozenset|int|list|object|set|str|tuple)$/;
const NAMES_TYPE = /\b(class|struct|interface|record|enum|new|is|as|extends|implements)\s+$|\btypeof\s*\(\s*$/;

/**
 * What a word is, by how it is written and what stands around it: many grammars only say that it is a word.
 * `before` and `after`: the rest of its line.
 */
export function sense(word: string, before: string, after: string, language: string, called = false): string {
  const capital = /^_*[A-Z]/.test(word);
  const loud = /^_*[A-Z][A-Z0-9_]+$/.test(word);
  const inside = /(\.|[\w)\]]->)\s*$/.test(before);
  const free = CAPITALS.test(language);
  if (capital && NAMES_TYPE.test(before)) return "type";
  if (NAMES_CALL.test(before)) return "name";
  if (language === "Python" && !inside && OWN.test(word)) return "type";
  if (called || CALL.test(after)) {
    const attribute = free && /^\s*\[$/.test(before);
    return attribute || (capital && !loud && !free && !inside) ? "type" : "name";
  }
  if (capital && free) {
    if (loud && word.includes("_")) return "constant";
    const declares = /^(<[\w\s,.<>?[\]]*>)?\??(\[,*\])*\s+(?!(is|as|in|and|or|when)\b)[A-Za-z_@]/.test(after);
    const parent = /\b(class|struct|interface|record|where)\b.*[:,]\s*$/.test(before);
    const among = /[<,]\s*$/.test(before) && /^\??(\[\])*\s*[>,]/.test(after) && /<[^()]*$/.test(before);
    if (declares || parent || among || (!inside && /^(\.|<\w)/.test(after))) return "type";
    return "property";
  }
  if (inside) return "property";
  if (loud) return "constant";
  return capital ? "type" : "";
}

const NAMED = /^(VariableName|VariableDefinition|BoundIdentifier|Definition|DefName|Identifier)$/;
const TAKES = /^(ParamList|Parameter|Parameters|FormalParameter|SpreadParameter|ParameterDeclaration|ArrowFunction)$/;
/** Beyond, nothing that stands there says what the word is. */
const AROUND = 200;

/** Tells each piece that has a colour, from `from` to `to`. `read`: a part of the text. */
export function walk(
  tree: Tree,
  language: string,
  read: (from: number, to: number) => string,
  from: number,
  to: number,
  tell: (from: number, to: number, role: string) => void,
) {
  let done = from;
  const signs = (upTo: number) => {
    if (!NO_SIGNS.test(language) || upTo <= done) return;
    for (const { 0: found, index } of read(done, upTo).matchAll(/[()[\]{};,.]+/g))
      tell(done + index, done + index + found.length, "punctuation");
  };
  const taken = new Set<number>();
  tree.iterate({
    from,
    to,
    enter({ name, from, node }) {
      if (!NAMED.test(name) || !TAKES.test(node.parent?.name ?? "")) return;
      // What a parameter is worth is not one.
      if (!/^(AssignOp|Equals|Arrow|=|=>)$/.test(node.prevSibling?.name ?? "")) taken.add(from);
    },
  });
  highlightTree(
    tree,
    roles,
    (start, end, all) => {
      let role = all.slice(all.lastIndexOf(" ") + 1);
      if (role === "word" || role === "call" || role === "member") {
        const before = read(Math.max(0, start - AROUND), start);
        const after = read(end, end + AROUND);
        const line = before.slice(before.lastIndexOf("\n") + 1);
        const rest = after.split("\n", 1)[0]!;
        const word = read(start, end);
        if (taken.has(start)) role = /^(self|cls|this)$/.test(word) ? "" : "parameter";
        else if (role !== "member") role = sense(word, line, rest, language, role === "call");
        else role = CALL.test(rest) ? "name" : "property";
      }
      signs(start);
      done = end;
      if (role) tell(start, end, role);
    },
    from,
    to,
  );
  signs(to);
}

export interface Piece {
  text: string;
  /** What it is, as a class of `style.css`. */
  kind?: string;
}

/** Each line of a text in pieces. */
export function pieces(text: string, language: Language, name: string): Piece[][] {
  const lines: Piece[][] = [[]];
  let done = 0;
  const add = (to: number, kind?: string) => {
    if (to <= done) return;
    text.slice(done, to).split("\n").forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (part) lines.at(-1)!.push({ text: part, kind });
    });
    done = to;
  };
  const read = (from: number, to: number) => text.slice(from, to);
  walk(language.parser.parse(text), name, read, 0, text.length, (from, to, role) => {
    add(from);
    add(to, `code-${role}`);
  });
  add(text.length);
  return lines;
}
