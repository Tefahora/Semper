/** Where an agent is installed or signed in to. The user clicked to run the command: it runs in sight. */
import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "./api";
import { Screen } from "./TerminalPanel";
import { close, list, open, type Session, subscribe } from "./terminals";
import type { Given } from "./Welcome";

/** One that is no longer shown goes on: it may still be installing. */
const shells = new WeakMap<Given, Session>();
const asked = { current: true };

export default function InstallTerminal(props: { given: Given; onError: (problem: string) => void; onEnd?: () => void }) {
  const { given, onError, onEnd } = props;
  const [session, setSession] = useState(shells.get(given));
  const alive = useSyncExternalStore(subscribe, list);
  useEffect(() => {
    let shell = shells.get(given);
    if (!shell) {
      const place = { conversation: 0, folder: "", onFile: () => {} };
      if ("way" in given) {
        shell = open({ ...place, signIn: given }, onError);
      } else {
        // PowerShell refuses the npm of a new Windows, which is a script.
        shell = open(place, onError, "cmd");
        shell.id.then((id) => api.writeTerminal(id, `${given.text}\r`)).catch(console.warn);
      }
      shells.set(given, shell);
    }
    asked.current = true;
    setSession(shell);
    // Nobody would answer it any more.
    if ("way" in given) return () => close(shell);
  }, [given]);
  const shown = alive.find(({ key }) => key === session?.key);
  const ended = !!session && !shown;
  useEffect(() => {
    if (ended) onEnd?.();
  }, [ended]);
  return shown ? (
    <div className="install-terminal">
      <Screen key={shown.key} session={shown} asked={asked} />
    </div>
  ) : null;
}
