/** Shows the large flower of the home page (`iris.ts`). It draws by itself, outside React, and only what is seen to move. */
import { useEffect, useRef } from "react";
import type { Point } from "./alive";
import { Life, type Mood, paint, type Pose, SETTLED, still, VIEW } from "./iris";
import { subscribe } from "./preferences";
import { mayMove, partsOf } from "./Scene";

/** Pixels: the flower itself is 56 wide. */
const SIZE = 67;
/** Seconds: a picture is drawn 60 times a second at most, and one that would look the same is not drawn. */
const PICTURE = 1 / 62;
/** Dots of the screen: a smaller move is not seen, and each picture makes the window be put together again. */
const VISIBLE = 0.45;
const CALM = 1000 / 24;
/** How long it opens before it may do something else. */
const OPENING = 1.2;
/** It opens once, with the app: to come back home is not an event. */
let opened = false;

const numbers = ({ turn, petals, hole, ask, sign }: Pose) => [
  ...[turn, hole, ask * 100],
  ...petals.flatMap((petal) => [petal.distance, petal.radius]),
  ...(sign ?? []).flatMap((points) => points.filter((_, index) => index % 16 === 0).flat()),
];

class Play {
  private pen: CanvasRenderingContext2D;
  private life = new Life();
  private mood: Mood | null = null;
  /** What comes when it is open. */
  private wanted: Mood | null = null;
  /** Seconds, only while it is seen. */
  private now = 0;
  private since = 0;
  private last = 0;
  private timer = 0;
  private frame = 0;
  private seen = true;
  private picture!: ImageData;
  private colours: [number[], number[]] = [[], []];
  private drawn: number[] = [];
  private off: (() => void)[];

  constructor(private canvas: HTMLCanvasElement) {
    this.pen = canvas.getContext("2d", { willReadFrequently: true })!;
    const eye = new IntersectionObserver(([entry]) => {
      this.seen = entry!.isIntersecting;
      this.wake();
    });
    eye.observe(canvas);
    const dark = matchMedia("(prefers-color-scheme: dark)");
    const recolour = () => requestAnimationFrame(() => canvas.isConnected && this.again());
    dark.addEventListener("change", recolour);
    this.off = [() => eye.disconnect(), () => dark.removeEventListener("change", recolour), subscribe(recolour)];
    this.colour();
    if (!opened && mayMove()) this.begin("open");
    opened = true;
  }

  end() {
    this.off.forEach((stop) => stop());
    this.rest();
  }

  go(mood: Mood) {
    if (this.mood === "open" && this.now - this.since < OPENING) this.wanted = mood;
    else if (this.mood === null || (mood !== this.mood && !(mood === "calm" && this.mood === "open"))) this.begin(mood);
    this.wake();
  }

  private begin(mood: Mood) {
    // Without anything before it, it is simply there.
    if (this.mood === null && mood !== "open") this.now = SETTLED;
    this.life.go(mood, this.mood === null ? 0 : this.now);
    this.since = this.mood === null ? 0 : this.now;
    this.mood = mood;
    this.wanted = null;
  }

  private colour() {
    const colour = () => partsOf(getComputedStyle(this.canvas).color);
    const ink = colour();
    this.canvas.className = "asking";
    this.colours = [ink, colour()];
    this.canvas.className = "";
  }

  private again() {
    this.colour();
    this.drawn = [];
    this.wake();
  }

  private draw(pose: Pose) {
    const size = Math.round(SIZE * devicePixelRatio);
    const next = [size, ...numbers(pose)];
    if (this.drawn.length && next.every((value, index) => Math.abs(value - this.drawn[index]!) < (VISIBLE * VIEW) / size)) return false;
    if (!this.picture || this.canvas.width !== size) {
      this.canvas.width = this.canvas.height = size;
      this.picture = this.pen.createImageData(size, size);
    }
    this.drawn = next;
    // Whole, the question mark is drawn from its outlines: much lighter.
    if (pose.ask === 1 && pose.sign) this.outline(pose.sign, size);
    else {
      paint(this.picture.data, size, pose, ...this.colours);
      this.pen.putImageData(this.picture, 0, 0);
    }
    return true;
  }

  private outline(sign: Point[][], size: number) {
    const [scale, { pen }] = [size / VIEW, this];
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, size, size);
    pen.setTransform(scale, 0, 0, scale, size / 2, size / 2);
    pen.fillStyle = `color(srgb ${this.colours[1].join(" ")})`;
    for (const points of sign) {
      pen.beginPath();
      points.forEach(([x, y]) => pen.lineTo(x, y));
      pen.fill();
    }
  }

  private rest() {
    clearTimeout(this.timer);
    cancelAnimationFrame(this.frame);
  }

  private wake() {
    this.rest();
    if (!this.mood || !this.seen) return;
    if (!mayMove()) {
      if (this.wanted) this.begin(this.wanted);
      this.draw(still(this.mood));
      return;
    }
    this.last = performance.now();
    this.next(true);
  }

  private next(moving: boolean) {
    const step = () => {
      // The clock of the screen stops by itself when the window is hidden.
      this.frame = requestAnimationFrame(() => {
        const time = performance.now();
        const passed = (time - this.last) / 1000;
        if (passed < PICTURE) return this.next(true);
        this.last = time;
        this.now += Math.min(0.05, passed);
        if (this.wanted && this.now - this.since >= OPENING) {
          const wanted = this.wanted;
          this.wanted = null;
          this.go(wanted);
          return;
        }
        const drawn = this.draw(this.life.at(this.now));
        const over = this.now - this.since > SETTLED && (this.mood === "calm" || this.mood === "open");
        // Once it is there, the question mark moves gently: as in a conversation, 24 pictures a second are enough.
        const calm = this.mood === "wait" && this.now - this.since > SETTLED;
        if (!over) this.next(!calm && (drawn || this.now - this.since < SETTLED));
      });
    };
    if (moving) step();
    else this.timer = window.setTimeout(step, CALM);
  }
}

export function Flower({ mood }: { mood: Mood }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const play = useRef<Play | null>(null);
  useEffect(() => {
    const own = new Play(canvas.current!);
    play.current = own;
    return () => own.end();
  }, []);
  useEffect(() => play.current?.go(mood), [mood]);
  return (
    <div className="flower" aria-hidden="true">
      <canvas ref={canvas} style={{ width: SIZE, height: SIZE }} />
    </div>
  );
}
