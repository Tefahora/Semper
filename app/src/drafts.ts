import type { Draft } from "./Composer";
import { pack, unpack } from "./pasted";
import { keeper, stored } from "./storage";

/** What the user wrote and did not send. The words survive a restart, the images do not: they are too large. */
const KEY = "drafts";

/** What is written at home belongs to no conversation yet. */
export const HOME = 0;

const drafts = new Map<number, Draft>(
  Object.entries(stored<Record<string, string>>(KEY)).map(([id, text]) => [Number(id), { ...unpack(text ?? ""), images: [] }]),
);
/** Sent, but nothing else holds it yet. */
let leaving: Draft | undefined;

const write = keeper(KEY, () => {
  const all = new Map(drafts);
  if (leaving) all.set(HOME, joined(leaving, drafts.get(HOME)));
  const words = [...all].map(([id, { text, pasted }]) => [id, pack(text, pasted)]).filter(([, text]) => text);
  return Object.fromEntries(words);
});
/** The first message, while its conversation is made. `null`: it is there, or came back in the field. */
export function setLeaving(message: Draft | null) {
  leaving = message ?? undefined;
  write();
}

export const draftOf = (id: number): Draft | undefined => drafts.get(id);

const joined = (first: Draft, then: Draft | undefined): Draft => ({
  text: [first.text, then?.text ?? ""].filter((part) => part.trim()).join("\n\n"),
  images: [...first.images, ...(then?.images ?? [])],
  pasted: [...first.pasted, ...(then?.pasted ?? [])],
});

type Change = (change: (now: Draft) => Draft) => void;
/** The message fields on the screen. */
const fields = new Map<number, Change>();

/** Returns what to call when the field goes away. */
export function showField(id: number, change: Change) {
  fields.set(id, change);
  return () => void (fields.get(id) === change && fields.delete(id));
}

/** A message that could not be sent, before what was written since. The user may be elsewhere by now. */
export function giveBack(id: number, message: Draft) {
  const change = fields.get(id);
  if (change) change((now) => joined(message, now));
  else setDraft(id, joined(message, draftOf(id)));
}

export function setDraft(id: number, draft: Draft | null) {
  if (draft) drafts.set(id, draft);
  else drafts.delete(id);
  write();
}
