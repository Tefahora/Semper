/** Whether the user is signed in to each agent, as the agents tell it. Kept only while Semper runs. */
import { useSyncExternalStore } from "react";
import type { Login } from "./api";
import { told } from "./told";

let now: Record<string, Login> = {};
const { subscribe, tell } = told();

export function learnLogins(logins: Record<string, Login>) {
  now = { ...now, ...logins };
  tell();
}

export const useLogins = () => useSyncExternalStore(subscribe, () => now);

/** Who is signed in, in the words of the agent. */
export const whoIs = ({ accounts }: Login): string =>
  accounts
    .filter(({ active }, _, all) => active || !all.some((other) => other.active))
    .map(({ label, email, name, organization }) => {
      // The one of a person alone has only their address for a name.
      const group = email && organization?.includes(email) ? null : organization;
      return [...new Set([label, email ?? name, group])].filter(Boolean).join(", ");
    })
    .join("\n");
