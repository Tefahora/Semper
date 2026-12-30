import { api, type Later as Message } from "./api";
import { giveBack } from "./drafts";
import { Arrow, Close, Later as Clock } from "./icons";
import { unpack } from "./pasted";
import { t } from "./strings";

/** The messages to send later, above the one being written. A click takes one back, to change it. */
export function Later(props: {
  id: number;
  messages: Message[];
  onTake: (message: Message) => void;
  attempt: (action: () => Promise<unknown>) => Promise<unknown>;
}) {
  const { id, messages, onTake, attempt } = props;
  if (messages.length === 0) return null;
  /** Only if it did not leave meanwhile. */
  const take = (message: Message, then?: () => Promise<void> | void) =>
    void attempt(async () => {
      if (await api.removeLater(id, message.id)) await then?.();
    });
  return (
    <ul className="later" aria-label={t.later}>
      {messages.map((message) => {
        const { text, pasted } = unpack(message.message.text);
        const words = text.trim() || pasted[0] || t.laterFiles;
        return (
          <li key={message.id}>
            <Clock />
            <button type="button" className="quiet words" title={t.laterChange} onClick={() => take(message, () => onTake(message))}>
              {message.at === null ? words : t.laterAt(new Date(message.at))}
            </button>
            <button
              type="button"
              className="quiet"
              title={t.laterNow}
              aria-label={t.laterNow}
              onClick={() =>
                take(message, () =>
                  api.send(id, message.message).catch((problem) => {
                    giveBack(id, { text, pasted, images: message.message.images });
                    throw problem;
                  }),
                )
              }
            >
              <Arrow />
            </button>
            <button type="button" className="quiet" title={t.laterRemove} aria-label={t.laterRemove} onClick={() => take(message)}>
              <Close />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
