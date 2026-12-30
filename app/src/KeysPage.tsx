import { type KeyboardEvent, useState, useSyncExternalStore } from "react";
import { Reset } from "./icons";
import { preferences, subscribe } from "./preferences";
import { type Command, GROUPS, isKept, pressed, resetShortcuts, setShortcut, shortcuts } from "./shortcuts";
import { t } from "./strings";

/** The keys of each command, for the user to change. */
export function KeysPage() {
  useSyncExternalStore(subscribe, preferences);
  const [asked, setAsked] = useState<Command | null>(null);
  const [told, setTold] = useState<string | null>(null);
  const all = shortcuts();
  const change = (command: Command, keys?: string) => {
    const lost = setShortcut(command, keys);
    setAsked(null);
    setTold(lost ? t.keysTaken(all.find((one) => one.command === lost)!.label) : null);
  };
  const press = (event: KeyboardEvent, command: Command) => {
    if (asked !== command) return;
    // Nothing else may act on these keys: neither the dialog nor the app.
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") return setAsked(null);
    const plain = !event.ctrlKey && !event.altKey;
    if (plain && ["Backspace", "Delete"].includes(event.key)) return change(command, "");
    const keys = pressed(event.nativeEvent);
    if (!keys) return;
    if (isKept(keys)) return setTold(t.keysKept(keys));
    change(command, keys);
  };
  return (
    <>
      <p className="hint">{t.keysNote}</p>
      <p className="hint told" role="status">
        {told}
      </p>
      {(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((group) => (
        <section key={group}>
          <h3>{t.keyGroups[group]}</h3>
          <ul className="shortcuts">
            {all
              .filter(({ command }) => (GROUPS[group] as readonly Command[]).includes(command))
              .map(({ command, keys, label, changed }) => (
                <li key={command}>
                  <span>{label}</span>
                  {changed && (
                    <button
                      className="quiet"
                      title={t.keysUsual}
                      aria-label={t.withValue(t.keysUsual, label)}
                      onClick={() => change(command)}
                    >
                      <Reset />
                    </button>
                  )}
                  <button
                    className="keys"
                    aria-label={t.withValue(label, keys || t.keysNone)}
                    aria-pressed={asked === command}
                    onClick={() => {
                      setTold(null);
                      setAsked(asked === command ? null : command);
                    }}
                    onKeyDown={(event) => press(event, command)}
                    onBlur={() => setAsked((now) => (now === command ? null : now))}
                  >
                    {asked === command ? t.keysPress : keys ? <kbd>{keys}</kbd> : t.keysNone}
                  </button>
                </li>
              ))}
            {group === "agent" && (
              <li>
                <span>{t.stop}</span>
                <kbd>{t.escape}</kbd>
              </li>
            )}
          </ul>
        </section>
      ))}
      {all.some(({ changed }) => changed) && (
        <button
          onClick={() => {
            resetShortcuts();
            setTold(null);
          }}
        >
          {t.keysReset}
        </button>
      )}
    </>
  );
}
