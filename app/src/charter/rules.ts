/**
 * The charter of Semper: what each colour, size, shape and icon means. The page (`npm run charter`) is made of it, and of
 * the real styles. The compiler refuses one that has no meaning here, and the tests refuse what goes against it.
 * To add something to the interface: first here, then in the interface.
 */
import type * as icons from "../icons";
import type { Move } from "../alive";
import type { Movable } from "../layout";
import type { colours } from "../theme";

export const IDEAS: [title: string, text: string][] = [
  ["Calm", "Almost everything is grey. A colour only appears to say something."],
  ["One sign, one meaning", "An icon or a colour means one thing only, everywhere."],
  ["Simple", "As few words, buttons and settings as possible. The rest is a click away."],
  ["Yours", "Themes, fonts, place of the panels, shortcuts: everything can be changed, and nothing is imposed on the agents."],
];

type Colour = keyof ReturnType<typeof colours>;

/** The colours that say something. */
export const SENSE = {
  accent: ["Blue", "It can be clicked, it is chosen, it is working, or it is new."],
  asks: ["Mauve", "Someone is waited for: most often, the agent waits for you. Nothing else, ever."],
  "added-ink": ["Green", "Added, or being written."],
  "removed-ink": ["Red", "An error, a limit that is reached, or what deletes or is deleted."],
} satisfies Partial<Record<Colour, [name: string, sense: string]>>;

/** Those that are only there to be under, around or written. */
const GROUND: Record<Exclude<Colour, keyof typeof SENSE>, string> = {
  frame: "The edge of the window",
  side: "The panels and the list",
  ground: "What goes together in the list",
  main: "The conversation",
  raised: "What goes above: menus, windows",
  fill: "A button, or hovering. Never a card: it has a line around it",
  selected: "The chosen line",
  line: "The edge of a panel, a card, a menu",
  "line-soft": "A line between two lines of a list",
  ink: "The text",
  muted: "The secondary text and the icons",
  "muted-selected": "The secondary text, on the chosen line",
  "accent-selected": "Blue, on the chosen line",
  "asks-selected": "Mauve, on the chosen line",
  bubble: "What you wrote",
  primary: "The main button, a switch that is on, what is filled of a bar",
  "on-primary": "The text on the main button",
  "asks-soft": "The background of a request of the agent",
  "on-asks": "The text on mauve",
  added: "The background of an added line",
  removed: "The background of a removed line, or of an error",
  code: "The background of code",
  keyword: "Code: word of the language",
  string: "Code: text",
  number: "Code: number",
  name: "Code: name of a function",
  type: "Code: type",
  property: "Code: property, tag, variable",
  operator: "Code: sign",
  comment: "Code: comment",
  word: "Code: any other word",
  constant: "Code: a value that never changes",
  parameter: "Code: what a function takes",
  punctuation: "Code: brackets, commas",
  attribute: "Code: attribute, label, link",
  tag: "Code: tag of a page",
  regex: "Code: pattern of a search",
  escape: "Code: special letter in a text",
  doc: "Code: comment that documents",
  "hue-1": "Diagram: the code of the project",
  "hue-2": "Diagram: its second group",
  "hue-3": "Diagram: what is kept, such as a database",
  "hue-4": "Diagram: what the project uses outside",
  "hue-5": "Diagram: its third group, or another service or store",
  "hue-6": "Diagram: its fourth group, or another service or store",
};
export const GROUNDS = Object.entries(GROUND);

/** Where the rarest colour may be: a word of the selector. */
export const ONLY: Partial<Record<Colour, RegExp>> = {
  asks: /need|attention|asking|decision|option|tint-wait/,
  "asks-soft": /attention|asking|decision/,
};

/** The scales of `style.css`, by the name of each step. */
export const TEXTS: Record<string, string> = {
  "text-1": "A detail: a time, a hint, the title of a group",
  "text-2": "What is used: a button, a list, a field, a table, code",
  "text-3": "What is read: a message, an answer, a title in a panel",
  "text-4": "The name of the app, the title of a window, a title in an answer",
  "text-5": "The title of a page, only once, or of an answer",
};
export const ROUNDS: Record<string, string> = {
  "round-1": "Inside: a key, a piece of code",
  "round-2": "A line of a list, a label",
  "round-3": "A button, a field, a message",
  "round-4": "A panel, a card, a menu",
  "round-5": "A window, the place to write",
};
export const LIFTS: Record<string, string> = {
  "lift-1": "A menu",
  "lift-2": "A window above",
};
export const SPACES = [2, 4, 6, 8, 12, 16, 20, 24];
export const WEIGHTS: [number, string][] = [
  [400, "What is read"],
  [500, "What can be done: a button, a name"],
  [600, "A title"],
];

type Lone = Exclude<keyof typeof icons, "panelIcon" | "pageIcon" | "kindIcon" | "noteIcon" | "commandIcon">;
export const ICONS: Record<Lone, string> = {
  Plus: "Add, or begin",
  Arrow: "Send",
  Later: "Send later",
  Microphone: "Dictate",
  Down: "Go to the end",
  Unknown: "An agent",
  Dots: "More actions",
  Chevron: "Opens",
  Unfold: "Show the lines that are hidden",
  Clip: "Attach a file",
  Close: "Close, take away",
  Folder: "A folder",
  NewFolder: "Add a folder",
  Twin: "A copy of the project",
  Line: "A Git branch",
  Project: "A project",
  Understand: "Understand a project",
  Online: "Internet",
  Sliders: "The settings",
  Arrange: "Organise a list",
  Talk: "A conversation, or a message to another one",
  Child: "A conversation opened from another one",
  Apart: "A side question",
  Ask: "The agent asks you a question",
  Larger: "Enlarge",
  Smaller: "Back to its size",
  Search: "Search",
  Go: "Go, continue",
  Reset: "Back as it was at first",
  Library: "The library",
  Beside: "Open beside",
  Back: "The page before",
  Rewind: "Go back to an earlier moment",
  Reload: "Reload",
  Server: "A server on this computer",
  Point: "Show the agent a part of what it made",
  Phone: "The width of a phone",
  Slate: "The width of a tablet",
  Screen: "The width of a computer",
  Full: "On the whole screen",
  Export: "Make a file for others",
  Start: "Start",
  Halt: "Stop",
  Permit: "The agent asks for your approval",
  Changed: "Changed files",
  Pencil: "Rename",
  Pin: "Pin",
  Tag: "Put in a group",
  Copy: "Copy, or make a copy",
  Archive: "Archive",
  Gauge: "Usage",
  Unarchive: "Take out of the archives",
  Home: "Home",
  Trash: "Delete",
  Reveal: "Show in the file explorer",
  Outside: "Open in another app",
  Reviewed: "Reviewed",
  Look: "See how it looks",
  Tree: "The folders of a project",
};
export const PANEL_ICONS: Record<Movable, string> = {
  conversations: "The list of conversations",
  project: "Understand a project",
  files: "The files",
  changes: "The changes",
  terminal: "The terminal",
  preview: "The preview of a site",
  artifacts: "The artifacts",
  diagram: "A diagram",
  aside: "A side question",
  beside: "A conversation",
};
export const PAGE_ICONS: Record<keyof typeof icons.pageIcon, string> = {
  general: "The settings",
  appearance: "The appearance",
  keys: "The shortcuts",
  memory: "The memory",
  skills: "The skills",
  tools: "The tools and services",
  agents: "An agent",
  security: "Security",
};
export const KIND_ICONS: Record<keyof typeof icons.kindIcon, string> = {
  page: "A page made by an agent",
  text: "A document",
  image: "A picture",
};
/** In grey: the word beside it says how serious it is. */
export const NOTE_ICONS: Record<keyof typeof icons.noteIcon, string> = {
  note: "Good to know",
  tip: "A tip",
  important: "Important",
  warning: "Warning",
  caution: "A risk",
};

/** These colours only help to recognize: they say nothing. */
export const RECOGNIZE = "Names of projects, languages and types of files have colours of their own. In a diagram, each group has its colour, whatever it means elsewhere: people are grey. A main link has the colour of who acts, the rest is thin and grey. Mauve arrows still mean that someone is waited for. An answer is dotted, a possible case is in a dotted frame. Between tables, ∞ is the side with many rows and 1 the side with only one. A state is a pill: a full dot where it begins, a dot in a ring where it ends. In an idea that adds to what is there, a block with a dotted edge has no code yet.";

/** When to use each thing. The page shows the real one beside it. */
export const THINGS = {
  primary: ["Main button", "Only one per screen: what one comes there to do."],
  button: ["Button", "Another action. “…”: something is still to be chosen."],
  quiet: ["Quiet button", "What helps without being the subject. In the bars, an icon with its name on hover."],
  danger: ["Red button", "What deletes, when it is being confirmed. Before that, the button is quiet."],
  field: ["Field", "The example says what to write."],
  project: ["Name of a project", "Each project has its own colour, that the user can change. It only helps to recognize it."],
  who: ["Who works", "The agent, then who makes its model: one logo when it is the same. A seller of models has its own logo, or the first letter of its name. The robot is only for an agent."],
  state: ["What happens in a conversation", "A ring that turns: its agent works. A mauve diamond: it waits for you. A blue dot: to read. Beside the time, never in the place of who works."],
  switch: ["Switch", "On or off, at once: nothing to save."],
  tip: ["Tip", "What a button without a word does, or the rest of what is cut. Never on a picture or a page, nor to repeat what is read there. It says nothing that must be known. Write `title`: `tips.ts` draws it."],
  counts: ["Changed lines", "Green and red, always in this order."],
  notice: ["Message", "A line on the left. In red, an error."],
} satisfies Record<string, [name: string, use: string]>;

export const MOTION =
  "Things move to show what just changed, or what an agent does. Never to decorate. While somebody dictates, a line draws their voice: Semper hears them. What moves without end goes by small steps, to spare the computer. Everything stops if the user asks for it, in Windows or in Semper.";

/**
 * The only thing that lives: the flower. While an agent thinks it is an iris, that tightens and opens by a quarter of a turn. Its petals become an object, that brings the sentence of the agent with it.
 * Large on the home page, it speaks for all the agents: still when none works, the same iris while one does,
 * the same question mark as soon as one waits (`iris.ts`). It opens once, with the app.
 */
export const MOVES: Record<Move, string> = {
  think: "The flower: it thinks",
  search: "A magnifying glass: it searches",
  read: "A book: it reads",
  write: "A pencil: it writes",
  run: "A terminal: it runs something",
  wait: "A question mark: it waits for you",
};

/** For everyone, whatever they see and use. */
export const ACCESS = [
  "Nothing is said by colour alone: a word, a sign or hovering says it too.",
  "A text has a contrast of 4.5 at least. A colour that speaks, 3.6. The outline of a field, 3.",
  "What is clicked is at least 24 px high.",
  "Everything can be done with the keyboard, and each button without text has a name.",
  "A disabled button says why on hover.",
];

/** One thing, one name, everywhere. */
export const NAMES: [name: string, thing: string][] = [
  ["Agent", "the program that works, such as Claude Code. Never a harness"],
  ["Provider", "who sells models to an agent, and is paid"],
  ["Changes", "what changed in the files"],
  ["Understand", "the page that explains a project"],
  ["Search", "find anything by its name"],
  ["Side question", "a question beside the conversation"],
  ["Opened from", "a conversation with a task from another one, where its result goes back"],
  ["Project", "one or several folders, opened in Semper. Never an environment nor a workspace"],
  ["No project", "a conversation that only has its own small folder"],
  ["Separate copy", "a project copied for a single conversation"],
  ["Trusted folder", "a folder where the agents may work"],
  ["Memory", "the notes that the agents share"],
];

/** What is said, and what is not. */
export const WORDS: [yes: string, no: string, why: string][] = [
  ["Understand this project", "Run the analysis", "say what you get, not what the machine does"],
  ["The agent waits for you", "User action required", "speak as to a person, informally where the language allows it"],
  ["Delete", "Are you sure you want to delete?", "a button says what it does"],
  ["Program not found. Settings → Agents shows how to install it.", "Oops, something went wrong!", "say what is wrong and what to do, without apologising"],
];

export const BEFORE = [
  "Does it already exist elsewhere in Semper? Then the same word, the same icon, the same place.",
  "Can it be taken away without anything missing?",
  "A colour? Only if it says one of the four things of this charter.",
  "A new icon? Its meaning is written here first, and no other has it already.",
  "Readable in every theme and in a narrow window? Understood without the colour, and with the keyboard?",
];
