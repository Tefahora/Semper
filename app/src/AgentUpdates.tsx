import { openUrl } from "@tauri-apps/plugin-opener";
import { useSyncExternalStore } from "react";
import type { Agent, AgentUpdate } from "./api";
import { Close } from "./icons";
import { Logo } from "./Logo";
import { Mark } from "./Mark";
import { preferences, setPreferences, subscribe } from "./preferences";
import { agentBrand, IDLE, isWorking, type State } from "./state";
import { t } from "./strings";
import { update, useUpdates } from "./updates";

/** Semper itself, beside its agents. Its page has the installer, and says what is new. */
export function NewRelease({ onError }: { onError: (problem: string) => void }) {
  const { release } = useUpdates();
  const { skipped } = useSyncExternalStore(subscribe, preferences);
  if (!release || skipped.semper === release.version) return null;
  return (
    <div className="update" role="status">
      <Logo />
      <span>
        {t.withVersion("Semper", release.version)}
        <small>{t.updateReady}</small>
      </span>
      <button onClick={() => void openUrl(release.page).catch((problem) => onError(String(problem)))}>{t.look}</button>
      <button
        className="quiet"
        title={t.updateSkip}
        aria-label={t.updateSkip}
        onClick={() => setPreferences({ skipped: { ...skipped, semper: release.version } })}
      >
        <Close />
      </button>
    </div>
  );
}

/** In the list, above the usage: an agent of the user has a newer version. */
export function AgentUpdates(props: { state: State; onError: (problem: string) => void }) {
  const { state, onError } = props;
  const { offered, working } = useUpdates();
  const { skipped } = useSyncExternalStore(subscribe, preferences);
  const agents = state.overview?.agents ?? [];
  return offered.map((one) => {
    const agent = agents.find(({ id }) => id === one.agent);
    const updating = working.includes(one.agent);
    if (!agent?.on || (skipped[one.agent] === one.version && !updating)) return null;
    const busy = state.conversations.some(
      (item) => item.agent === one.agent && isWorking(state.status[item.id] ?? IDLE),
    );
    return (
      <div className="update" key={one.agent} role="status">
        <Mark brand={agentBrand(agent)} />
        <span>
          {t.withVersion(agent.name, one.version)}
          <small>{!updating ? t.updateReady : busy ? t.updateWaits : t.updating}</small>
        </span>
        {!updating && (
          <>
            <UpdateButton agent={agent} offer={one} onError={onError} />
            <button
              className="quiet"
              title={t.updateSkip}
              aria-label={t.updateSkip}
              onClick={() => setPreferences({ skipped: { ...skipped, [one.agent]: one.version } })}
            >
              <Close />
            </button>
          </>
        )}
      </div>
    );
  });
}

export function UpdateButton(props: {
  agent: Pick<Agent, "name">;
  offer: AgentUpdate;
  onError: (problem: string) => void;
}) {
  const { agent, offer, onError } = props;
  const updating = useUpdates().working.includes(offer.agent);
  return (
    <button
      disabled={updating}
      title={t.withVersion(agent.name, offer.version)}
      onClick={() => void update(offer).catch((problem) => onError(String(problem)))}
    >
      {updating ? t.updating : t.update}
    </button>
  );
}
