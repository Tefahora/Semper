/** The newer versions: of Semper, and of the agents, offered or being updated. */
import { useSyncExternalStore } from "react";
import { type AgentUpdate, api } from "./api";
import { told } from "./told";

export interface Updates {
  release: Awaited<ReturnType<typeof api.newerRelease>>;
  offered: AgentUpdate[];
  /** The agents that are being updated, or wait for it. */
  working: string[];
}

/** An agent may have a new version every day. */
const EVERY = 6 * 60 * 60 * 1000;

let now: Updates = { release: null, offered: [], working: [] };
const { subscribe, tell } = told();
const change = (next: Partial<Updates>) => {
  now = { ...now, ...next };
  tell();
};

export const useUpdates = () => useSyncExternalStore(subscribe, () => now);

/** Without the Internet, nothing is offered. */
const look = () => {
  void api.agentUpdates().then((offered) => change({ offered }), console.warn);
  void api.newerRelease().then((release) => change({ release }), console.warn);
};

export function watchUpdates(): () => void {
  look();
  const timer = setInterval(look, EVERY);
  return () => clearInterval(timer);
}

export async function update({ agent, version }: AgentUpdate): Promise<void> {
  if (now.working.includes(agent)) return;
  change({ working: [...now.working, agent] });
  try {
    await api.updateAgent(agent, version);
    change({ offered: now.offered.filter((one) => one.agent !== agent) });
  } finally {
    change({ working: now.working.filter((one) => one !== agent) });
  }
}
