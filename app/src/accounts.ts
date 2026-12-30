/** What the agents told of who is paid, by who is paid. */
import { sellerIn } from "./sellers";
import type { Agent, Limit, Spent } from "./api";
import { type Brand, brandOfSeller } from "./brands";
import { current, isTight } from "./limits";
import { agentBrand, type State } from "./state";

/** Who is paid: the one that sells the models, whatever the agent. An agent that names none has an account of its own. */
export interface Account {
  /** Under which its choice is kept. */
  key: string;
  /** The keys of before, when each agent had its own line for the same seller. */
  before: string[];
  id: string;
  name: string;
  /** None for a seller that has no logo. */
  brand: Brand | null;
  seller: boolean;
  /** Its web page. */
  page: string | null;
  /** Today, one for each currency. Dollars and euros are never added. */
  paid: Paid[];
  /** What each agent paid of it. */
  parts: { agent: string; name: string; paid: Paid[] }[];
  /** Each one stays apart: percents cannot be added. */
  limits: Limit[];
  /** Who told the limits. */
  told: string;
  served: boolean;
  /** That of the conversation on the screen. */
  here: boolean;
  kept: Kept;
  shown: boolean;
}

export type Paid = Pick<Spent, "amount" | "currency">;
export type Kept = "today" | "always" | "never";
type Choices = Record<string, "always" | "never">;

/** The sum of each currency. */
export function total(all: Paid[]): Paid[] {
  const sums = new Map<string, number>();
  for (const { amount, currency } of all) if (amount > 0) sums.set(currency, (sums.get(currency) ?? 0) + amount);
  return [...sums].map(([currency, amount]) => ({ currency, amount }));
}

/** The accounts of all the agents, the ones to see first at the beginning. */
export function accountsOf(state: State, spent: Spent[], choices: Choices, day: number): Account[] {
  const agents = (state.overview?.agents ?? []).filter(({ on }) => on);
  const open = state.conversations.find(({ id }) => id === state.current);
  const modelIn = (id: number, model: string | null) =>
    state.setup[id]?.settings.find(({ category }) => category === "model")?.value ?? model;
  const openSeller = open && sellerIn(modelIn(open.id, open.model));
  const today = state.conversations.filter((item) => item.updatedAt >= day);
  const all: Omit<Account, "kept" | "shown">[] = [];

  const sold = spent.filter((one) => one.seller !== null && agents.some(({ id }) => id === one.agent));
  for (const id of new Set(sold.map(({ seller }) => seller!))) {
    const costs = sold.filter(({ seller }) => seller === id);
    const payers = agents.filter((agent) => costs.some((one) => one.agent === agent.id));
    const name = costs.find((one) => one.name && one.name !== id)?.name ?? id;
    all.push({
      key: `/${id}`,
      before: (state.overview?.agents ?? []).map((agent) => `${agent.id}/${id}`),
      id,
      name,
      brand: brandOfSeller(id, name),
      seller: true,
      page: payers.map((agent) => agent.accounts[id]).find(Boolean) ?? null,
      paid: total(costs),
      parts: payers
        .map((agent) => ({ agent: agent.id, name: agent.name, paid: total(costs.filter((one) => one.agent === agent.id)) }))
        .filter(({ paid }) => paid.length > 0),
      limits: [],
      told: "",
      served: today.some(({ agent, model }) => sellerIn(model) === id && payers.some((one) => one.id === agent)),
      here: openSeller === id && payers.some((agent) => agent.id === open!.agent),
    });
  }
  for (const agent of agents) {
    const limits = state.limits[agent.id] ?? [];
    const sells = sold.some((one) => one.agent === agent.id);
    const paid = total(spent.filter((one) => one.agent === agent.id && one.seller === null));
    // One that works with the models of others is not who is paid: it has a line only for what it tells of itself.
    const between =
      sells ||
      Object.keys(agent.accounts).length > 0 ||
      state.conversations.some((item) => item.agent === agent.id && sellerIn(modelIn(item.id, item.model)));
    if (between && limits.length + paid.length === 0) continue;
    all.push(ownOf(agent, limits, paid, today.some((item) => item.agent === agent.id), open?.agent === agent.id && !(sells && openSeller)));
  }
  return all
    .map((one) => {
      const kept = keptOf(one, choices);
      return { ...one, kept, shown: kept === "today" ? one.served || one.paid.length > 0 : kept === "always" };
    })
    .sort((a, b) => rank(a) - rank(b) || nearest(b) - nearest(a) || most(b) - most(a));
}

const ownOf = (agent: Agent, limits: Limit[], paid: Paid[], served: boolean, here: boolean) => ({
  key: agent.id,
  before: [],
  id: agent.id,
  name: agent.name,
  brand: agentBrand(agent),
  seller: false,
  page: limits.find(({ url }) => url)?.url ?? agent.account,
  paid,
  parts: paid.length > 0 ? [{ agent: agent.id, name: agent.name, paid }] : [],
  limits,
  told: agent.name,
  served,
  here,
});

/** The choice of the user. One made when each agent had its line still holds: to see it wins over to hide it. */
function keptOf({ key, before }: Pick<Account, "key" | "before">, choices: Choices): Kept {
  if (choices[key]) return choices[key];
  const old = before.map((one) => choices[one]).filter(Boolean);
  return old.find((one) => one === "always") ?? old[0] ?? "today";
}

/** All the choices, with a new one for this account. */
export function keep(account: Pick<Account, "key" | "before">, value: Kept, choices: Choices): Choices {
  const mine = [account.key, ...account.before];
  const others = Object.fromEntries(Object.entries(choices).filter(([key]) => !mine.includes(key)));
  if (value !== "today") return { ...others, [account.key]: value };
  return others;
}

/** A limit nearly reached, then the conversation on the screen, then what the user always wants to see. */
const rank = (one: { limits: Limit[]; here: boolean; kept: Kept }) =>
  current(one.limits).some(isTight) ? 0 : one.here ? 1 : one.kept === "always" ? 2 : 3;
const nearest = ({ limits }: { limits: Limit[] }) =>
  Math.max(0, ...current(limits).filter(isTight).map(({ percent }) => percent ?? 100));
const most = ({ paid }: { paid: Paid[] }) => Math.max(0, ...paid.map(({ amount }) => amount));
