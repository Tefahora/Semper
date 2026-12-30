import { told } from "./told";

/** What the header of the terminal shows when there is only one. Apart: the terminal itself is heavy, and not always there. */
export interface Bar {
  /** What runs. */
  name: string | null;
  add: () => void;
  end: () => void;
}

let now: Bar | null = null;
const all = told();
export const bar = () => now;
export const subscribeBar = all.subscribe;
export function showBar(next: Bar | null) {
  now = next;
  all.tell();
}
