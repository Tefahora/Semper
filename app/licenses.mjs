import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

/** `npm run licenses`: the notices of every library that the installer holds, read from the libraries themselves. */
const NOTICE = /^(licen[cs]e|copying|notice|copyright|unlicense|third[-_]party)/i;
/** Those that come without a text, and where it is. Any other stops the installer. */
const ELSEWHERE = {
  "@lobehub/icons-static-svg": "THIRD-PARTY.txt",
  "agent-client-protocol": "LICENSE.txt, the same license",
  "agent-client-protocol-derive": "LICENSE.txt, the same license",
  "agent-client-protocol-schema": "LICENSE.txt, the same license",
  "alloc-stdlib": "with alloc-no-stdlib, of the same authors",
  oauth2: "THIRD-PARTY.txt",
  selectors: "with cssparser, the same license",
  "webview2-com": "THIRD-PARTY.txt",
  "webview2-com-macros": "THIRD-PARTY.txt",
  "webview2-com-sys": "THIRD-PARTY.txt",
};

/** The texts that a library comes with. Some keep them in a folder. */
function notices(folder) {
  return readdirSync(folder).flatMap((name) => {
    const file = path.join(folder, name);
    if (!NOTICE.test(name)) return [];
    if (statSync(file).isDirectory()) return readdirSync(file).map((inner) => readFileSync(path.join(file, inner), "utf8"));
    return [readFileSync(file, "utf8")];
  });
}

/** What the app is linked to on Windows: neither what builds it, nor what tests it. */
function crates() {
  const args = ["metadata", "--format-version", "1", "--locked", "--filter-platform", "x86_64-pc-windows-msvc"];
  const { packages, resolve } = JSON.parse(execFileSync("cargo", args, { cwd: "..", maxBuffer: 1 << 28 }));
  const nodes = new Map(resolve.nodes.map((node) => [node.id, node]));
  const seen = new Set();
  const visit = (id) => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const { pkg, dep_kinds } of nodes.get(id).deps) if (dep_kinds.some(({ kind }) => kind === null)) visit(pkg);
  };
  visit(packages.find(({ name }) => name === "semper-app").id);
  return packages
    .filter(({ id, source }) => seen.has(id) && source)
    .map((item) => ({ ...item, folder: path.dirname(item.manifest_path) }));
}

function modules() {
  const { packages } = JSON.parse(readFileSync("package-lock.json", "utf8"));
  return Object.entries(packages)
    .filter(([folder, { dev, devOptional }]) => folder && !dev && !devOptional && existsSync(folder))
    .map(([folder]) => {
      const { name, version, license, repository, homepage } = JSON.parse(readFileSync(path.join(folder, "package.json"), "utf8"));
      return { name, version, license, repository: homepage ?? repository?.url ?? repository, folder };
    });
}

/** The same text is written once, under all those it is for. */
const texts = new Map();
const alone = [];
const libraries = [...crates(), ...modules()].sort((a, b) => a.name.localeCompare(b.name));
const lines = libraries.map((library) => {
  const { name, version, license, repository, folder } = library;
  const own = notices(folder);
  if (!own.length && !(name in ELSEWHERE)) alone.push(`${name} (${license})`);
  for (const text of own) {
    const key = text.replace(/\r/g, "").trim();
    texts.set(key, [...(texts.get(key) ?? []), `${name} ${version}`]);
  }
  if (!license) throw new Error(`${name} does not say its license`);
  const where = ELSEWHERE[name] ? ` (its text: ${ELSEWHERE[name]})` : "";
  return `${name} ${version}: ${license}${repository ? `, ${repository}` : ""}${where}`;
});
if (alone.length) throw new Error(`No notice, look for one and tell it in ELSEWHERE: ${alone.join(", ")}`);
const parts = [...texts].map(([text, names]) => `${"=".repeat(80)}\n${names.join(", ")}\n\n${text}`);
mkdirSync("../target", { recursive: true });
writeFileSync(
  "../target/LIBRARIES.txt",
  `The libraries that Semper holds, their licenses, and where their source is.\n\n${lines.join("\n")}\n\n${parts.join("\n\n")}\n`,
);
console.log(`LIBRARIES.txt: ${libraries.length} libraries, ${texts.size} notices`);
