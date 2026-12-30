import { baseName } from "./state";

// The build takes these only, not the hundreds of the package.
const drawn = import.meta.glob<string>(
  "../node_modules/material-icon-theme/icons/{astro,audio,c,certificate,cmake,console,cpp,csharp,css,dart,database,diff,docker,document,elixir,exe,file,font,git,go,gradle,graphql,h,haskell,hpp,html,image,java,javascript,json,julia,jupyter,kotlin,less,license,lock,log,lua,makefile,markdown,nodejs,pdf,perl,php,powerpoint,powershell,proto,python,r,react,react_ts,readme,ruby,rust,sass,scala,settings,svelte,svg,swift,table,terraform,toml,tsconfig,typescript,video,visualstudio,vite,vue,word,xml,yaml,zig,zip}.svg",
  { eager: true, import: "default", query: "?inline" },
);
const icons = new Map(Object.entries(drawn).map(([path, image]) => [baseName(path).slice(0, -4), image]));

/** Each icon, with the whole names and the ends of names that it stands for. */
const KINDS: Record<string, string> = {
  astro: "astro",
  audio: "mp3 wav ogg flac m4a",
  c: "c",
  certificate: "pem crt cer",
  cmake: "cmake cmakelists.txt",
  console: "sh bash zsh fish",
  cpp: "cpp cc cxx",
  csharp: "cs csx",
  css: "css",
  dart: "dart",
  database: "sql db sqlite sqlite3",
  diff: "diff patch",
  docker: "dockerfile compose.yaml compose.yml docker-compose.yaml docker-compose.yml .dockerignore",
  document: "txt",
  elixir: "ex exs",
  exe: "exe msi dll",
  font: "ttf otf woff woff2",
  git: ".gitignore .gitattributes .gitmodules",
  go: "go go.mod go.sum",
  gradle: "gradle",
  graphql: "graphql gql",
  h: "h",
  haskell: "hs",
  hpp: "hpp hh hxx",
  html: "html htm",
  image: "png jpg jpeg gif webp ico bmp avif",
  java: "java",
  javascript: "js mjs cjs",
  json: "json jsonc json5 jsonl",
  julia: "jl",
  jupyter: "ipynb",
  kotlin: "kt kts",
  less: "less",
  license: "license license.md license.txt",
  lock: "lock package-lock.json pnpm-lock.yaml",
  log: "log",
  lua: "lua",
  makefile: "makefile mk",
  markdown: "md mdx markdown",
  nodejs: "package.json",
  pdf: "pdf",
  perl: "pl pm",
  php: "php",
  powerpoint: "ppt pptx",
  powershell: "ps1 psm1 psd1 bat cmd",
  proto: "proto",
  python: "py pyi pyw",
  r: "r",
  react: "jsx",
  react_ts: "tsx",
  readme: "readme readme.md readme.txt",
  ruby: "rb gemfile rakefile",
  rust: "rs",
  sass: "scss sass",
  scala: "scala",
  settings: "ini cfg conf config env .env .editorconfig",
  svelte: "svelte",
  svg: "svg",
  swift: "swift",
  table: "csv tsv xls xlsx",
  terraform: "tf tfvars",
  toml: "toml",
  tsconfig: "tsconfig.json",
  typescript: "ts mts cts",
  video: "mp4 webm mov mkv avi",
  visualstudio: "sln slnx csproj vbproj fsproj",
  vite: "vite.config.ts vite.config.js",
  vue: "vue",
  word: "doc docx",
  xml: "xml xaml xsd xslt",
  yaml: "yaml yml",
  zig: "zig",
  zip: "zip 7z rar tar gz",
};
const known = new Map(Object.entries(KINDS).flatMap(([icon, ends]) => ends.split(" ").map((end) => [end, icon] as const)));

/** The name of the icon of a file: of its whole name first, then of its end. */
export function kindOf(path: string): string {
  const name = baseName(path).toLowerCase();
  const end = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1) : "";
  return known.get(name) ?? known.get(end) ?? "file";
}

/** What a file is, seen at once. Its name is always beside it. */
export const FileIcon = ({ path }: { path: string }) => (
  <img className="file-icon" src={icons.get(kindOf(path))} alt="" draggable={false} />
);

export const missing = () => [...Object.keys(KINDS), "file"].filter((icon) => !icons.get(icon));
