import type { RefObject } from "react";
import { Close, Down } from "./icons";
import { t } from "./strings";

/** The words that are looked for, how many there are, and the way from one to the other. */
export function FoundBar(props: {
  label: string;
  input: RefObject<HTMLInputElement | null>;
  words: string;
  onWords: (words: string) => void;
  /** Which one is shown, from 0. */
  at: number;
  count: number;
  /** One step down, or up. */
  go: (by: 1 | -1) => void;
  /** Where Enter goes. */
  enter: 1 | -1;
  onClose: () => void;
}) {
  const { label, input, words, onWords, at, count, go, enter, onClose } = props;
  return (
    <div className="seek" role="search">
      <div>
        <input
          ref={input}
          value={words}
          placeholder={label}
          aria-label={label}
          spellCheck={false}
          onChange={(event) => onWords(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter") go(event.shiftKey ? (-enter as 1 | -1) : enter);
            else if (event.key === "Escape") onClose();
            else return;
            event.preventDefault();
          }}
        />
        <span role="status">{words.trim() && t.foundAt(count > 0 ? at + 1 : 0, count)}</span>
        <button className="quiet up" title={t.foundBefore} aria-label={t.foundBefore} disabled={count < 2} onClick={() => go(-1)}>
          <Down />
        </button>
        <button className="quiet" title={t.foundAfter} aria-label={t.foundAfter} disabled={count < 2} onClick={() => go(1)}>
          <Down />
        </button>
        <button className="quiet" title={t.close} aria-label={t.close} onClick={onClose}>
          <Close />
        </button>
      </div>
    </div>
  );
}
