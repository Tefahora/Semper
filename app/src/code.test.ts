import { expect, test } from "vitest";
import { between, colouring, learn } from "./code";
import { find } from "./grammar";
import { depth } from "./guides";

/** Every word that has a colour, as "word:role". */
async function roles(name: string, text: string) {
  await learn(name);
  const all = colouring(name)!(text)!.flat();
  return all.flatMap(({ text, kind }) => (kind && /\w/.test(text) ? [`${text}:${kind.slice(5)}`] : []));
}

test("the lines of a code keep their text, whatever goes over several of them", async () => {
  const text = 'def late(now):\n    """Two\n    lines"""\n    return now > 3\n';
  await learn("late.py");
  const lines = colouring("late.py")!(text)!;
  expect(lines.map((line) => line.map((piece) => piece.text).join("")).join("\n")).toBe(text);
  expect(lines[2]).toEqual([{ text: '    lines"""', kind: "code-string" }]);
  expect(lines[3]!.find(({ text }) => text === "return")?.kind).toBe("code-keyword");
});

test("Python: types, calls, parameters and constants", async () => {
  const found = await roles("a.py", "def late(self, parcel: Parcel, n=LIMIT) -> bool:\n    return Move(parcel.due).run(n)\n");
  expect(found).toEqual([
    "def:keyword", "late:name", "parcel:parameter", "Parcel:type", "n:parameter", "LIMIT:constant", "bool:type",
    "return:keyword", "Move:type", "due:property", "run:name",
  ]);
});

test("C#, whose grammar says little: a capital is not always a type", async () => {
  const found = await roles(
    "a.cs",
    [
      "public class Trend : Indicator {",
      "  private const int MAX_BARS = 3;",
      "  private EMA ema;",
      "  protected override void OnBarUpdate() {",
      "    if (Close[0] > ema[0]) Print(Math.Max(1, Bars.Count));",
      "    var all = new List<Trend>();",
    ].join("\n"),
  );
  const of = (word: string) => found.filter((item) => item.startsWith(`${word}:`)).map((item) => item.split(":")[1]);
  expect(of("Trend")).toEqual(["type", "type"]);
  expect(of("Indicator")).toEqual(["type"]);
  expect(of("MAX_BARS")).toEqual(["constant"]);
  expect(of("EMA")).toEqual(["type"]);
  expect(of("OnBarUpdate")).toEqual(["name"]);
  expect(of("Close")).toEqual(["property"]);
  expect(of("Print")).toEqual(["name"]);
  expect(of("Math")).toEqual(["type"]);
  expect(of("Count")).toEqual(["property"]);
  expect(of("List")).toEqual(["type"]);
});

test("TypeScript and a web page", async () => {
  const found = await roles("a.ts", "const MAX = 3;\nexport const go = (a: Foo) => new Bar(a.name).run(MAX);\n");
  expect(found).toEqual([
    "const:keyword", "MAX:constant", "3:number", "export:keyword", "const:keyword", "a:parameter", "Foo:type",
    "new:keyword", "Bar:type", "name:property", "run:name", "MAX:constant",
  ]);
  expect(await roles("a.html", '<p class="x">y</p><script>let n = 1</script>')).toEqual(
    expect.arrayContaining(["p:tag", "class:attribute", "let:keyword", "1:number"]),
  );
});

test("languages are found by file or by the name that agents write", async () => {
  const names = ["a.cs", "csharp", "cs", "py", "bash", "console", "jsonc", "a.csproj", "yml", "a.toml", "Dockerfile", "golang"];
  expect(names.map((name) => find(name)?.name)).toEqual([
    "C#", "C#", "C#", "Python", "Shell", "Shell", "JSON", "XML", "YAML", "TOML", "Dockerfile", "Go",
  ]);
  for (const name of ["a.unknown", "text", "a.txt", "LICENSE", ""]) expect(find(name), name).toBeNull();
  await learn("a.unknown");
  expect(colouring("a.unknown")).toBeNull();
});

test("a part of a line keeps the colours", () => {
  const line = [{ text: "return", kind: "k" }, { text: " now" }];
  expect(between(line, 3, 8)).toEqual([{ text: "urn", kind: "k" }, { text: " n", kind: undefined }]);
});

test("the depth of a line, with spaces and tabs", () => {
  expect(["a", "  a", "\ta", "  \ta", "   ", ""].map((line) => depth(line, 4))).toEqual([0, 2, 4, 4, null, null]);
});
