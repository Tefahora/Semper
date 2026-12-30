/*! Palettes One (Copyright (c) 2014 GitHub Inc.), Ayu (Copyright (c) 2016 Ike Ku) and Gruvbox
    (Pavel Pertsev), as the Zed editor adapts them. MIT license: see THIRD-PARTY.txt. */

/** Colours as their authors chose them, in "#rrggbb". `theme.ts` makes them readable. */
export interface Palette {
  name: string;
  mode: "light" | "dark";
  colours: Record<Colour, string>;
  /** Of a terminal: the 8 usual ones, then the 8 bright ones. */
  ansi: string[];
}
type Colour =
  | "frame" | "side" | "main" | "raised" | "fill" | "selected" | "line"
  | "ink" | "muted" | "accent" | "added" | "removed"
  | "keyword" | "string" | "number" | "name" | "type" | "property" | "operator" | "comment"
  | "word" | "constant" | "parameter" | "punctuation" | "attribute" | "tag" | "regex" | "escape" | "doc";

export const PALETTES: Palette[] = [
  {
    name: "One Dark",
    mode: "dark",
    colours: {
      frame: "#3b414d", side: "#2f343e", main: "#282c33", raised: "#2f343e",
      fill: "#363c46", selected: "#454a56", line: "#464b57", ink: "#dce0e5",
      muted: "#a9afbc", accent: "#74ade8", added: "#a1c181", removed: "#d07277",
      keyword: "#b477cf", string: "#a1c181", number: "#bf956a", name: "#73ade9",
      type: "#6eb4bf", property: "#d07277", operator: "#6eb4bf", comment: "#5d636f",
      constant: "#dfc184", parameter: "#d07277", punctuation: "#b2b9c6", attribute: "#74ade8",
      word: "#acb2be", tag: "#74ade8", regex: "#bf956a", escape: "#878e98", doc: "#878e98",
    },
    ansi: [
      "#282c34", "#e06c75", "#98c379", "#e5c07b", "#61afef", "#c678dd", "#56b6c2", "#abb2bf",
      "#636d83", "#ea858b", "#aad581", "#ffd885", "#85c1ff", "#d398eb", "#6ed5de", "#fafafa",
    ],
  },
  {
    name: "One Light",
    mode: "light",
    colours: {
      frame: "#dcdcdd", side: "#ebebec", main: "#fafafa", raised: "#ebebec",
      fill: "#dfdfe0", selected: "#cacaca", line: "#c9c9ca", ink: "#242529",
      muted: "#58585a", accent: "#5c78e2", added: "#669f59", removed: "#d36151",
      keyword: "#a449ab", string: "#649f57", number: "#ad6e25", name: "#5b79e3",
      type: "#3882b7", property: "#d3604f", operator: "#3882b7", comment: "#a2a3a7",
      constant: "#c18401", parameter: "#d3604f", punctuation: "#4d4f52", attribute: "#5c78e2",
      word: "#242529", tag: "#5c78e2", regex: "#ad6e26", escape: "#7c7e86", doc: "#7c7e86",
    },
    ansi: [
      "#000000", "#de3e35", "#3f953a", "#d2b67c", "#2f5af3", "#950095", "#0997b3", "#bbbbbb",
      "#000000", "#de3e35", "#3f953a", "#d2b67c", "#2f5af3", "#a00095", "#0bbcd6", "#ffffff",
    ],
  },
  {
    name: "Ayu Dark",
    mode: "dark",
    colours: {
      frame: "#313337", side: "#1f2127", main: "#0d1016", raised: "#1f2127",
      fill: "#2d2f34", selected: "#3e4043", line: "#3f4043", ink: "#bfbdb6",
      muted: "#8a8986", accent: "#5ac1fe", added: "#aad84c", removed: "#ef7177",
      keyword: "#ff8f3f", string: "#a9d94b", number: "#d2a6ff", name: "#ffb353",
      type: "#59c2ff", property: "#5ac1fe", operator: "#f29668", comment: "#5c6773",
      constant: "#d2a6ff", parameter: "#d2a6ff", punctuation: "#a6a5a0", attribute: "#5ac1fe",
      word: "#bfbdb6", tag: "#5ac1fe", regex: "#95e6cb", escape: "#8c8b88", doc: "#8c8b88",
    },
    ansi: [
      "#0d1016", "#ef7177", "#aad84c", "#feb454", "#5ac1fe", "#39bae5", "#95e5cb", "#bfbdb6",
      "#545557", "#83353b", "#567627", "#92582b", "#27618c", "#205a78", "#4c806f", "#fafafa",
    ],
  },
  {
    name: "Ayu Light",
    mode: "light",
    colours: {
      frame: "#dcddde", side: "#ececed", main: "#fcfcfc", raised: "#ececed",
      fill: "#dfe0e1", selected: "#cfd0d2", line: "#cfd1d2", ink: "#5c6166",
      muted: "#8b8e92", accent: "#3b9ee5", added: "#85b304", removed: "#ef7271",
      keyword: "#fa8d3e", string: "#86b300", number: "#a37acc", name: "#f2ad48",
      type: "#389ee6", property: "#3b9ee5", operator: "#ed9365", comment: "#abb0b6",
      constant: "#a37acc", parameter: "#a37acc", punctuation: "#73777b", attribute: "#3b9ee5",
      word: "#5c6166", tag: "#3b9ee5", regex: "#4bbf98", escape: "#898d90", doc: "#898d90",
    },
    ansi: [
      "#5c6166", "#ef7271", "#85b304", "#f1ad49", "#3b9ee5", "#55b4d3", "#4dbf99", "#fcfcfc",
      "#3b9ee5", "#febab6", "#c7d98f", "#fed5a3", "#abcdf2", "#b1d8e8", "#ace0cb", "#ffffff",
    ],
  },
  {
    name: "Ayu Mirage",
    mode: "dark",
    colours: {
      frame: "#464a52", side: "#353944", main: "#242835", raised: "#353944",
      fill: "#43464f", selected: "#53565d", line: "#53565d", ink: "#cccac2",
      muted: "#9a9a98", accent: "#72cffe", added: "#d5fe80", removed: "#f18779",
      keyword: "#ffad65", string: "#d4fe7f", number: "#dfbfff", name: "#ffd173",
      type: "#73cfff", property: "#72cffe", operator: "#f29e74", comment: "#5c6773",
      constant: "#dfbfff", parameter: "#dfbfff", punctuation: "#b4b3ae", attribute: "#72cffe",
      word: "#cccac2", tag: "#72cffe", regex: "#95e6cb", escape: "#9b9b99", doc: "#9b9b99",
    },
    ansi: [
      "#242835", "#f18779", "#d5fe80", "#fecf72", "#72cffe", "#5bcde5", "#95e5cb", "#cccac2",
      "#67696e", "#833f3c", "#75993c", "#937237", "#336d8d", "#2b6c7b", "#4c806f", "#fafafa",
    ],
  },
  {
    name: "Gruvbox Dark",
    mode: "dark",
    colours: {
      frame: "#4c4642", side: "#3a3735", main: "#282828", raised: "#3a3735",
      fill: "#494340", selected: "#5b524c", line: "#5b534d", ink: "#fbf1c7",
      muted: "#c5b597", accent: "#83a598", added: "#b7bb26", removed: "#fb4a35",
      keyword: "#fb4833", string: "#b8bb25", number: "#d3869b", name: "#b8bb25",
      type: "#fabd2e", property: "#ebdbb2", operator: "#8ec07c", comment: "#a89984",
      constant: "#fabd2e", parameter: "#ebdbb2", punctuation: "#a89984", attribute: "#83a598",
      word: "#ebdbb2", tag: "#8ec07c", regex: "#fe7f18", escape: "#c6b697", doc: "#c6b697",
    },
    ansi: [
      "#282828", "#cc241d", "#98971a", "#d79921", "#458588", "#b16286", "#689d6a", "#a89984",
      "#928374", "#fb4934", "#b8bb26", "#fabd2f", "#83a598", "#d3869b", "#8ec07c", "#fbf1c7",
    ],
  },
  {
    name: "Gruvbox Dark Hard",
    mode: "dark",
    colours: {
      frame: "#4c4642", side: "#393634", main: "#1d2021", raised: "#393634",
      fill: "#494340", selected: "#5b524c", line: "#5b534d", ink: "#fbf1c7",
      muted: "#c5b597", accent: "#83a598", added: "#b7bb26", removed: "#fb4a35",
      keyword: "#fb4833", string: "#b8bb25", number: "#d3869b", name: "#b8bb25",
      type: "#fabd2e", property: "#ebdbb2", operator: "#8ec07c", comment: "#a89984",
      constant: "#fabd2e", parameter: "#ebdbb2", punctuation: "#a89984", attribute: "#83a598",
      word: "#ebdbb2", tag: "#8ec07c", regex: "#fe7f18", escape: "#c6b697", doc: "#c6b697",
    },
    ansi: [
      "#282828", "#cc241d", "#98971a", "#d79921", "#458588", "#b16286", "#689d6a", "#a89984",
      "#928374", "#fb4934", "#b8bb26", "#fabd2f", "#83a598", "#d3869b", "#8ec07c", "#fbf1c7",
    ],
  },
  {
    name: "Gruvbox Dark Soft",
    mode: "dark",
    colours: {
      frame: "#4c4642", side: "#3b3735", main: "#32302f", raised: "#3b3735",
      fill: "#494340", selected: "#5b524c", line: "#5b534d", ink: "#fbf1c7",
      muted: "#c5b597", accent: "#83a598", added: "#b7bb26", removed: "#fb4a35",
      keyword: "#fb4833", string: "#b8bb25", number: "#d3869b", name: "#b8bb25",
      type: "#fabd2e", property: "#ebdbb2", operator: "#8ec07c", comment: "#a89984",
      constant: "#fabd2e", parameter: "#ebdbb2", punctuation: "#a89984", attribute: "#83a598",
      word: "#ebdbb2", tag: "#8ec07c", regex: "#fe7f18", escape: "#c6b697", doc: "#c6b697",
    },
    ansi: [
      "#282828", "#cc241d", "#98971a", "#d79921", "#458588", "#b16286", "#689d6a", "#a89984",
      "#928374", "#fb4934", "#b8bb26", "#fabd2f", "#83a598", "#d3869b", "#8ec07c", "#fbf1c7",
    ],
  },
  {
    name: "Gruvbox Light",
    mode: "light",
    colours: {
      frame: "#d9c8a4", side: "#ecddb4", main: "#fbf1c7", raised: "#ecddb4",
      fill: "#ddcca7", selected: "#c8b899", line: "#c8b899", ink: "#282828",
      muted: "#5f5650", accent: "#0b6678", added: "#797410", removed: "#9d0308",
      keyword: "#9d0006", string: "#79740e", number: "#8f3e71", name: "#79740e",
      type: "#b57613", property: "#282828", operator: "#427b58", comment: "#7c6f64",
      constant: "#b57613", parameter: "#282828", punctuation: "#665c54", attribute: "#0b6678",
      word: "#282828", tag: "#427b58", regex: "#af3a02", escape: "#5d544e", doc: "#5d544e",
    },
    ansi: [
      "#fbf1c7", "#cc241d", "#98971a", "#d79921", "#458588", "#b16286", "#689d6a", "#7c6f64",
      "#928374", "#9d0006", "#79740e", "#b57614", "#076678", "#8f3f71", "#427b58", "#282828",
    ],
  },
  {
    name: "Gruvbox Light Hard",
    mode: "light",
    colours: {
      frame: "#d9c8a4", side: "#ecddb5", main: "#f9f5d7", raised: "#ecddb5",
      fill: "#ddcca7", selected: "#c8b899", line: "#c8b899", ink: "#282828",
      muted: "#5f5650", accent: "#0b6678", added: "#797410", removed: "#9d0308",
      keyword: "#9d0006", string: "#79740e", number: "#8f3e71", name: "#79740e",
      type: "#b57613", property: "#282828", operator: "#427b58", comment: "#7c6f64",
      constant: "#b57613", parameter: "#282828", punctuation: "#665c54", attribute: "#0b6678",
      word: "#282828", tag: "#427b58", regex: "#af3a02", escape: "#5d544e", doc: "#5d544e",
    },
    ansi: [
      "#fbf1c7", "#cc241d", "#98971a", "#d79921", "#458588", "#b16286", "#689d6a", "#7c6f64",
      "#928374", "#9d0006", "#79740e", "#b57614", "#076678", "#8f3f71", "#427b58", "#282828",
    ],
  },
  {
    name: "Gruvbox Light Soft",
    mode: "light",
    colours: {
      frame: "#d9c8a4", side: "#ecdcb3", main: "#f2e5bc", raised: "#ecdcb3",
      fill: "#ddcca7", selected: "#c8b899", line: "#c8b899", ink: "#282828",
      muted: "#5f5650", accent: "#0b6678", added: "#797410", removed: "#9d0308",
      keyword: "#9d0006", string: "#79740e", number: "#8f3e71", name: "#79740e",
      type: "#b57613", property: "#282828", operator: "#427b58", comment: "#7c6f64",
      constant: "#b57613", parameter: "#282828", punctuation: "#665c54", attribute: "#0b6678",
      word: "#282828", tag: "#427b58", regex: "#af3a02", escape: "#5d544e", doc: "#5d544e",
    },
    ansi: [
      "#fbf1c7", "#cc241d", "#98971a", "#d79921", "#458588", "#b16286", "#689d6a", "#7c6f64",
      "#928374", "#9d0006", "#79740e", "#b57614", "#076678", "#8f3f71", "#427b58", "#282828",
    ],
  },
];
