/**
 * The line where an agent says what it does, as a small stage: the object and the words are one movement. Going right, the object
 * writes the sentence behind it and pushes the old one out; going left, it takes the old one back. At rest it stays beside the
 * words. Pure functions, in pixels: `Scene.tsx` shows them.
 */
import { bump, clamp, mix, type Move, NIB, smooth } from "./alive";

/** Decided once, when a step begins. */
interface Staged {
  /** Where the object ends. */
  place: number;
  /** How the words come, and how those before them go. */
  come: "out" | "behind" | "typed" | "rise";
  old: "fade" | "taken" | "pushed" | "gathered";
  /** The time to go back to the beginning of the line. */
  back: number;
  /** It comes from the end of the line. */
  away: boolean;
}
export interface Scene extends Staged {
  state: Move;
  at: number;
  /** Where each letter ends, from the start of the sentence. */
  letters: number[];
}
export interface Word {
  x: number;
  w: number;
}
/** Further than any line. */
const WHOLE = 1e4;

/** Where the object rests before a sentence. */
export const HOME = 12;
/** Where a sentence begins when the object is before it. */
export const SIDE = 34;
const AFTER: Partial<Record<Move, number>> = { search: 18, write: 18, wait: 15 };
/** The size of an object: 24 px for its square of 100. */
export const UNIT = 24 / 100;
/** Where each object rests, and how its words come: behind it, out of it, or typed. */
export const PLAY: Record<Move, { rest: "before" | "after"; come: "out" | "behind" | "typed" }> = {
  think: { rest: "before", come: "out" }, search: { rest: "after", come: "behind" }, read: { rest: "before", come: "out" },
  write: { rest: "after", come: "behind" }, run: { rest: "before", come: "typed" }, wait: { rest: "after", come: "behind" },
};
/** Decided once, when a step begins with the object at `x`. */
export function staged(state: Move, x: number, wide: number, same: boolean): Staged {
  const { rest, come } = PLAY[state], away = x - HOME > 20, place = rest === "before" ? HOME : wide + (AFTER[state] ?? 0);
  // It is already at the end, and only has to end another sentence: no need to run.
  if ((state === "wait" || same) && away && rest === "after") return { place, come: "rise", old: "fade", back: 0, away };
  return { place, come, away, back: away ? 0.2 : 0.14, old: away ? "taken" : rest === "after" ? "pushed" : "gathered" };
}
const SWEEP = 0.5;
const glide = (p: number) => { p = clamp(p); return p * p * (3 - 2 * p); };
/** Where the object of a step wants to be. */
const wanted = ({ place, come, back }: Staged, t: number) => (come === "behind" ? mix(HOME, place, glide((t - back) / SWEEP)) : place);
const pull = ({ come, back, away }: Staged, t: number) => (come === "behind" ? smooth(t / (away ? back + 0.04 : 0.12)) : smooth(t / (away ? 0.34 : 0.3)));
/** Where the object is, with the move of each step over the one before. */
export function placeAt(scenes: Scene[], index: number, now: number): number {
  const scene = scenes[index];
  if (!scene) return HOME;
  const t = now - scene.at;
  return mix(placeAt(scenes, index - 1, now), wanted(scene, t), pull(scene, t));
}
const TYPE = [0.3, 0.38] as const;
/** The hand that writes goes up and down. */
export const hop = (scenes: Scene[], now: number) => scenes.reduce((all, { state, come, at, back }) => all + (state === "write" && come === "behind" ? 1.3 * bump((now - at - back) / SWEEP) * Math.sin((now - at) * 38) : 0), 0);
/** Where the last typed letter ends, from the start of the sentence. */
export const typedTo = (letters: number[], t: number) => { const to = (letters.at(-1) ?? 0) * clamp((t - TYPE[0]) / TYPE[1]); return letters.reduce((far, x) => (x <= to + 0.5 ? x : far), 0); };

/** What is seen of a sentence: from `left` to `right`, and each word { x, y, scale, opacity }. */
export function sentence(scenes: Scene[], i: number, now: number, words: Word[]) {
  const scene = scenes[i]!, t = now - scene.at, begin = PLAY[scene.state].rest === "before" ? SIDE : 0;
  let [left, right, opacity] = [-20, WHOLE, 1];
  const lens = scene.state === "search";
  if (scene.come === "behind") right = t > scene.back + SWEEP ? WHOLE : wanted(scene, t) - mix(30, 13, smooth(t / 0.2)) + (scene.state === "write" ? (13 + NIB * UNIT) * smooth((t - 0.2) / 0.15) : 0);
  if (scene.come === "typed") right = t > TYPE[0] + TYPE[1] ? WHOLE : begin + typedTo(scene.letters, t);
  let each = words.map(({ x, w }, k) => {
    const late = Math.min(0.05, 0.2 / words.length) * k, coming = (from: number, long = 0.32) => smooth((t - from - late) / long);
    // Out of the object: from its side, a little smaller.
    if (scene.come === "out") {
      const p = coming(scene.away ? 0.17 : 0.13), book = scene.state === "read", q = 1 - p;
      return { x: (book ? -16 : -11) * q, y: book ? -9 * Math.sin(Math.PI * p) * q - 1 * q : 0, scale: 1 - (book ? 0.3 : 0.12) * q, opacity: p };
    }
    if (scene.come === "rise") { const p = coming(0.12, 0.28); return { x: 0, y: 6 * (1 - p), scale: 1, opacity: p }; }
    // Under the lens a word grows, and it calms down after it.
    if (lens) { const d = (wanted(scene, t) - 13 - (x + w / 2)) / (w / 2 + 16); return { x: 0, y: 0, scale: 1 + 0.1 * bump((d + 1) / 2) * (1 - smooth((t - scene.back - SWEEP + 0.08) / 0.2)), opacity: 1 }; }
    return { x: 0, y: 0, scale: 1, opacity: 1 };
  });
  const next = scenes[i + 1];
  if (next) {
    const s = now - next.at, x = placeAt(scenes, i + 1, now);
    if (next.old === "taken") { right = Math.min(right, x - 13 * smooth(s / 0.1)); opacity = 1 - smooth((s - 0.2) / 0.12); }
    if (next.old === "pushed") { left = Math.max(left, x + 13 - 12 * (1 - smooth(s / 0.1))); opacity = 1 - smooth((s - 0.3) / 0.28); }
    if (next.old === "fade") opacity = 1 - smooth(s / 0.18);
    if (next.old === "gathered") each = each.map((word, k) => {
      const p = smooth((s - 0.02 * k) / 0.2); return { ...word, x: word.x - 16 * p, scale: word.scale * (1 - 0.12 * p), opacity: word.opacity * (1 - p) };
    });
    if (s > 0.6) opacity = 0;
  }
  return { left, right, opacity, words: each };
}
