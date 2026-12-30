import { expect, test } from "vitest";
import type { Conversation, Provider, Setting } from "./api";
import { brandOfSeller } from "./brands";
import { byMaker, modelOf, recentModels, search, sellersOf, toAdd } from "./sellers";

const models = (...options: [value: string, label: string, group?: string][]): Setting[] => [
  { id: "model", label: "Model", category: "model", value: "", options: options.map(([value, label, group]) => ({ value, label, description: null, group: group ?? null })) },
];

test("an agent that names no provider still shows those of its models", () => {
  expect(sellersOf(models(["zen/a", "OpenCode Zen/A"], ["zen/b", "OpenCode Zen/B"], ["x/org/c", "C", "Mine"]))).toEqual([
    { id: "zen", name: "OpenCode Zen", models: 2 },
    { id: "x", name: "Mine", models: 1 },
  ]);
  // One maker only.
  expect(sellersOf(models(["opus", "Opus"], ["sonnet", "Sonnet"]))).toEqual([]);
  expect(sellersOf([])).toEqual([]);
});

test("those that most people look for come first, without those that are there", () => {
  const one = (id: string, common: number | null, more: Partial<Provider> = {}): Provider => ({
    id, name: id, from: null, variable: null, models: 0, common, removable: false,
    fields: [{ id: "key", name: "Key", secret: true, required: true }], ...more,
  });
  const all = [one("b", null), one("a", null), one("first", 0), one("mine", 1, { from: "vault" }), one("local", 2, { fields: [] })];
  expect(toAdd(all, "").map(({ id }) => id)).toEqual(["first", "a", "b"]);
  expect(toAdd(all, " B ").map(({ id }) => id)).toEqual(["b"]);
});

test("who sells models has its logo only when it is known", () => {
  expect(brandOfSeller("anthropic", "Anthropic")).toBe("claude");
  expect(brandOfSeller("zen", "OpenCode Zen")).toBe("opencode");
  expect(brandOfSeller("openrouter", "OpenRouter")).toBe("openrouter");
  expect(brandOfSeller("mine", "My own server")).toBe(null);
  expect(brandOfSeller("moonshotai-cn", "Moonshot AI (China)")).toBe("kimi");
  expect(brandOfSeller("github-copilot", "GitHub Copilot")).toBe("copilot");
  expect(brandOfSeller("tencent-token-plan", "Tencent Token Plan")).toBe("tencent");
  // It begins with a word that is not the one of a maker.
  expect(brandOfSeller("metalab", "Metalab")).toBe(null);
  expect(brandOfSeller("constructor", "constructor")).toBe(null);
});

test("a model is called without its seller, whatever way the agent says who it is", () => {
  const read = (value: string, label: string, group: string | null = null) => {
    const { name, seller } = modelOf({ value, label, description: null, group });
    return [seller?.name, name];
  };
  expect(read("deepseek/v4", "DeepSeek / V4")).toEqual(["DeepSeek", "V4"]);
  expect(read("zen/v4", "OpenCode Zen/V4")).toEqual(["OpenCode Zen", "V4"]);
  // A name with a `/` of its own, in a group.
  expect(read("router/org/x", "org/x", "Router")).toEqual(["Router", "org/x"]);
  expect(read("x/y", "Y")).toEqual(["x", "Y"]);
  expect(read("opus", "Opus 5.6", "Recommended")).toEqual([undefined, "Opus 5.6"]);
});

test("a model is found with letters left out, only when nothing has the word", () => {
  const all = ["Claude Sonnet 5.6 OpenRouter", "Claude Opus 5.6 Anthropic", "Snnt OpenRouter"];
  const find = (words: string) => search(all, (it) => it, words);
  expect(find("")).toEqual(all);
  expect(find("sonnet")).toEqual([all[0]]);
  expect(find("snnt")).toEqual([all[2]]);
  expect(find("clde snnet")).toEqual([all[0]]);
  expect(find("opus anthropic")).toEqual([all[1]]);
  expect(find("zz")).toEqual([]);
});

test("the last models come first, once each, for this agent only", () => {
  const one = (agent: string, model: string | null, updatedAt: number) => ({ agent, model, updatedAt }) as Conversation;
  const all = [one("a", "x", 1), one("a", "y", 3), one("b", "z", 9), one("a", "x", 5), one("a", null, 7)];
  expect(recentModels(all, "a")).toEqual(["x", "y"]);
  expect(recentModels(all, "a", ["y", "w"])).toEqual(["y", "w", "x"]);
});

test("the models are sorted by who makes them, the unknown ones last", () => {
  const all = ["a/big-pickle", "a/gpt-6", "a/gemini-4", "a/claude-opus-5", "a/gemma-4", "a/claude-haiku-5"].map((value) => modelOf({ value, label: value, description: null }));
  expect(byMaker(all).map(({ maker, models }) => [maker, ...models.map(({ value }) => value.slice(2))])).toEqual([
    ["Anthropic", "claude-opus-5", "claude-haiku-5"],
    ["Google", "gemini-4", "gemma-4"],
    ["OpenAI", "gpt-6"],
    [null, "big-pickle"],
  ]);
});
