import { type RefObject, useRef, useState } from "react";
import { insert } from "./complete";

/** What is dictated in a field: seen as it is said, part of the text once it is over. */
export interface Voice {
  /** Somebody speaks, or what they said is being written. */
  on: boolean;
  /** The text of the field, with the words heard so far. */
  shown: (text: string) => string;
  /** Waits for the last words, if somebody speaks. */
  finish: RefObject<() => Promise<void>>;
  begin: () => void;
  hear: (words: string) => void;
  /** Without words: those that were heard. */
  end: (words?: string) => void;
  cancel: () => void;
}

export function useVoice(props: {
  field: RefObject<HTMLTextAreaElement | null>;
  /** The text as it is now. */
  text: () => string;
  put: (result: { text: string; caret: number }) => void;
}): Voice {
  const [heard, setHeard] = useState<string | null>(null);
  const words = useRef("");
  /** Where the user was in the text when they began to speak. */
  const at = useRef(0);
  const finish = useRef(async () => {});
  const hear = (next: string) => {
    words.current = next;
    setHeard(next);
  };
  const cancel = () => {
    words.current = "";
    setHeard(null);
  };
  return {
    on: heard !== null,
    shown: (text) => (heard ? insert(text, at.current, heard).text.trimEnd() : text),
    finish,
    begin: () => {
      at.current = props.field.current?.selectionStart ?? props.text().length;
      hear("");
    },
    hear,
    end: (last = words.current) => {
      cancel();
      if (last) props.put(insert(props.text(), at.current, last));
    },
    cancel,
  };
}
