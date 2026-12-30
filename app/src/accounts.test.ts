import { expect, test } from "vitest";
import { type Account, accountsOf, keep, total } from "./accounts";
import type { Agent, Conversation, Limit, Spent } from "./api";
import { initialState, type State } from "./state";

const DAY = 100;
const agent = (id: string, accounts: Record<string, string> = {}) =>
  ({ id, name: id.toUpperCase(), on: true, account: null, accounts }) as unknown as Agent;
const talk = (id: number, agent: string, model: string | null) =>
  ({ id, agent, model, updatedAt: DAY + 1 }) as Conversation;
const paid = (agent: string, seller: string | null, amount: number, currency = "USD", name: string | null = null): Spent =>
  ({ agent, seller, name, amount, currency });
const limit = (percent: number) => ({ percent, pool: "week", toldAt: 1 }) as unknown as Limit;
const state = (more: Partial<State>): State => ({
  ...initialState,
  overview: { agents: [agent("a", { shop: "https://shop.test" }), agent("b"), agent("c")] } as unknown as State["overview"],
  ...more,
});
const keys = (all: Account[]) => all.filter(({ shown }) => shown).map(({ key }) => key);

test("the same seller is one account, with the part of each agent", () => {
  const all = accountsOf(state({}), [paid("a", "shop", 1), paid("b", "shop", 2, "USD", "Shop")], {}, DAY);
  const shop = all.find(({ key }) => key === "/shop")!;
  expect([shop.name, shop.page, shop.paid]).toEqual(["Shop", "https://shop.test", [{ currency: "USD", amount: 3 }]]);
  expect(shop.parts.map(({ agent, paid }) => [agent, paid[0]!.amount])).toEqual([["a", 1], ["b", 2]]);
});

test("currencies are never added", () => {
  expect(total([paid("a", null, 1), paid("a", null, 2, "EUR"), paid("b", null, 3)])).toEqual([
    { currency: "USD", amount: 4 },
    { currency: "EUR", amount: 2 },
  ]);
});

test("a subscription stays apart from a key at the same maker", () => {
  const all = accountsOf(state({ limits: { c: [limit(20)] } }), [paid("a", "anthropic", 1), paid("c", null, 0)], {}, DAY);
  expect(all.map(({ key }) => key)).toEqual(expect.arrayContaining(["/anthropic", "c"]));
});

test("a near limit is first, then the open conversation, then who is paid the most", () => {
  const spent = [paid("a", "little", 0.1), paid("a", "much", 5), paid("b", "open", 0.01)];
  const conversations = [talk(1, "b", "open/x"), talk(2, "c", null)];
  const now = state({ conversations, current: 1, limits: { c: [limit(90)] } });
  expect(keys(accountsOf(now, spent, {}, DAY))).toEqual(["c", "/open", "/much", "/little"]);
  expect(keys(accountsOf(now, spent, { "/little": "always", "/much": "never" }, DAY))).toEqual(["c", "/open", "/little"]);
});

test("a choice made for a seller of one agent still holds, until another one", () => {
  const old = { "a/shop": "never", "b/shop": "always", c: "never" } as const;
  const shop = (choices: Parameters<typeof accountsOf>[2]) =>
    accountsOf(state({}), [paid("a", "shop", 0)], choices, DAY).find(({ key }) => key === "/shop")!;
  expect(shop(old).kept).toBe("always");
  expect(shop({ "a/shop": "never" }).shown).toBe(false);
  expect(keep(shop(old), "never", old)).toEqual({ "/shop": "never", c: "never" });
  expect(keep(shop(old), "today", old)).toEqual({ c: "never" });
});

test("an agent that works with several sellers is never who is paid", () => {
  // `a` has sellers in its file, `b` shows one in its model, and `c` works with one account.
  const conversations = [talk(1, "a", null), talk(2, "b", "shop/x"), talk(3, "c", "opus")];
  expect(keys(accountsOf(state({ conversations, current: 1 }), [], {}, DAY))).toEqual(["c"]);
  // What it tells of itself is still seen.
  expect(keys(accountsOf(state({ conversations }), [paid("b", null, 1)], {}, DAY))).toEqual(["b", "c"]);
});
