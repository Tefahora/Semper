import { expect, test } from "vitest";
import { cut, isHeard } from "./dictation";

test("a silence, or the noise of the room, is not a voice", () => {
  const sound = new Float32Array(16_000 * 3);
  expect(isHeard(sound)).toBe(false);
  expect(isHeard(sound.map((_, at) => 0.004 * Math.sin(at)))).toBe(false);
  // One short word in a long silence.
  sound.set(new Float32Array(3_200).map((_, at) => 0.1 * Math.sin(at)), 20_000);
  expect(isHeard(sound)).toBe(true);
  expect(isHeard(new Float32Array(0))).toBe(false);
});

test("a long sound is cut in its last silence", () => {
  const rate = 16_000;
  const voice = (seconds: number, silences: [number, number][]) =>
    new Float32Array(rate * seconds).map((_, at) =>
      silences.some(([from, to]) => at >= from * rate && at < to * rate) ? 0 : 0.1 * Math.sin(at),
    );
  // Short, or without a pause: it is written whole again.
  expect(cut(voice(6, [[4.5, 5.5]]))).toBeNull();
  expect(cut(voice(12, [[6, 6.3]]))).toBeNull();
  const at = cut(voice(12, [[5, 6], [9, 10]]))! / rate;
  expect(at).toBeGreaterThan(9.2);
  expect(at).toBeLessThan(9.8);
  // Somebody who does not breathe.
  const forced = cut(voice(26, [[15, 15.2]]))! / rate;
  expect(forced).toBeGreaterThan(14.9);
  expect(forced).toBeLessThan(15.3);
});
