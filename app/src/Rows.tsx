import { type ReactNode, useEffect, useRef } from "react";
import { type Brand } from "./brands";
import { pageIcon } from "./icons";
import { Mark } from "./Mark";
import { Switch } from "./Switch";
import { t } from "./strings";

export type Kind = "skills" | "tools";

/** From how many lines a list is searched, or folded. */
export const LONG = 6;

export const holds = (words: string, ...texts: string[]) => {
  const all = texts.join("\n").toLowerCase();
  return words.toLowerCase().split(/\s+/).every((word) => all.includes(word));
};

/** One thing: a click opens it, and what can be done with it is at the end. */
export function Row(props: {
  icon: ReactNode;
  name: string;
  /** The agent that has it for itself. */
  from?: { name: string; brand: Brand | null };
  /** Empty when the name says it all. */
  about?: string;
  failed?: boolean;
  onOpen?: () => void;
  children: ReactNode;
}) {
  const { icon, name, from, about, failed, onOpen, children } = props;
  const inside = (
    <>
      <span className="sign">{icon}</span>
      <span className="words">
        <strong>{name}</strong>
        {from && (
          <span className="whose">
            <Mark brand={from.brand} />
            {from.name}
          </span>
        )}
        {about && (
          <span className={failed ? "hint failed" : "hint"} title={about}>
            {about}
          </span>
        )}
      </span>
    </>
  );
  return (
    <li>
      {onOpen ? (
        <button className="quiet row" onClick={onOpen}>
          {inside}
        </button>
      ) : (
        <div className="row">{inside}</div>
      )}
      {children}
    </li>
  );
}

/** The search, where the list is long, and what adds to it. */
export function RowTools(props: {
  label: string;
  words: string;
  onWords: (words: string) => void;
  /** Even without words. */
  search: boolean;
  children?: ReactNode;
}) {
  const { label, words, onWords, search, children } = props;
  if (!search && words === "" && !children) return null;
  return (
    <div className="row-tools">
      {(search || words !== "") && (
        <input
          type="search"
          aria-label={label}
          placeholder={label}
          value={words}
          onChange={(event) => onWords(event.target.value)}
        />
      )}
      {children}
    </div>
  );
}

/** Those that all agents get, then those that are off. */
export function KeptRows(props: {
  kind: Kind;
  items: { name: string; about: string; on: boolean }[];
  onOpen: (name: string) => void;
  onSwitch: (name: string, on: boolean) => void;
}) {
  const { kind, items, onOpen, onSwitch } = props;
  const Icon = pageIcon[kind];
  const box = useRef<HTMLDivElement>(null);
  /** The one that was switched goes to the other group, and the keyboard stays on it. */
  const moved = useRef<string | null>(null);
  useEffect(() => {
    if (moved.current === null || box.current!.contains(document.activeElement)) return;
    const at = [...box.current!.querySelectorAll<HTMLElement>("[role=switch]")];
    at.find((one) => one.ariaLabel === moved.current)?.focus();
    moved.current = null;
  }, [items]);
  return (
    <div ref={box}>
      {[true, false].map((group) => {
        const shown = items.filter(({ on }) => on === group);
        return (
          shown.length > 0 && (
            <section key={String(group)}>
              <h3>{group ? t.rowsOn : t.rowsOff}</h3>
              <ul className="rows">
                {shown.map(({ name, about, on }) => (
                  <Row key={name} icon={<Icon />} name={name} about={about} onOpen={() => onOpen(name)}>
                    <Switch
                      label={name}
                      on={on}
                      onChange={(next) => {
                        moved.current = name;
                        onSwitch(name, next);
                      }}
                    />
                  </Row>
                ))}
              </ul>
            </section>
          )
        );
      })}
    </div>
  );
}
