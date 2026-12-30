/** The models of an agent, and who sells each one. */
import type { Conversation, Provider, Setting } from "./api";
import { makerOf } from "./brands";

interface Seller {
  id: string;
  name: string;
}

export interface Model {
  value: string;
  /** Without the one of its seller. */
  name: string;
  description: string | null;
  /** None for an agent that does not tell: it works with one account. */
  seller: Seller | null;
  /** What the agent put it under, when that is not who sells it. */
  group: string | null;
}

/** The word before the first `/` in the id of a model. */
export const sellerIn = (model: string | null | undefined) => (model && model.indexOf("/") > 0 ? model.slice(0, model.indexOf("/")) : null);

/** The id of the seller is before the first `/` of the one of the model. Its name is the one of the group, or before a `/` too. */
export function modelOf({ value, label, description, group }: Setting["options"][number]): Model {
  const id = sellerIn(value);
  if (!id) return { value, name: label, description, seller: null, group: group ?? null };
  const at = group ? -1 : label.indexOf("/");
  const name = group || (at > 0 ? label.slice(0, at).trim() : id);
  const begins = `${name} / `;
  const rest = at > 0 ? label.slice(at + 1).trim() : label.startsWith(begins) ? label.slice(begins.length) : label;
  return { value, name: rest || label, description, seller: { id, name }, group: null };
}

/** With how many models each one has, in the order of the agent. */
export function sellersIn(models: Model[]): (Seller & { models: number })[] {
  const found = new Map<string, Seller & { models: number }>();
  for (const { seller } of models) {
    if (!seller) continue;
    const one = found.get(seller.id);
    found.set(seller.id, { ...(one ?? seller), models: (one?.models ?? 0) + 1 });
  }
  return [...found.values()];
}

/** By who makes them, by name, each in the order of the agent. Those of an unknown maker are last. */
export function byMaker(models: Model[]): { maker: string | null; models: Model[] }[] {
  const found = new Map<string | null, Model[]>();
  for (const model of models) {
    const maker = makerOf(model.value);
    found.set(maker, [...(found.get(maker) ?? []), model]);
  }
  return [...found]
    .map(([maker, models]) => ({ maker, models }))
    .sort((a, b) => Number(!a.maker) - Number(!b.maker) || (a.maker ?? "").localeCompare(b.maker ?? ""));
}

export const sellersOf = (settings: Setting[]) =>
  sellersIn((settings.find(({ category }) => category === "model")?.options ?? []).map(modelOf));

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Its letters are in the name in this order, from the first one: "snnt" is "sonnet". */
function almost(name: string, word: string) {
  if (word.length < 3 || name[0] !== word[0]) return false;
  let at = 0;
  for (const letter of name) if (letter === word[at]) at++;
  return at === word.length;
}

/** Those that fit all the words. A word that is nowhere as it is written is searched by its letters. */
export function search<T>(items: T[], textOf: (item: T) => string, words: string): T[] {
  const wanted = fold(words).split(/\s+/).filter(Boolean);
  const texts = items.map((item) => fold(textOf(item)));
  const exact = items.filter((_, at) => wanted.every((word) => texts[at]!.includes(word)));
  if (exact.length > 0) return exact;
  return items.filter((_, at) => {
    const names = texts[at]!.split(/[^\p{L}\p{N}]+/u);
    return wanted.every((word) => texts[at]!.includes(word) || names.some((name) => almost(name, word)));
  });
}

/** The models that served last with an agent, the latest first: a conversation only knows the one it has now, so those that the user `chose` come before. */
export function recentModels(conversations: Conversation[], agent: string, chose: string[] = []): string[] {
  const mine = conversations.filter((item) => item.agent === agent && item.model);
  return [...new Set([...chose, ...mine.toSorted((a, b) => b.updatedAt - a.updatedAt).map(({ model }) => model!)])];
}

/** Those that the user can add, the ones that most people look for first. */
export function toAdd(providers: Provider[], words: string): Provider[] {
  const last = Number.MAX_SAFE_INTEGER;
  return search(
    providers.filter(({ from, fields }) => !from && fields.length > 0),
    ({ name, id }) => `${name} ${id}`,
    words,
  ).sort((a, b) => (a.common ?? last) - (b.common ?? last) || a.name.localeCompare(b.name));
}
