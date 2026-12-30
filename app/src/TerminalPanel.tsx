import "@xterm/xterm/css/xterm.css";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Terminal } from "@xterm/xterm";
import { FoundBar } from "./FoundBar";
import { Close, Plus } from "./icons";
import type { FileLink } from "./links";
import { matches } from "./printed";
import { t } from "./strings";
import { showBar } from "./terminalbar";
import { close, list, open, type Session, showFound, subscribe } from "./terminals";

/** The tab shown in each conversation, while its panel is hidden. */
const tabs = new Map<number, number>();

export default function TerminalPanel(props: {
  conversation: number;
  folder: string;
  /** The user has just asked for it: it takes the keyboard, with a shell if there was none. */
  asked: { current: boolean };
  onQuote: (text: string) => void;
  onFile: (link: FileLink) => void;
  onError: (error: string) => void;
  onClose: () => void;
}) {
  const { conversation, folder, asked, onQuote, onFile, onError, onClose } = props;
  const sessions = useSyncExternalStore(subscribe, list).filter(
    (session) => session.conversation === conversation,
  );
  const [chosen, setChosen] = useState(tabs.get(conversation));
  const [selection, setSelection] = useState(false);
  const shown = sessions.find(({ key }) => key === chosen) ?? sessions.at(-1);

  const choose = (key: number) => {
    tabs.set(conversation, key);
    setChosen(key);
  };
  const add = () => {
    asked.current = true;
    choose(open({ conversation, folder, onFile }, onError).key);
  };
  useEffect(() => {
    const asked = sessions.find(({ wanted }) => wanted);
    if (!asked) return;
    asked.wanted = false;
    choose(asked.key);
  }, [sessions.length]);
  const latest = useRef({ add, onClose });
  latest.current = { add, onClose };

  // Asking for the panel opens a terminal; closing the last one closes the panel.
  const before = useRef<number | null>(null);
  useEffect(() => {
    const count = before.current;
    before.current = sessions.length;
    if (sessions.length > 0) return;
    if (count === null && asked.current) latest.current.add();
    else if (count) latest.current.onClose();
  }, [sessions.length]);

  useEffect(() => {
    if (!shown) return;
    const update = () => setSelection(shown.term.hasSelection());
    update();
    const listener = shown.term.onSelectionChange(update);
    return () => listener.dispose();
  }, [shown?.key]);

  // One terminal needs no list: the header of the panel has its name and its buttons.
  const alone = sessions.length === 1 ? sessions[0]! : null;
  useEffect(() => {
    if (!alone) return;
    showBar({ name: alone.name, add: () => latest.current.add(), end: () => close(alone) });
    return () => showBar(null);
  }, [alone?.key, alone?.name]);

  const [seeking, setSeeking] = useState(0);
  useEffect(() => setSeeking(0), [shown?.key]);
  useEffect(() => {
    if (shown) shown.find.current = () => setSeeking((times) => times + 1);
  }, [shown?.key]);

  const nameOf = (session: Session) => session.name ?? `${t.terminal} ${sessions.indexOf(session) + 1}`;
  return (
    <section className="terminals" aria-label={t.terminal}>
      <header hidden={sessions.length < 2}>
        <div className="tabs" role="tablist" aria-label={t.terminal}>
          {sessions.map((session) => (
            <span key={session.key} className="tab">
              <button
                role="tab"
                aria-selected={session.key === shown?.key}
                title={nameOf(session)}
                onClick={() => {
                  choose(session.key);
                  session.term.focus();
                }}
              >
                <span>{nameOf(session)}</span>
              </button>
              <button
                className="quiet"
                title={t.endTerminal}
                aria-label={`${t.endTerminal} : ${nameOf(session)}`}
                onClick={() => close(session)}
              >
                <Close />
              </button>
            </span>
          ))}
          <button className="quiet" title={t.newTerminal} aria-label={t.newTerminal} onClick={add}>
            <Plus />
          </button>
        </div>
      </header>
      {shown ? (
        <div className="terminal-room">
          {seeking > 0 && (
            <Find
              term={shown.term}
              asked={seeking}
              onClose={() => {
                setSeeking(0);
                shown.term.focus();
              }}
            />
          )}
          <Screen key={shown.key} session={shown} asked={asked} />
          {selection && seeking === 0 && (
            <button
              className="terminal-quote"
              onClick={() => {
                onQuote(shown.term.getSelection());
                shown.term.clearSelection();
              }}
            >
              {t.quote}
            </button>
          )}
        </div>
      ) : (
        <div className="none">
          <p>{t.noTerminal}</p>
          <button onClick={add}>{t.newTerminal}</button>
        </div>
      )}
    </section>
  );
}

/** Finds words in what was printed. The last ones first: they are what the user has just seen. */
function Find({ term, asked, onClose }: { term: Terminal; asked: number; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [words, setWords] = useState("");
  const [found, setFound] = useState({ at: 0, count: 0 });
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, [asked]);
  useEffect(() => {
    showFound(term, true);
    return () => showFound(term, false);
  }, [term]);

  /** Read again each time: programs go on printing. */
  const look = (words: string, by: 1 | -1 | 0) => {
    const all = matches(term, words);
    const now = term.getSelectionPosition()?.start;
    const before = all.findIndex(({ col, row }) => col === now?.x && row === now.y);
    const at = by === 0 || before < 0 ? all.length - 1 : (before + by + all.length) % all.length;
    const match = all[at];
    setFound({ at: Math.max(0, at), count: all.length });
    if (!match) return term.clearSelection();
    term.select(match.col, match.row, match.length);
    const { viewportY } = term.buffer.active;
    // The first rows are under the bar.
    if (match.row < viewportY + 3 || match.row >= viewportY + term.rows - 1) {
      term.scrollToLine(Math.max(0, match.row - Math.max(3, Math.floor(term.rows / 3))));
    }
  };
  return (
    <FoundBar
      label={t.findInTerminal}
      input={input}
      words={words}
      onWords={(next) => {
        setWords(next);
        look(next, 0);
      }}
      at={found.at}
      count={found.count}
      go={(by) => look(words, by)}
      enter={-1}
      onClose={onClose}
    />
  );
}

export function Screen({ session, asked }: { session: Session; asked: { current: boolean } }) {
  const place = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = place.current!;
    const { term, fit, element } = session;
    box.append(element);
    if (!term.element) term.open(element);
    fit.fit();
    if (asked.current) term.focus();
    asked.current = false;
    const observer = new ResizeObserver(() => fit.fit());
    observer.observe(box);
    return () => {
      observer.disconnect();
      element.remove();
    };
    // It changes when its program tells its name: it stays the same terminal.
  }, [session.key]);
  return <div className="place-screen" ref={place} />;
}
