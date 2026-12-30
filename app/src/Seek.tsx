import { type RefObject, useEffect, useRef, useState } from "react";
import { FoundBar } from "./FoundBar";
import { useLanguage } from "./preferences";
import { t } from "./strings";
import { places } from "./words";

export interface Seek {
  words: string;
  /** The message where they were found, to begin there. */
  seq?: number;
}

type Match = { range: Range; seq: number };

/** What was said, without what opens or copies it. */
function matches(box: HTMLElement, words: string): Match[] {
  const found: Match[] = [];
  for (const message of box.querySelectorAll<HTMLElement>("[data-seq]")) {
    const walker = document.createTreeWalker(message, NodeFilter.SHOW_TEXT);
    const nodes: { node: Text; start: number }[] = [];
    let text = "";
    let block: Element | null = null;
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      if (node.parentElement!.closest("button, details:not([open]) > :not(summary)")) continue;
      const own = node.parentElement!.closest("p, li, td, th, h1, h2, h3, h4, h5, h6, pre, blockquote, div");
      // The end of a paragraph and the beginning of the next are not one word.
      if (block && own !== block) text += "\n";
      block = own;
      nodes.push({ node, start: text.length });
      text += node.data;
    }
    const at = (place: number) => {
      const { node, start } = nodes.findLast((item) => item.start <= place)!;
      return [node, Math.min(place - start, node.length)] as const;
    };
    for (const place of places(text, words)) {
      const range = new Range();
      range.setStart(...at(place));
      const [node, last] = at(place + words.trim().length - 1);
      range.setEnd(node, Math.min(last + 1, node.length));
      found.push({ range, seq: Number(message.dataset.seq) });
    }
  }
  return found;
}

/** Finds words in the conversation that is read. */
export function SeekBar(props: { within: RefObject<HTMLElement | null>; seek: Seek; onClose: () => void }) {
  useLanguage();
  const { within, seek, onClose } = props;
  const input = useRef<HTMLInputElement>(null);
  const [words, setWords] = useState(seek.words);
  const [found, setFound] = useState<Match[]>([]);
  const [at, setAt] = useState(0);
  /** Goes to the first one at the next look, not when the agent writes more. */
  const begins = useRef<{ seq?: number | undefined } | null>(null);

  // Asked again: from the search, or with the keys.
  useEffect(() => {
    if (seek.words) setWords(seek.words);
    begins.current = { seq: seek.seq };
    input.current?.focus();
    input.current?.select();
  }, [seek]);

  const show = ({ range }: Match) => {
    const box = within.current!;
    const [place, frame] = [range.getBoundingClientRect(), box.getBoundingClientRect()];
    // Where it is already read, nothing moves.
    if (place.top > frame.top + 60 && place.bottom < frame.bottom - 40) return;
    box.scrollTop += place.top - frame.top - frame.height / 3;
  };

  useEffect(() => {
    const box = within.current;
    if (!box) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      const all = matches(box, words);
      setFound(all);
      const first = begins.current;
      begins.current = null;
      if (!first) return setAt((now) => Math.min(now, Math.max(0, all.length - 1)));
      const top = box.getBoundingClientRect().top;
      const next = all.findIndex(({ range, seq }) =>
        first.seq === undefined ? range.getBoundingClientRect().bottom > top : seq === first.seq,
      );
      // Said in what is folded, such as a long pasted text: its message, at least.
      if (next < 0 && first.seq !== undefined) {
        box.querySelector(`[data-seq="${first.seq}"]`)?.scrollIntoView({ block: "center" });
      }
      const chosen = next < 0 ? all.length - 1 : next;
      setAt(Math.max(0, chosen));
      if (all[chosen] && (next >= 0 || first.seq === undefined)) show(all[chosen]);
    };
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(look, 80);
    };
    soon();
    const watch = new MutationObserver(soon);
    const column = box.querySelector(".column");
    if (column) watch.observe(column, { childList: true, characterData: true, subtree: true });
    return () => {
      clearTimeout(timer);
      watch.disconnect();
    };
  }, [words, seek]);

  useEffect(() => {
    CSS.highlights.set("found", new Highlight(...found.map(({ range }) => range)));
    const now = new Highlight(...(found[at] ? [found[at].range] : []));
    now.priority = 1;
    CSS.highlights.set("found-now", now);
    return () => {
      CSS.highlights.delete("found");
      CSS.highlights.delete("found-now");
    };
  }, [found, at]);

  const go = (by: number) => {
    if (found.length === 0) return;
    const next = (at + by + found.length) % found.length;
    setAt(next);
    show(found[next]!);
  };

  return (
    <FoundBar
      label={t.findHere}
      input={input}
      words={words}
      onWords={(next) => {
        begins.current = {};
        setWords(next);
      }}
      at={at}
      count={found.length}
      go={go}
      enter={1}
      onClose={onClose}
    />
  );
}
