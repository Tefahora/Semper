import { useSyncExternalStore } from "react";
import { api } from "./api";
import { told } from "./told";
import ear from "./ear.ts?worker&url";

/** What the model hears: so many numbers a second. */
const RATE = 16_000;
/** Below this, there is only the noise of the room. */
const QUIET = 0.01;
/** Forgotten, it does not listen for ever. */
const LONGEST = 10 * 60_000;

/** The model, for the whole app: how much of it came while it is downloaded. */
interface Model {
  ready: boolean;
  size: number;
  came: number | null;
}
let model: Model = { ready: false, size: 0, came: null };
const { subscribe, tell } = told();
const set = (next: Partial<Model>) => {
  model = { ...model, ...next };
  tell();
};
export const useModel = () => useSyncExternalStore(subscribe, () => model);
export async function lookForModel(): Promise<Model> {
  set(await api.dictation());
  return model;
}
/** False if the user stopped it. */
export async function getModel(): Promise<boolean> {
  set({ came: 0 });
  try {
    const ready = await api.prepareDictation((came) => set({ came }));
    set({ ready });
    return ready;
  } finally {
    set({ came: null });
  }
}
export async function removeModel(): Promise<void> {
  await api.removeDictation();
  set({ ready: false });
}

const loudness = (part: Float32Array) => Math.sqrt(part.reduce((sum, value) => sum + value * value, 0) / part.length);
const MOMENT = RATE / 10;

/** Whether somebody spoke, for so many tenths of a second. A model that is given no voice makes words up. */
export function isHeard(sound: Float32Array, long = 1): boolean {
  let heard = 0;
  for (let from = 0; from < sound.length && heard < long; from += MOMENT) {
    if (loudness(sound.subarray(from, from + MOMENT)) > QUIET) heard++;
  }
  return heard >= long;
}
/** With less, the model takes a language for another: nothing is shown yet. */
const CLEAR = 10;

/** What is said before is long enough to be understood alone. */
const SENSE = 8 * RATE;
/** Writing it again and again would take too long. */
const MUCH = 25 * RATE;

/** Where a long sound can be cut, so that its beginning is written once and for all: in its last silence of half a second. */
export function cut(sound: Float32Array): number | null {
  if (sound.length < SENSE) return null;
  let quiet = 0;
  let found: number | null = null;
  let least = { at: SENSE, loud: Infinity };
  for (let from = SENSE / 2; from + MOMENT <= sound.length; from += MOMENT) {
    const loud = loudness(sound.subarray(from, from + MOMENT));
    quiet = loud > QUIET ? 0 : quiet + 1;
    if (quiet >= 5) found = from + MOMENT - (quiet * MOMENT) / 2;
    if (loud < least.loud) least = { at: from + MOMENT / 2, loud };
  }
  return found ?? (sound.length > MUCH ? least.at : null);
}

export interface Listening {
  /** All the words, empty when nobody spoke. */
  write: () => Promise<string>;
  cancel: () => void;
}

/** Between two looks at what is said. */
const LOOK = 600;
const wait = (time: number) => new Promise((done) => setTimeout(done, time));
const join = (before: string, after: string) => [before, after].filter(Boolean).join(" ");

/** Listens to the microphone until one of its functions is called, or `onLong`. */
export async function listen(told: {
  onLong: () => void;
  /** How loud it is, from 0 to 1, about 20 times a second. */
  onLevel: (level: number) => void;
  /** The words so far. The last ones can still change. */
  onWords: (words: string) => void;
}): Promise<Listening> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const context = new AudioContext({ sampleRate: RATE });
  let over = false;
  const close = () => {
    over = true;
    clearTimeout(forgotten);
    for (const track of stream.getTracks()) track.stop();
    void context.close();
  };
  const forgotten = setTimeout(told.onLong, LONGEST);
  /** What was said since the last cut. */
  let pieces: Float32Array[] = [];
  const pending = () => {
    const sound = new Float32Array(pieces.reduce((sum, { length }) => sum + length, 0));
    let at = 0;
    for (const piece of pieces) {
      sound.set(piece, at);
      at += piece.length;
    }
    return sound;
  };
  try {
    await context.audioWorklet.addModule(ear);
    const node = new AudioWorkletNode(context, "ear", { numberOfOutputs: 0, channelCount: 1, channelCountMode: "explicit" });
    node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      if (over) return;
      pieces.push(data);
      told.onLevel(Math.min(1, data.reduce((most, value) => Math.max(most, Math.abs(value)), 0) * 2));
    };
    context.createMediaStreamSource(stream).connect(node);
  } catch (problem) {
    close();
    throw problem;
  }

  /** The words before the last cut. */
  let sure = "";
  /** How much of what is pending was already written. */
  let seen = 0;
  const settle = async (sound: Float32Array) => {
    const at = cut(sound);
    if (at === null) return false;
    const words = isHeard(sound.subarray(0, at)) ? await api.dictate(sound.slice(0, at)) : "";
    sure = join(sure, words);
    pieces = [pending().slice(at)];
    seen = 0;
    return true;
  };
  const follow = async () => {
    let rest = LOOK;
    while (!over) {
      await wait(rest);
      if (over) return;
      const sound = pending();
      if (!isHeard(sound.subarray(seen))) continue;
      const began = performance.now();
      if (await settle(sound)) {
        // What comes after is written at once: no word leaves the screen for long.
        rest = 0;
        continue;
      }
      if (!isHeard(sound, CLEAR)) {
        rest = LOOK;
        continue;
      }
      const words = await api.dictate(sound);
      seen = sound.length;
      if (!over) told.onWords(join(sure, words));
      // At least half of the time is left to the other programs.
      rest = Math.max(LOOK, performance.now() - began);
    }
  };
  // If it fails, the words are asked for once more at the end, where the user is told.
  const following = follow().catch((problem: unknown) => console.warn(problem));
  return {
    write: async () => {
      close();
      await following;
      let sound = pending();
      while (await settle(sound)) sound = pending();
      return join(sure, isHeard(sound) ? await api.dictate(sound) : "");
    },
    cancel: close,
  };
}
