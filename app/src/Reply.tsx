import { type RefObject, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { api } from "./api";
import { Dictate } from "./Dictate";
import { giveBack } from "./drafts";
import { Arrow } from "./icons";
import { preferences } from "./preferences";
import { t } from "./strings";
import { useVoice } from "./useVoice";

export const asQuote = (text: string) =>
  text
    .trim()
    .split("\n")
    .map((line) => `> ${line}`.trimEnd())
    .join("\n") + "\n";

/** Sends it to a conversation. What could not be sent is in its message field. */
export async function reply(id: number, text: string, onError: (error: string | null) => void) {
  onError(null);
  try {
    await api.send(id, { text, images: [], files: [] });
  } catch (problem) {
    giveBack(id, { text, images: [], pasted: [] });
    onError(String(problem));
  }
}

const SPACE = 6;
/** The size of the message, in `style.css`. */
const WIDTH = 340;
const MESSAGE = 80;
const isField = (element: Element | null) =>
  element instanceof HTMLElement && (element.matches("input, textarea") || element.isContentEditable);

/** Beside words the user selected in a conversation: what can be done with them, then a small message about them. */
export function OnWords(props: {
  within: RefObject<HTMLElement | null>;
  /** Asks about them apart. */
  onAsk?: ((words: string) => void) | undefined;
  onReply: (text: string) => void;
  onError: (error: string | null) => void;
}) {
  const { within, onAsk, onReply, onError } = props;
  const bar = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [words, setWords] = useState("");
  /** The message is being written. */
  const [writing, setWriting] = useState(false);
  // Kept when it closes: a click elsewhere loses nothing.
  const [said, setSaid] = useState("");
  const written = useRef(said);
  written.current = said;
  const voice = useVoice({
    field,
    text: () => written.current,
    put: ({ text, caret }) => {
      written.current = text;
      flushSync(() => setSaid(text));
      field.current?.focus();
      field.current?.setSelectionRange(caret, caret);
    },
  });

  const isOpen = () => bar.current?.matches(":popover-open") ?? false;
  const hide = () => {
    if (!isOpen()) return;
    bar.current!.hidePopover();
    CSS.highlights.delete("about");
  };

  useEffect(() => {
    const box = within.current!;
    const inside = () => bar.current!.contains(document.activeElement);
    /** Nobody speaks to something that is not seen. */
    const listening = () => bar.current!.querySelector('.dictate[aria-pressed="true"], .dictate[aria-busy="true"]') !== null;
    const look = () => {
      if (inside() || listening()) return;
      const selection = getSelection();
      const text = selection?.toString().trim() ?? "";
      // Words being written are not words that were said.
      if (document.activeElement instanceof HTMLInputElement || !text || !selection || !box.contains(selection.anchorNode) || !box.contains(selection.focusNode)) {
        return hide();
      }
      flushSync(() => {
        setWords(text);
        setWriting(false);
      });
      const range = selection.getRangeAt(0).cloneRange();
      const place = range.getBoundingClientRect();
      const room = box.getBoundingClientRect();
      const own = bar.current!;
      own.showPopover();
      // They stay marked while the user writes: a page has one selection, and the field takes it.
      CSS.highlights.set("about", new Highlight(range));
      const { style, offsetWidth: width } = own;
      const middle = place.left + (place.width - width) / 2;
      // The message has its room from the start: nothing moves when it opens.
      const above = place.top - MESSAGE - SPACE > room.top;
      // It grows away from the words.
      style.top = above ? "auto" : `${Math.min(place.bottom + SPACE, room.bottom - MESSAGE - SPACE)}px`;
      style.bottom = above ? `${innerHeight - place.top + SPACE}px` : "auto";
      style.left = `${Math.max(room.left + SPACE, Math.min(middle, room.right - Math.max(width, WIDTH) - SPACE))}px`;
    };
    // The selection is only right once the click that ends it is over.
    const soon = (event: Event) => {
      if (!bar.current?.contains(event.target as Node)) setTimeout(() => bar.current && look());
    };
    const outside = (event: Event) => {
      if (!bar.current!.contains(event.target as Node) && !listening()) hide();
    };
    const changed = () => {
      if (getSelection()?.isCollapsed && !inside() && !listening()) hide();
    };
    const scrolled = () => {
      if (!inside() && !listening()) hide();
    };
    const press = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !isOpen() || event.defaultPrevented) return;
      event.preventDefault();
      hide();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("pointerup", soon);
    box.addEventListener("keyup", soon);
    box.addEventListener("scroll", scrolled);
    document.addEventListener("selectionchange", changed);
    document.addEventListener("keydown", press);
    return () => {
      hide();
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("pointerup", soon);
      box.removeEventListener("keyup", soon);
      box.removeEventListener("scroll", scrolled);
      document.removeEventListener("selectionchange", changed);
      document.removeEventListener("keydown", press);
    };
  }, [within]);

  const done = () => {
    hide();
    setSaid("");
    getSelection()?.removeAllRanges();
  };
  const send = async () => {
    await voice.finish.current();
    const text = written.current.trim();
    if (!text) return;
    done();
    onReply(`${asQuote(words)}\n${text}`);
  };
  const write = () => {
    flushSync(() => setWriting(true));
    field.current!.focus();
  };
  return (
    <form
      ref={bar}
      className={writing ? "on-words writing" : "on-words"}
      popover="manual"
      aria-label={t.reply}
      // The selection stays.
      onMouseDown={(event) => !isField(event.target as Element) && event.preventDefault()}
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      {writing && <blockquote>{words}</blockquote>}
      <div className={voice.on ? "speaking" : undefined}>
        {writing ? (
          <textarea
            ref={field}
            rows={1}
            readOnly={voice.on}
            className={voice.on ? "heard" : undefined}
            value={voice.shown(said)}
            placeholder={voice.on ? t.dictateNow : t.reply}
            aria-label={t.reply}
            onChange={(event) => setSaid(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Escape") {
                event.preventDefault();
                hide();
              } else if (event.key === "Enter" && !event.shiftKey && !event.altKey && (event.ctrlKey || preferences().send === "enter")) {
                event.preventDefault();
                void send();
              }
            }}
          />
        ) : (
          <>
            {onAsk && (
              <button
                type="button"
                className="quiet"
                onClick={() => {
                  done();
                  onAsk(words);
                }}
              >
                {t.askApart}
              </button>
            )}
            <button type="button" className="quiet" onClick={write}>
              {t.quoteWords}
            </button>
          </>
        )}
        {/* The same one in both: speaking opens the message. */}
        <span onClick={() => !writing && write()}>
          <Dictate voice={voice} onError={onError} />
        </span>
        {writing && (
          <button className="primary send" title={t.send} aria-label={t.send} disabled={!said.trim() && !voice.on}>
            <Arrow />
          </button>
        )}
      </div>
    </form>
  );
}
