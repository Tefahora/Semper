/**
 * The colour of each language that `project.rs` counts: most often the one that developers know it by.
 * They only help to recognize it. None is near mauve, which says that an agent waits.
 */
const COLOURS: Record<string, string> = {
  Rust: "#dea584",
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  Python: "#4b8bbe",
  "C#": "#2f9e2f",
  "C/C++": "#6b9fc4",
  Java: "#b07219",
  Kotlin: "#f18e33",
  Go: "#00add8",
  Swift: "#f05138",
  Ruby: "#b3302c",
  PHP: "#7a86b8",
  Dart: "#00b4ab",
  Lua: "#3b5bdb",
  Scala: "#c22d40",
  Zig: "#ec915c",
  HTML: "#e34c26",
  CSS: "#1fa6b8",
  Vue: "#41b883",
  Svelte: "#ff5c33",
  SQL: "#e3a008",
  Shell: "#89c651",
};
const OTHERS = "#8b949e";

export const colourOf = (language: string) => COLOURS[language] ?? OTHERS;

/** More would be a list, less than one percent is not seen in the bar. */
const SHOWN = 5;
const LEAST = 1;

/** In percent, the largest first. What is too small is together at the end, without a name. */
export function shares(languages: [string, number][]): { name: string; share: number }[] {
  const lines = languages.reduce((total, [, count]) => total + count, 0);
  if (lines === 0) return [];
  const all = languages.filter(([, count]) => count > 0).map(([name, count]) => ({ name, share: (100 * count) / lines }));
  const shown = all.filter(({ share }, index) => index < SHOWN && share >= LEAST);
  const rest = all.slice(shown.length);
  // Alone, it is as short to say its name.
  if (rest.length < 2) return all;
  return [...shown, { name: "", share: rest.reduce((total, { share }) => total + share, 0) }];
}
