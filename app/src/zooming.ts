/** Beyond, there is nothing more to read. */
const SMALLEST = 0.25;
const LARGEST = 4;
/** A picture is not drawn larger than this by itself. */
export const USUAL = 1.15;
/** What a press of a button gives. */
export const STEP = 1.25;

export const bounded = (scale: number) => Math.min(LARGEST, Math.max(SMALLEST, scale));
export const smallest = (scale: number) => scale <= SMALLEST;
export const largest = (scale: number) => scale >= LARGEST;

/** A notch of a wheel is one large step, two fingers give many small ones. */
export const turned = (delta: number) => STEP ** (-Math.max(-100, Math.min(100, delta * 3)) / 100);

/** The size at which all of the picture is seen, in this room. */
export const whole = (picture: { width: number; height: number }, room: { width: number; height: number }) =>
  bounded(Math.min(USUAL, room.width / picture.width, room.height / picture.height));
