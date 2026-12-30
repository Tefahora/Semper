/** The last models of each agent, on this computer. */
import type { Conversation } from "./api";
import { recentModels } from "./sellers";
import { keep, stored } from "./storage";

const KEY = "models";
/** Some may not be offered any more. */
const MOST = 8;

export interface Recent {
  agent: string;
  models: string[];
}

const chosen = () => stored<Record<string, string[]>>(KEY);

export const recentOf = (conversations: Conversation[], agent: string): Recent => ({
  agent,
  models: recentModels(conversations, agent, chosen()[agent]),
});

/** The user goes from a model to another one: both are among the last. */
export function choseModel(agent: string, to: string, from: string) {
  const all = chosen();
  keep(KEY, { ...all, [agent]: [...new Set([to, from, ...(all[agent] ?? [])])].slice(0, MOST) });
}
