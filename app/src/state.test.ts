import { expect, test } from "vitest";
import type { Change, Entry, Update, Work, Conversation } from "./api";
import type { ListOrder } from "./preferences";
import {
  againAt,
  brandsIn,
  changedFiles,
  group,
  pageBefore,
  IDLE,
  isBlank,
  isTurn,
  worthShowing,
  initialState,
  newsOf,
  NO_PROGRESS,
  NO_SETUP,
  reduce,
  sections,
  relative,
  summary,
  shorten,
  together,
  shown, type Action, childrenOf, families, reachable,
} from "./state";

const rest = { status: IDLE, setup: NO_SETUP, progress: NO_PROGRESS, later: [] };
const text = (seq: number, value: string): Entry => ({ seq, kind: "assistant", text: value });
const append = (offset: number, value: string): Update => ({
  type: "append",
  conversation: 1,
  seq: 1,
  offset,
  text: value,
});

test("text streamed while loading is neither lost nor doubled", () => {
  let state = reduce(initialState, { type: "select", id: 1 });
  state = reduce(state, { type: "updates", updates: [append(2, "c"), append(3, "d")] });
  state = reduce(state, { type: "loaded", id: 1, entries: [text(1, "abc")], ...rest });
  expect(state.entries?.[0]?.text).toBe("abcd");
});

test("other conversations do not leak into the current one", () => {
  let state = reduce(initialState, { type: "select", id: 2 });
  state = reduce(state, { type: "loaded", id: 1, entries: [text(1, "x")], ...rest });
  expect(state.entries).toBeNull();
  state = reduce(state, { type: "loaded", id: 2, entries: [], ...rest });
  state = reduce(state, {
    type: "updates",
    updates: [{ type: "entry", conversation: 1, entry: text(1, "x") }],
  });
  expect(state.entries).toEqual([]);
});

test("only completed actions count as changes", () => {
  const edit = (seq: number, status: string): Entry => ({
    seq,
    kind: "tool",
    text: "",
    tool: { title: "", status, output: "", diffs: [{ path: "C:\\p\\a.txt", old: null, new: "" }] },
  });
  const files = changedFiles([edit(1, "completed"), edit(2, "failed"), edit(3, "completed")]);
  expect(files).toHaveLength(1);
  expect(files[0]?.edits).toHaveLength(2);
});

test("paths are shown relative to the project only when inside it", () => {
  expect(relative("C:\\P\\src\\a.ts", "c:\\p\\")).toBe("src\\a.ts");
  expect(relative("C:\\P\\a\\b.ts", "C:\\P/a")).toBe("b.ts");
  expect(relative("C:\\project2\\a.ts", "C:\\project")).toBe("C:\\project2\\a.ts");
});

test("going back removes a message and what follows", () => {
  const entries = [text(1, "a"), text(2, "b"), text(3, "c")];
  const loaded = reduce(
    { ...initialState, current: 1 },
    { type: "loaded", id: 1, entries, ...rest },
  );
  const updates: Update[] = [{ type: "rewound", conversation: 1, seq: 2 }];
  expect(reduce(loaded, { type: "updates", updates }).entries).toEqual([entries[0]]);
});

test("the end is told once the other agents are done too, whatever still runs", () => {
  const work = (kind: Work["kind"], state: Work["state"]): Work => ({
    id: kind,
    kind,
    state,
    title: "",
    started: 0,
    ended: null,
    stoppable: true,
    step: "",
  });
  const live = { ...IDLE, live: true };
  const turn = { ...live, running: true };
  const helped = { ...live, background: [work("agent", "running"), work("command", "running")] };
  const served = { ...live, background: [work("agent", "ended"), work("command", "running")] };
  expect(newsOf(turn, helped)).toBe(null);
  expect(newsOf(helped, served)).toBe("finished");
});

test("agent steps are grouped between messages", () => {
  const entry = (seq: number, kind: Entry["kind"]): Entry => ({ seq, kind, text: "" });
  const kinds = ["user", "thought", "tool", "assistant", "tool"] as const;
  const groups = group(kinds.map((kind, seq) => entry(seq, kind)));
  expect(groups.map((item) => (Array.isArray(item) ? item.length : item.kind))).toEqual([
    "user",
    2,
    "assistant",
    1,
  ]);
});

test("a conversation that finishes elsewhere is unread until it is opened", () => {
  const status = (running: boolean): Update => ({
    type: "status",
    conversation: 1,
    status: { ...IDLE, running, live: true },
  });
  let state = reduce(initialState, { type: "select", id: 2 });
  state = reduce(state, { type: "updates", updates: [status(true), status(false)] });
  expect(state.unread).toEqual([1]);
  state = reduce(state, { type: "select", id: 1 });
  state = reduce(state, { type: "updates", updates: [status(true), status(false)] });
  expect(state.unread).toEqual([]);
});

test("renaming does not move a conversation, deleting the open one closes it", () => {
  const item = (id: number, title: string) => ({
    id,
    title,
    folder: "C:/p",
    folders: [],
    agent: "a",
    updatedAt: id,
    model: null,
    archived: false,
    loose: false,
    copy: null,
    pinned: false,
    group: "",
    origin: null,
    aside: false,
    explains: false,
    beside: null,
    child: false,
    empty: false,
    branch: null,
  });
  const updates = [item(1, "a"), item(2, "b"), item(1, "c")].map(
    (value): Update => ({ type: "conversation", value }),
  );
  let state = reduce(initialState, { type: "updates", updates });
  expect(state.conversations.map(({ title }) => title)).toEqual(["b", "c"]);
  state = reduce(state, { type: "select", id: 2 });
  state = reduce(state, { type: "updates", updates: [{ type: "deleted", conversation: 2 }] });
  expect(state.current).toBeNull();
  expect(state.conversations).toHaveLength(1);
});

test("news are worth one notification each", () => {
  const running = { ...IDLE, running: true, live: true };
  const asking = {
    ...running,
    questions: [{ id: 1, message: "", fields: [] }],
  };
  expect(newsOf(IDLE, running)).toBeNull();
  expect(newsOf(running, asking)).toBe("asking");
  expect(newsOf(asking, asking)).toBeNull();
  expect(newsOf(running, { ...IDLE, live: true })).toBe("finished");
  expect(newsOf(running, IDLE)).toBe("failed");
});

test("a conversation nobody wrote in is only shown for a project without another", () => {
  const item = (id: number, folder: string, empty: boolean) =>
    ({ id, folder, empty, copy: null, aside: false, explains: false, archived: false }) as Conversation;
  const all = [item(1, "C:/a", true), item(2, "C:/A", false), item(3, "C:/b", true)];
  expect(worthShowing(all).map(({ id }) => id)).toEqual([2, 3]);
  const loose = { ...item(4, "C:/d", true), loose: true };
  expect(worthShowing([loose])).toEqual([]);
});

test("pinned conversations come first, then groups, then projects", () => {
  const item = (id: number, folder: string, pinned = false, group = "") => ({
    id,
    title: "",
    folder,
    folders: [],
    agent: "a",
    updatedAt: -id,
    model: null,
    archived: false,
    loose: false,
    copy: null,
    pinned,
    group,
    origin: null,
    aside: false,
    explains: false,
    beside: null,
    child: false,
    empty: false,
    branch: null,
  });
  const told = (order: ListOrder, items: Conversation[], now?: number) =>
    sections(items, order, now).map(({ kind, name, items }) => [kind, name, items.map(({ id }) => id)]);
  const items = [
    item(1, "C:/a"),
    item(2, "C:/b", false, "Site"),
    item(3, "C:/b", true, "Site"),
    item(4, "C:/A"),
    item(5, "C:/c", false, "App"),
  ];
  const apart = [
    ["pinned", "", [3]],
    ["group", "App", [5]],
    ["group", "Site", [2]],
  ];
  expect(told({ by: "project", sort: "recent" }, items)).toEqual([...apart, ["project", "C:/a", [1, 4]]]);
  expect(told({ by: "none", sort: "recent" }, items)).toEqual([...apart, ["all", "", [1, 4]]]);

  // Those without a project are together, whatever their folder.
  const loose = [{ ...item(9, "C:/x"), loose: true }, item(10, "C:/a"), { ...item(11, "C:/y"), loose: true }];
  const project = ["project", "C:/a", [10]];
  expect(told({ by: "project", sort: "recent" }, loose)).toEqual([["loose", "", [9, 11]], project]);
  expect(told({ by: "project", sort: "name" }, loose)).toEqual([project, ["loose", "", [9, 11]]]);

  // By name, the projects keep their place whatever is recent.
  const others = [item(6, "D:/z/Beta"), item(7, "C:/Zoo"), item(8, "C:/alpha")];
  expect(told({ by: "project", sort: "name" }, others).map(([, name]) => name)).toEqual([
    "C:/alpha",
    "D:/z/Beta",
    "C:/Zoo",
  ]);
  const titled = others.map((one, index) => ({ ...one, title: ["b", "10", "2"][index]! }));
  expect(told({ by: "none", sort: "name" }, titled)).toEqual([["all", "", [8, 7, 6]]]);

  const now = new Date(2026, 2, 30, 9).getTime();
  const at = (id: number, day: number, hour: number) => ({
    ...item(id, "C:/a"),
    updatedAt: new Date(2026, 2, day, hour).getTime(),
  });
  const dated = [at(1, 30, 0), at(2, 29, 23), at(3, 29, 0), at(4, 23, 1), at(5, 1, 1), at(6, -5, 1)];
  expect(told({ by: "date", sort: "name" }, dated, now)).toEqual([
    ["date", "today", [1]],
    ["date", "yesterday", [2, 3]],
    ["date", "week", [4]],
    ["date", "month", [5]],
    ["date", "older", [6]],
  ]);
});

test("what every agent does is known, even off the screen", () => {
  const running = { ...IDLE, running: true, live: true };
  let state = reduce(initialState, {
    type: "updates",
    updates: [{ type: "status", conversation: 7, status: running }],
  });
  const since = state.work[7]?.since;
  expect(since).toBeGreaterThan(0);
  const entry: Entry = { seq: 2, kind: "tool", text: "", tool: { title: "npm test", status: "pending", diffs: [], output: "" } };
  state = reduce(state, { type: "updates", updates: [{ type: "entry", conversation: 7, entry }] });
  expect(state.work[7]).toEqual({ since, doing: { move: "run", tool: entry.tool, seq: 2 } });
  expect(state.entries).toBeNull();
});

test("the summary of a message has no Markdown", () => {
  const said = "## Done\n\n- **Two** files in `src`, see [the page](http://a.b).\n\n```js\nlet a_b = 1;\n```\nmy_file_name stays";
  expect(summary(said)).toBe("Done Two files in src, see the page. my_file_name stays");
});

test("a file of another folder of the project is shown with its name", () => {
  const folders = ["D:\\code\\Site"];
  expect(shown("d:/code/site/src/a.ts", folders)).toBe("Site/src/a.ts");
  expect(shown("src/a.ts", folders)).toBe("src/a.ts");
  expect(shown("D:/code/Site2/a.ts", folders)).toBe("D:/code/Site2/a.ts");
  expect(shorten("Read d:/code/site/a.ts, D:\\code\\Site2\\b", folders)).toBe(
    "Read Site/a.ts, D:\\code\\Site2\\b",
  );
});

test("the changes of all the folders have the names of the project", () => {
  const change = (path: string) => ({ path, added: 1, removed: 0 }) as unknown as Change;
  const part = (folder: string, path: string, zone: string) => ({
    folder,
    from: "",
    to: "",
    files: [change(path)],
    zones: [{ path: zone, size: 1, changes: [0] }],
  });
  const all = together([part("D:\\shop", "a.js", ""), part("D:\\api", "src/b.js", "src")], "D:\\shop");
  expect(all.files.map(({ path }) => path)).toEqual(["a.js", "D:/api/src/b.js"]);
  expect(all.zones.map(({ path, changes }) => [path, changes])).toEqual([
    ["", [0]],
    ["D:/api/src", [1]],
  ]);
});

test("questions and copies are under their conversation, on one level", () => {
  const item = (id: number, origin: number | null, more: Partial<Conversation> = {}) =>
    ({ id, origin, aside: false, explains: false, pinned: false, archived: false, group: "", ...more }) as Conversation;
  const { heads, under } = families([
    item(1, null),
    item(2, 1, { aside: true }),
    item(3, 1),
    item(4, 3, { aside: true }),
    item(5, 1, { pinned: true }),
    item(6, 9),
    item(7, 5, { aside: true }),
  ]);
  expect(heads.map(({ id }) => id)).toEqual([1, 5, 6]);
  expect(under.get(1)!.map(({ id }) => id)).toEqual([2, 3, 4]);
  expect(under.get(5)!.map(({ id }) => id)).toEqual([7]);
});

test("only the conversations opened from one are put away with it", () => {
  const item = (id: number, more: object) => ({ id, origin: 1, child: true, archived: false, ...more }) as Conversation;
  const all = [item(1, { origin: null, child: false }), item(2, {}), item(3, { archived: true }), item(4, { child: false, aside: true }), item(5, { origin: 2 })];
  expect(childrenOf(all, 1).map(({ id }) => id)).toEqual([2]);
});

test("a conversation opened from another is never blank, and its result begins a turn", () => {
  expect(isBlank({ empty: true, copy: null, aside: false, explains: false, child: true } as Conversation)).toBe(false);
  const entry = (kind: Entry["kind"], code?: string) => ({ seq: 1, kind, text: "", ...(code && { code }) });
  expect([entry("user"), entry("child", "turn"), entry("child"), entry("assistant")].map(isTurn)).toEqual([
    true,
    true,
    false,
    false,
  ]);
});

test("a question apart is read beside the conversation", () => {
  const entry = (seq: number, text: string): Entry => ({ seq, kind: "assistant", text });
  const opened = { status: IDLE, setup: { settings: [], commands: [] }, progress: { tasks: [], usage: null, next: null, replies: [] }, later: [] };
  const said = (conversation: number, offset: number, text: string): Action => ({
    type: "updates",
    updates: [{ type: "append", conversation, seq: 1, offset, text }],
  });
  const actions: Action[] = [
    { type: "select", id: 1 },
    { type: "loaded", id: 1, entries: [entry(1, "main")], ...opened },
    { type: "aside", id: 2 },
    said(2, 4, "!"),
    { type: "loaded", id: 2, entries: [entry(1, "side")], ...opened },
    said(1, 4, "?"),
  ];
  const state = actions.reduce(reduce, initialState);
  expect(state.entries![0]!.text).toBe("main?");
  expect(state.aside!.entries![0]!.text).toBe("side!");
  expect(reduce(state, { type: "select", id: 3 }).aside).toBeNull();
});

test("two conversations on the screen are both followed, and the user goes from one to the other", () => {
  const say = (conversation: number, value: string): Action => ({
    type: "updates",
    updates: [{ type: "entry", conversation, entry: text(9, value) }],
  });
  const ended = (conversation: number, running: boolean): Update => ({
    type: "status",
    conversation,
    status: { ...IDLE, live: true, running },
  });
  let state = [
    { type: "select", id: 1 },
    { type: "loaded", id: 1, entries: [], ...rest },
    { type: "beside", id: 2 },
    say(2, "early"),
    { type: "loaded", id: 2, entries: [], ...rest },
    say(1, "one"),
  ].reduce((now, action) => reduce(now, action as Action), initialState);
  expect([state.current, state.place, state.second!.id]).toEqual([2, "beside", 1]);
  expect([state.entries![0]!.text, state.second!.entries![0]!.text]).toEqual(["early", "one"]);
  state = reduce(state, { type: "updates", updates: [ended(1, true), ended(1, false)] });
  expect(state.unread).toEqual([]);

  // Choosing the one that is already there only goes to it.
  const there = reduce(state, { type: "select", id: 1 });
  expect([there.current, there.place, there.second!.id]).toEqual([1, "chat", 2]);
  expect(there.entries![0]!.text).toBe("one");
  // A third one takes the place of the one the user is not in.
  const third = reduce(there, { type: "beside", id: 3 });
  expect([third.current, third.place, third.second!.id]).toEqual([3, "beside", 1]);

  // The one that stays has the whole place, whichever leaves.
  for (const place of ["chat", "beside"] as const) {
    const left = reduce(state, { type: "leave", place });
    expect([left.current, left.place, left.second]).toEqual([place === "chat" ? 2 : 1, "chat", null]);
  }
  for (const gone of [1, 2]) {
    const left = reduce(state, { type: "updates", updates: [{ type: "deleted", conversation: gone }] });
    expect([left.current, left.place, left.second]).toEqual([3 - gone, "chat", null]);
  }
});

test("an account can be used again once every limit of a pool has started again", () => {
  const now = Date.parse("2030-01-01T00:00:00Z");
  const limit = (pool: string, percent: number, status: string, resetsAt: string | null) => ({
    pool, percent, status, resetsAt, label: null, window: null, toldAt: 0,
  });
  const short = limit("plan", 100, "exceeded", "2030-01-01T02:00:00Z");
  const week = limit("plan", 100, "exceeded", "2030-01-03T00:00:00Z");
  const model = limit("model", 100, "exceeded", "2030-01-02T00:00:00Z");
  const minute = 60_000;
  expect(againAt([], now)).toBeNull();
  expect(againAt([limit("plan", 90, "warning", "2030-01-01T02:00:00Z")], now)).toBeNull();
  expect(againAt([limit("plan", 100, "exceeded", null)], now)).toBeNull();
  expect(againAt([limit("plan", 100, "exceeded", "2029-12-31T00:00:00Z")], now)).toBeNull();
  expect(againAt([short, model], now)).toBe(Date.parse(short.resetsAt!) + minute);
  expect(againAt([short, week, model], now)).toBe(Date.parse(model.resetsAt!) + minute);
});

test("a long conversation is drawn from its end, a page at a time", () => {
  const entries = Array.from({ length: 30 }, (_, seq): Entry => (seq % 3 === 0 ? { seq, kind: "user", text: "" } : text(seq, "")));
  expect(pageBefore(entries, 2)).toBe(24);
  expect(pageBefore(entries, 4, 24)).toBe(12);
  expect(pageBefore(entries, 8, 12)).toBe(0);
  expect(pageBefore([text(4, "")], 2)).toBe(4);
  expect(pageBefore([], 2)).toBe(0);
});

test("all can be marked as read, and what comes after the end is noticed", () => {
  const before = { ...initialState, unread: [1, 2, 3] };
  expect(reduce(before, { type: "read", ids: [1, 3] }).unread).toEqual([2]);
  const entry: Entry = { seq: 7, kind: "changes", text: "{}" };
  expect(reduce(before, { type: "updates", updates: [{ type: "entry", conversation: 2, entry }] }).ends).toEqual({ 2: 7 });
});

test("a conversation shows its agent and the maker of its model, once when it is the same", () => {
  const agents = [{ id: "n", brand: "nunc" }, { id: "c", brand: "claude" }, { id: "x", brand: null }];
  const state = { ...initialState, overview: { agents } } as unknown as Parameters<typeof brandsIn>[0];
  const of = (agent: string, model: string | null) => brandsIn(state, { id: 1, agent, model } as Conversation);
  expect(of("n", "openrouter/anthropic/claude-opus-4.6")).toEqual({ agent: "nunc", model: "claude" });
  expect(of("c", "claude-opus-4.6")).toEqual({ agent: "claude", model: null });
  // What is not known is not guessed: the agent stands alone, or keeps its robot.
  expect(of("n", "mine/small")).toEqual({ agent: "nunc", model: null });
  expect(of("x", "gpt-5")).toEqual({ agent: null, model: "openai" });
});

test("an agent writes to the conversations that began, not to its own ones", () => {
  const item = (id: number, more: object) => ({ id, origin: null, child: false, aside: false, archived: false, empty: false, copy: null, ...more }) as Conversation;
  const all = [item(1, {}), item(2, {}), item(3, { child: true, origin: 1 }), item(4, { child: true, origin: 2 }), item(5, { aside: true }), item(6, { archived: true }), item(7, { empty: true })];
  expect(reachable(all, 1).map(({ id }) => id)).toEqual([2, 4]);
});
