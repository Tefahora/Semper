import { getVersion } from "@tauri-apps/api/app";
import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "./api";
import { lookForModel, removeModel, useModel } from "./dictation";
import { Line } from "./Line";
import { type Preferences, preferences, setPreferences, subscribe, VIEWS } from "./preferences";
import { NAMES, t } from "./strings";
import { Switch } from "./Switch";

/** How the app behaves on this computer. */
export function GeneralPage({ name }: { name: string }) {
  const chosen = useSyncExternalStore(subscribe, preferences);
  const [version, setVersion] = useState("");
  const [shells, setShells] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    void getVersion().then(setVersion);
    api.shells().then(setShells, console.warn);
    lookForModel().catch(console.warn);
  }, []);
  const model = useModel();
  const toggle = (key: "notifyAsking" | "notifyDone" | "notifySound" | "awake", note?: string) => (
    <Line label={t[key]} note={note}>
      <Switch label={t[key]} on={chosen[key]} onChange={(on) => setPreferences({ [key]: on })} />
    </Line>
  );
  return (
    <>
      <Line label={t.interfaceLanguage} note={t.interfaceLanguageNote}>
        <select
          aria-label={t.interfaceLanguage}
          value={chosen.language}
          onChange={(event) =>
            setPreferences({ language: event.target.value as Preferences["language"] })
          }
        >
          <option value="system">{t.systemLanguage}</option>
          {Object.entries(NAMES).map(([language, own]) => (
            <option key={language} value={language}>
              {own}
            </option>
          ))}
        </select>
      </Line>

      <h3>{t.talks}</h3>
      <Line label={t.viewShown} note={t.viewNotes[chosen.view]}>
        <div className="choice" role="group" aria-label={t.viewShown}>
          {VIEWS.map((view) => (
            <button
              key={view}
              title={t.viewNotes[view]}
              aria-pressed={chosen.view === view}
              onClick={() => setPreferences({ view })}
            >
              {t.views[view]}
            </button>
          ))}
        </div>
      </Line>
      <Line label={t.sendWith} note={t.sendNotes[chosen.send]}>
        <div className="choice" role="group" aria-label={t.sendWith}>
          {(["enter", "ctrl"] as const).map((send) => (
            <button key={send} aria-pressed={chosen.send === send} onClick={() => setPreferences({ send })}>
              {t.sendKeys[send]}
            </button>
          ))}
        </div>
      </Line>

      <h3>{t.notifications}</h3>
      {toggle("notifyAsking")}
      {toggle("notifyDone")}
      {(chosen.notifyAsking || chosen.notifyDone) && toggle("notifySound")}

      <h3>{t.computer}</h3>
      {toggle("awake", t.awakeNote)}
      <Line label={t.shell} note={t.shellNote}>
        <select
          aria-label={t.shell}
          value={shells.some(({ id }) => id === chosen.shell) ? chosen.shell : ""}
          onChange={(event) => setPreferences({ shell: event.target.value })}
        >
          <option value="">{t.shellAuto(shells[0] ? nameOf(shells[0]) : "")}</option>
          {shells.map((shell) => (
            <option key={shell.id} value={shell.id}>
              {nameOf(shell)}
            </option>
          ))}
        </select>
      </Line>
      {model.ready && (
        <Line label={t.dictation} note={t.dictationNote(model.size)}>
          <button onClick={() => void removeModel().catch(console.warn)}>{t.remove}</button>
        </Line>
      )}
      <p className="hint version">
        {name} {version}
      </p>
    </>
  );
}

const nameOf = ({ id, name }: { id: string; name: string }) => (id === "cmd" ? t.commandPrompt : name);
