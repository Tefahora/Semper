import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Dictate } from "./Dictate";
import { NAMED } from "./Explorer";
import { FileIcon } from "./FileIcon";
import { draftOf, giveBack, setDraft as keepDraft, setLeaving, showField } from "./drafts";
import { api, type Image, type Outgoing, type SlashCommand, type Status } from "./api";
import { complete, insert, mention, mentioned, search, trigger } from "./complete";
import { Arrow, Clip, Later, NewFolder, Plus } from "./icons";
import { canAttach, PDF, toImage } from "./images";
import { isLong, pack, unpack } from "./pasted";
import { Pasted } from "./PastedText";
import { baseName, relative, shown } from "./state";
import { preferences } from "./preferences";
import { StopButton } from "./StopButton";
import { t } from "./strings";
import { useVoice } from "./useVoice";

export interface Draft {
  text: string;
  images: Image[];
  /** Long texts, kept out of the way of the words. */
  pasted: string[];
}

interface Suggestion {
  value: string;
  label: string;
  detail: string;
}

/** Adds something to the message being written. `inline`: among the words, where the user writes. */
export type Quote = (text: string, images?: Image[], inline?: boolean) => void;

const NOTHING: Draft = { text: "", images: [], pasted: [] };

export function Composer(props: {
  /** Null when there is none yet, nor another of its project. */
  id: number | null;
  /** Where its draft is kept. */
  place: number;
  status: Status;
  commands: SlashCommand[];
  onDraft?: (draft: Draft) => void;
  onError: (error: string | null) => void;
  onStop: () => Promise<unknown>;
  /** The conversation has not begun: `id` is one of the same project, and the message goes here. */
  onSend?: (message: Outgoing) => Promise<void>;
  /** Sends it once the agent has finished. */
  onLater?: (message: Outgoing) => Promise<void>;
  /** What to write, when it is not work to do. */
  hint?: string;
  /** What the agent expects the user to ask next. */
  next?: string | null;
  /** Set here: adds text to the message being written. */
  quote: RefObject<Quote>;
  folder: string;
  /** What was sent before, the last first. */
  sent?: () => string[];
  /** The other folders of the project. */
  folders: string[];
  /** Missing when the project cannot have more than one. */
  onAddFolder?: (() => void) | undefined;
  children: ReactNode;
}) {
  const { id, place: where, status, commands, onDraft, onError, onStop, onSend, onLater, quote, children } = props;
  const { folder, folders, sent, onAddFolder, hint = t.placeholder } = props;
  const [draft, setDraft] = useState<Draft>(draftOf(where) ?? NOTHING);
  const [caret, setCaret] = useState(draft.text.length);
  const [files, setFiles] = useState<string[]>([]);
  const [active, setActive] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const adding = useRef<HTMLDivElement>(null);
  const woken = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  /** Which of the messages sent before is in the field. */
  const recalled = useRef(-1);
  const list = useId();
  const menu = useId();
  /** Images on their way to the message. */
  const coming = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef(draft);

  const change = (next: Draft) => {
    latest.current = next;
    setDraft(next);
    keepDraft(where, next);
    onDraft?.(next);
  };
  useLayoutEffect(() => showField(where, (of) => change(of(latest.current))), [where]);

  quote.current = (text, images, inline) => {
    if (inline) return mentionAt(text);
    const { text: before, images: others, pasted } = latest.current;
    const back = images ? unpack(text) : { text, pasted: [] };
    // A whole message comes back as it was. Something quoted is to be continued.
    const next = `${before.trimEnd()}${before.trim() ? "\n\n" : ""}${back.text}${images ? "" : "\n"}`;
    change({ text: next, images: [...others, ...(images ?? [])], pasted: [...pasted, ...back.pasted] });
    setCaret(next.length);
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(next.length, next.length);
    });
  };

  /** Longer than a line: until it is sent, or it would change place while it is written. */
  const [tall, setTall] = useState(false);
  useLayoutEffect(() => {
    if (!draft.text) return setTall(false);
    const el = box.current;
    if (el && el.clientHeight > parseFloat(getComputedStyle(el).lineHeight) * 2) setTall(true);
  }, [draft.text]);

  // Starting takes a few seconds: begin while the user is still typing.
  const typing = draft.text !== "" || draft.images.length > 0 || draft.pasted.length > 0;
  useEffect(() => {
    // It is stopped once it did nothing for long: the next words start it again.
    if (status.live) woken.current = false;
  }, [status.live]);
  useEffect(() => {
    if (id === null || onSend || !typing || status.live || woken.current) return;
    woken.current = true;
    api.wake(id).catch((problem) => onError(String(problem)));
    // Not when it stops: only words that come after start it again.
  }, [draft.text, draft.images, draft.pasted, id, onError]);

  const voice = useVoice({ field: box, text: () => latest.current.text, put: (result) => place(result) });

  /** Something to send: what is said too. */
  const ready = typing || voice.on;

  /** Shown in the empty field, to take with one key. */
  const next = status.running || draft.text ? null : props.next;
  const take = () => next && place({ text: next, caret: next.length });

  const open = dismissed ? null : trigger(draft.text, caret);
  const kind = open?.kind;
  useEffect(() => {
    if (kind !== "file" || id === null) return;
    api.files(id).then(setFiles, (problem) => onError(String(problem)));
  }, [kind, id, onError]);

  let suggestions: Suggestion[] = [];
  if (open?.kind === "file") {
    suggestions = search(files, open.query, baseName).map((path) => ({
      value: path,
      label: baseName(path),
      detail: shown(path, folders),
    }));
  } else if (open?.kind === "command") {
    suggestions = search(commands, open.query, (command) => command.name).map((command) => ({
      value: command.name,
      label: `/${command.name}`,
      detail: command.description,
    }));
  }
  const selected = Math.min(active, suggestions.length - 1);

  const accept = (suggestion: Suggestion) => {
    if (!open) return;
    place(complete(draft.text, caret, open, suggestion.value));
    setActive(0);
  };

  /** The text with something new in it, and where to go on. */
  const place = (result: { text: string; caret: number }) => {
    change({ ...latest.current, text: result.text });
    setCaret(result.caret);
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(result.caret, result.caret);
    });
  };

  const mentionAt = (words: string) => {
    const { text } = latest.current;
    place(insert(text, box.current?.selectionStart ?? text.length, words));
  };

  const attach = (list: Iterable<File>) => {
    // The list of a paste is empty once its event is over.
    const files = [...list];
    coming.current = coming.current.then(() => convert(files));
  };
  const convert = async (list: File[]) => {
    try {
      const images = await Promise.all(list.filter(canAttach).map(toImage));
      if (images.length > 0) change({ ...latest.current, images: [...latest.current.images, ...images] });
      const others = list.filter((file) => !canAttach(file));
      if (others.length === 0) return;
      const paths = (await api.pathsOf(others)).filter(Boolean);
      if (paths.length < others.length) onError(t.badImage);
      if (paths.length === 0) return;
      const names = paths.map((path) => mention((folder ? relative(path, folder) : path).replaceAll("\\", "/")));
      mentionAt(names.join(" "));
    } catch {
      onError(t.badImage);
    }
  };

  // A file can be dropped anywhere on the conversation.
  const drop = useRef({ attach, mentionAt });
  drop.current = { attach, mentionAt };
  useEffect(() => {
    const around = form.current?.parentElement;
    if (!around) return;
    const mark = (on: boolean) => form.current?.classList.toggle("dropping", on);
    const over = (event: DragEvent) => {
      const { types } = event.dataTransfer ?? {};
      if (!types?.includes("Files") && !types?.includes(NAMED)) return;
      event.preventDefault();
      mark(true);
    };
    const leave = (event: DragEvent) => {
      if (!around.contains(event.relatedTarget as Node | null)) mark(false);
    };
    const dropped = (event: DragEvent) => {
      mark(false);
      const name = event.dataTransfer?.getData(NAMED);
      if (!name && !event.dataTransfer?.files.length) return;
      event.preventDefault();
      if (name) drop.current.mentionAt(name);
      else drop.current.attach(event.dataTransfer!.files);
    };
    around.addEventListener("dragover", over);
    around.addEventListener("dragleave", leave);
    around.addEventListener("drop", dropped);
    return () => {
      around.removeEventListener("dragover", over);
      around.removeEventListener("dragleave", leave);
      around.removeEventListener("drop", dropped);
    };
  }, []);

  /** Shows a message sent before, as long as nothing else is written. */
  const recall = (step: number): boolean => {
    const before = sent?.() ?? [];
    const { text, images, pasted } = latest.current;
    const now = pack(text, pasted);
    if (images.length > 0) return false;
    if (now === "") recalled.current = -1;
    else if (now !== before[recalled.current]) return false;
    const next = recalled.current + step;
    if (next < -1 || next >= before.length) return false;
    recalled.current = next;
    const back = unpack(before[next] ?? "");
    change({ ...back, images });
    setDismissed(true);
    place({ text: back.text, caret: back.text.length });
    return true;
  };

  const send = async (deliver = onSend) => {
    await voice.finish.current();
    await coming.current;
    const message = latest.current;
    const words = pack(message.text, message.pasted);
    if (!words && message.images.length === 0) return;
    change(NOTHING);
    onError(null);
    if (id === null) setLeaving(message);
    try {
      // A draft that comes back, or a pasted one: the names were not asked for yet.
      const known = id === null || files.length > 0 || !message.text.includes("@") ? files : await api.files(id);
      const outgoing: Outgoing = { text: words, images: message.images, files: mentioned(message.text, known) };
      await (deliver ? deliver(outgoing) : api.send(id!, outgoing));
    } catch (problem) {
      giveBack(where, message);
      onError(String(problem));
    } finally {
      if (id === null) setLeaving(null);
    }
  };

  return (
    <>
      <form
        className="composer"
        ref={form}
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        {suggestions.length > 0 && (
          <ul className="suggestions" id={list} role="listbox">
            {suggestions.map((suggestion, index) => (
              <li
                key={suggestion.value}
                id={`${list}-${index}`}
                role="option"
                aria-selected={index === selected}
                ref={index === selected ? (el) => el?.scrollIntoView({ block: "nearest" }) : null}
                onMouseDown={(event) => {
                  event.preventDefault();
                  accept(suggestion);
                }}
              >
                {open?.kind === "file" && <FileIcon path={suggestion.value} />}
                <strong>{suggestion.label}</strong>
                <span>{suggestion.detail}</span>
              </li>
            ))}
          </ul>
        )}
        {(draft.images.length > 0 || draft.pasted.length > 0) && (
          <div className="images">
            {draft.images.map((image, index) => (
              <button
                key={index}
                type="button"
                title={t.removeImage}
                aria-label={t.removeImage}
                onClick={() =>
                  change({ ...draft, images: draft.images.filter((_, other) => other !== index) })
                }
              >
                {image.mime === PDF ? (
                  <span className="document">{image.name}</span>
                ) : (
                  <img src={`data:${image.mime};base64,${image.data}`} alt="" />
                )}
              </button>
            ))}
            {draft.pasted.map((long, index) => {
              const pasted = draft.pasted.filter((_, other) => other !== index);
              return (
                <Pasted
                  key={`${index}-${draft.pasted.length}`}
                  text={long}
                  onRemove={() => change({ ...draft, pasted })}
                  onInsert={() => change({ ...draft, text: draft.text ? `${draft.text}\n${long}` : long, pasted })}
                />
              );
            })}
          </div>
        )}
        <div className={tall || voice.on ? "line tall" : "line"}>
          <button
            type="button"
            className="quiet"
            title={onAddFolder ? t.add : t.addImage}
            aria-label={onAddFolder ? t.add : t.addImage}
            {...(onAddFolder
              ? { popoverTarget: menu }
              : { onClick: () => picker.current?.click() })}
          >
            <Plus />
          </button>
          {onAddFolder && (
            <div className="menu actions-menu add-menu" id={menu} popover="auto" ref={adding}>
              <button
                type="button"
                onClick={() => {
                  adding.current?.hidePopover();
                  picker.current?.click();
                }}
              >
                <Clip />
                {t.addImage}
              </button>
              <button
                type="button"
                onClick={() => {
                  adding.current?.hidePopover();
                  onAddFolder();
                }}
              >
                <NewFolder />
                {t.addFolder}
              </button>
            </div>
          )}
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            onChange={(event) => {
              void attach([...(event.target.files ?? [])]);
              event.target.value = "";
            }}
          />
          <textarea
            autoFocus
            ref={box}
            rows={1}
            className={voice.on ? "heard" : undefined}
            readOnly={voice.on}
            value={voice.shown(draft.text)}
            placeholder={voice.on ? t.dictateNow : status.running ? t.placeholderRunning : (next ?? hint)}
            aria-label={hint}
            aria-description={next ? `${next} (${t.takeNext})` : undefined}
            aria-controls={list}
            aria-activedescendant={suggestions.length > 0 ? `${list}-${selected}` : undefined}
            onChange={(event) => {
              change({ ...draft, text: event.target.value });
              setCaret(event.target.selectionStart);
              setActive(0);
              setDismissed(false);
            }}
            onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
            onPaste={(event) => {
              const { files } = event.clipboardData;
              const text = event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
              if (files.length === 0 && !isLong(text)) return;
              event.preventDefault();
              if (files.length > 0) attach(files);
              else change({ ...draft, pasted: [...draft.pasted, text] });
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || (voice.on && event.key !== "Enter")) return;
              const suggestion = suggestions[selected];
              if (suggestion) {
                const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
                if (step) {
                  event.preventDefault();
                  setActive((selected + step + suggestions.length) % suggestions.length);
                  return;
                }
                if (event.key === "Tab" || (event.key === "Enter" && !event.shiftKey)) {
                  event.preventDefault();
                  accept(suggestion);
                  return;
                }
                if (event.key === "Escape") {
                  setDismissed(true);
                  return;
                }
              }
              if (next && event.key === "ArrowRight") {
                event.preventDefault();
                take();
                return;
              }
              const step = { ArrowUp: 1, ArrowDown: -1 }[event.key];
              if (step && !event.shiftKey && !event.ctrlKey && !event.altKey && recall(step)) {
                event.preventDefault();
                return;
              }
              if (event.key === "Enter" && event.altKey) {
                event.preventDefault();
                void send(status.running ? onLater : undefined);
                return;
              }
              const asked = event.ctrlKey || preferences().send === "enter";
              if (event.key === "Enter" && !event.shiftKey && asked) {
                event.preventDefault();
                void send();
              } else if (event.key === "Escape" && status.running) {
                void onStop();
              }
            }}
          />
          <Dictate voice={voice} onError={onError} />
          {status.running && <StopButton onStop={onStop} />}
          {status.running && ready && onLater && (
            <button
              type="button"
              className="quiet"
              title={`${t.sendLater} (Alt+${t.sendKeys.enter})`}
              aria-label={t.sendLater}
              onClick={() => void send(onLater)}
            >
              <Later />
            </button>
          )}
          {(!status.running || ready) && (
            <button className="primary send" title={t.send} aria-label={t.send} disabled={!ready}>
              <Arrow />
            </button>
          )}
        </div>
      </form>
      {children}
    </>
  );
}
