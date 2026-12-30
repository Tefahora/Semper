/**
 * Shows the object and the sentence of an agent at work (`alive.ts`, `choreography.ts`). It draws by itself, outside React: on a
 * small surface above the line, that the graphics card lays over the window, and on the words by transforms only.
 */
import { type ReactNode, useEffect, useRef } from "react";
import { DONE, LOGO, look, type Move, OBJECTS, type Piece, planned, smooth, type Step } from "./alive";
import { HOME, hop, PLAY, placeAt, type Scene as Staging, sentence, SIDE, staged, typedTo, UNIT, type Word } from "./choreography";
import { Logo } from "./Logo";
import { preferences, subscribe } from "./preferences";

/** Whether things may move: the user can say no in Windows or in Semper. */
export const mayMove = () => !preferences().still && !matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Around the line: an object is a little higher than its place, and passes its ends. */
const [MARGIN, HEIGHT] = [10, 44];
/** What stays free after a sentence: the object, then the time and the arrow. */
const [ENDING, TIME] = [36, 92];
/** At rest, a picture only for a move that is seen, in dots of the screen: each one makes the window be put together again. */
const VISIBLE = 0.45;
const CALM = 1000 / 24;
/** The iris opens as a spring: with fewer pictures it would jump. It is slow the rest of the time. */
const BRISK = 1000 / 60;

interface Layer extends Staging {
  outer: HTMLElement;
  inner: HTMLElement;
  line: HTMLElement;
  spans: HTMLElement[];
  words: Word[];
  wide: number;
  colour: number[];
}
type Act = Step & { text: string; layer: Layer };

/** The three parts of a colour of the page, from 0 to 1. */
export function partsOf(colour: string): number[] {
  const parts = (colour.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  return colour.startsWith("rgb") ? parts.map((part) => part / 255) : parts;
}

/** Chinese and Japanese have no space between words. */
function cut(text: string): string[] {
  if (!/[\u3040-\u30ff\u4e00-\u9fff]/.test(text)) return text.split(/(?<=\s)/);
  return Array.from(new Intl.Segmenter(undefined, { granularity: "word" }).segment(text), ({ segment }) => segment);
}

/** A piece in front keeps the gap of the logo around itself: four pieces are seen even when they cross. */
function draw(pen: CanvasRenderingContext2D, pieces: Piece[], unit: number, x: number, y: number) {
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.clearRect(0, 0, pen.canvas.width, pen.canvas.height);
  pen.setTransform(unit, 0, 0, unit, x, y);
  pen.lineJoin = "round";
  pen.lineWidth = 2 * (LOGO.gap - 1);
  for (const { points } of [...pieces].sort((a, b) => a.z - b.z)) {
    pen.beginPath();
    points.forEach(([px, py]) => pen.lineTo(px, py));
    pen.closePath();
    pen.globalCompositeOperation = "destination-out";
    pen.stroke();
    pen.fill();
    pen.globalCompositeOperation = "source-over";
    pen.fill();
  }
}

class Play {
  private canvas: HTMLCanvasElement;
  private pen: CanvasRenderingContext2D;
  private page: Window;
  private acts: Act[] = [];
  /** Seconds, only while it is seen. */
  private now = 0;
  private last = 0;
  private timer = 0;
  private frame = 0;
  private seen = true;
  private drawn: Piece[] = [];
  /** Of the screen for each of ours, when the surface was made. */
  private dots = 0;
  private moves = mayMove();
  private off: (() => void)[];

  constructor(
    private stage: HTMLElement,
    /** Goes after what is said. */
    private after: HTMLElement | null,
  ) {
    this.page = stage.ownerDocument.defaultView ?? window;
    this.canvas = stage.appendChild(stage.ownerDocument.createElement("canvas"));
    this.pen = this.canvas.getContext("2d")!;
    this.fit();
    const size = new ResizeObserver(() => this.again());
    size.observe(stage);
    const eye = new IntersectionObserver(([entry]) => {
      this.seen = entry!.isIntersecting;
      this.wake();
    });
    eye.observe(stage);
    // Windows goes from light to dark: the page has its new colours at the next picture.
    const dark = matchMedia("(prefers-color-scheme: dark)");
    const recolour = () => requestAnimationFrame(() => this.canvas.isConnected && this.again());
    dark.addEventListener("change", recolour);
    this.off = [
      () => size.disconnect(),
      () => eye.disconnect(),
      () => dark.removeEventListener("change", recolour),
      subscribe(() => this.again()),
    ];
  }

  end() {
    this.off.forEach((stop) => stop());
    this.rest();
    this.acts.forEach(({ layer }) => layer.outer.remove());
    this.canvas.remove();
  }

  /** The agent does something else, or the same with other words. */
  go(state: Move, text: string) {
    const before = this.acts.at(-1);
    if (before?.state === state && before.text === text) return;
    // The same object goes on with its life.
    const same = before?.state === state;
    const [at, born] = [this.now, same ? before.born : this.now];
    const x = before ? this.place() : HOME;
    const layer = this.write(state, text, x, same);
    const act: Act = { state, text, at, born, layer };
    if (before) act.plan = planned(this.pieces(), OBJECTS[state](0, 1));
    // Without anything before it, it is simply there.
    else layer.at = act.at = act.born = at - 2 * DONE;
    this.acts.push(act);
    if (this.after) {
      const far = PLAY[state].rest === "before" ? SIDE + layer.wide + (state === "run" ? 10 : 0) : layer.place + HOME;
      const was = Number(this.after.dataset.x ?? 0);
      this.after.dataset.x = String(far);
      this.after.style.transform = `translateX(${Math.round(far) + 14}px)`;
      // To come closer, it waits until the old words are gone.
      this.after.style.transitionDelay = far < was ? "0.35s" : "0s";
    }
    this.paint();
    this.wake();
  }

  private place = () => placeAt(this.acts.map(({ layer }) => layer), this.acts.length - 1, this.now);

  /** In a line, the cursor of the terminal follows the letters. */
  private pieces() {
    const x = this.place();
    return look(this.acts, this.now, (index) => {
      const { state, layer } = this.acts[index]!;
      if (state !== "run" || !layer.wide) return undefined;
      return (SIDE + 3 + typedTo(layer.letters, this.now - layer.at) - x) / UNIT;
    });
  }

  /** The size of the line, the colours or the wish for calm changed: what is said is written again, where it was. */
  private again() {
    this.moves = mayMove();
    this.fit();
    const current = this.acts.at(-1);
    if (!current) return;
    this.acts.forEach(({ layer }) => layer.outer.remove());
    this.acts = [];
    this.go(current.state, current.text);
  }

  private fit() {
    const [dots, width] = [this.page.devicePixelRatio, this.stage.offsetWidth + 2 * MARGIN];
    this.dots = dots;
    this.canvas.width = Math.round(width * dots);
    this.canvas.height = Math.round(HEIGHT * dots);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${HEIGHT}px`;
  }

  /** Writes a sentence and measures it once. What does not fit is one last piece, cut with an ellipsis. */
  private write(state: Move, text: string, x: number, same: boolean): Layer {
    const page = this.stage.ownerDocument;
    const outer = this.stage.insertBefore(page.createElement("div"), this.canvas);
    outer.className = `sentence ${state === "wait" ? "asking" : state}`;
    const inner = outer.appendChild(page.createElement("div"));
    const line = inner.appendChild(page.createElement("span"));
    const begin = PLAY[state].rest === "before" ? SIDE : 0;
    const room = this.stage.offsetWidth - TIME - (begin || ENDING);
    line.style.left = `${begin}px`;
    const parts = text ? cut(text) : [];
    const spans = parts.map((part) => {
      const span = line.appendChild(page.createElement("span"));
      span.textContent = part;
      return span;
    });
    const measure = () => spans.map((span) => ({ x: span.offsetLeft, w: span.getBoundingClientRect().width }));
    let sizes = measure();
    const over = sizes.findIndex((size) => size.x + size.w > room);
    if (over >= 0) {
      const at = over && room - sizes[over]!.x < 24 ? over - 1 : over;
      spans[at]!.textContent = parts.slice(at).join("");
      spans.splice(at + 1).forEach((span) => span.remove());
      spans[at]!.className = "cut";
      spans[at]!.style.maxWidth = `${Math.max(0, room - sizes[at]!.x)}px`;
      sizes = measure();
      line.title = text;
    }
    const wide = sizes.length ? sizes.at(-1)!.x + sizes.at(-1)!.w : 0;
    const letters: number[] = [];
    if (PLAY[state].come === "typed") {
      const [range, from] = [page.createRange(), line.getBoundingClientRect().left];
      for (const { firstChild } of spans) {
        for (let index = 1; index <= (firstChild?.textContent?.length ?? 0); index++) {
          range.setStart(firstChild!, index - 1);
          range.setEnd(firstChild!, index);
          letters.push(Math.min(wide, range.getBoundingClientRect().right - from));
        }
      }
    }
    const words = sizes.map((size) => ({ x: size.x + begin, w: size.w }));
    const colour = partsOf(this.page.getComputedStyle(outer).color);
    return { ...staged(state, x, wide, same), state, at: this.now, letters, outer, inner, line, spans, words, wide, colour };
  }

  /** Whether the object moved enough to be drawn again. */
  private moved = (pieces: Piece[]) =>
    pieces.some(({ points }, piece) =>
      points.some(([x, y], at) => {
        const old = this.drawn[piece]?.points[at];
        return !old || Math.max(Math.abs(x - old[0]), Math.abs(y - old[1])) * UNIT * this.page.devicePixelRatio > VISIBLE;
      }),
    );

  /** `withWords`: false once they are calm, only the object is drawn. */
  private paint(pieces = this.pieces(), withWords = true) {
    // The window went to a screen with another scale.
    if (this.page.devicePixelRatio !== this.dots) this.fit();
    const layers = this.acts.map(({ layer }) => layer);
    const [now, x, dots] = [this.now, this.place(), this.page.devicePixelRatio];
    this.drawn = pieces;
    let colour = layers[0]!.colour;
    layers.slice(1).forEach((layer) => {
      const part = smooth((now - layer.at) / 0.45);
      colour = colour.map((value, index) => value + ((layer.colour[index] ?? 0) - value) * part);
    });
    this.pen.fillStyle = `color(srgb ${colour.join(" ")})`;
    draw(this.pen, pieces, UNIT * dots, (MARGIN + x) * dots, this.canvas.height / 2 + hop(layers, now) * dots);
    if (!withWords) return;

    const whole = this.stage.offsetWidth;
    layers.forEach((layer, index) => {
      const { outer, inner, line, spans, words } = layer;
      const said = sentence(layers, index, now, words);
      if (index < layers.length - 1) outer.ariaHidden = "true";
      outer.style.opacity = String(said.opacity);
      // A window as wide as the line, moved so that its edges are where the sentence begins and ends to be seen.
      const [hide, from] = [Math.max(0, whole - said.right), Math.max(0, said.left)];
      outer.style.transform = `translateX(${-hide}px)`;
      inner.style.transform = `translateX(${hide + from}px)`;
      line.style.transform = `translateX(${-from}px)`;
      said.words.forEach((word, at) => {
        const { style } = spans[at]!;
        style.transform = word.x || word.y || word.scale !== 1 ? `translate(${word.x}px, ${word.y}px) scale(${word.scale})` : "none";
        style.opacity = String(word.opacity);
      });
    });
  }

  private rest() {
    this.page.clearTimeout(this.timer);
    this.page.cancelAnimationFrame(this.frame);
    this.timer = this.frame = 0;
  }

  private wake() {
    this.rest();
    if (!this.moves || !this.seen || !this.acts.length) return this.settle();
    this.last = performance.now();
    this.next();
  }

  /** Nothing moves: the last sentence and its object, at their places. */
  private settle() {
    if (this.moves || !this.acts.length) return;
    this.acts.splice(0, this.acts.length - 1).forEach(({ layer }) => layer.outer.remove());
    const [only] = this.acts;
    delete only!.plan;
    only!.at = only!.layer.at = this.now - 2 * DONE;
    only!.born = this.now;
    this.paint();
  }

  private pass() {
    const time = performance.now();
    this.now += Math.min(0.05, (time - this.last) / 1000);
    this.last = time;
  }

  /** While something is said, every picture of the screen. Then only for a move that is seen. */
  private next() {
    // The clock of the screen stops by itself when the window is hidden.
    if (this.now - this.acts.at(-1)!.at < DONE) {
      this.frame = this.page.requestAnimationFrame(() => {
        this.pass();
        this.paint();
        this.next();
      });
      return;
    }
    while (this.acts.length > 1) this.acts.shift()!.layer.outer.remove();
    this.timer = this.page.setTimeout(() => {
      this.pass();
      const pieces = this.pieces();
      if (!this.moved(pieces)) return this.next();
      this.frame = this.page.requestAnimationFrame(() => {
        this.paint(pieces, false);
        this.next();
      });
    }, this.acts.at(-1)!.state === "think" ? BRISK : CALM);
  }
}

/** What the agent does, with what it says of it. `children` comes after the sentence. */
export function Scene({ move, text = "", children }: { move: Move; text?: string; children?: ReactNode }) {
  const stage = useRef<HTMLSpanElement>(null);
  const after = useRef<HTMLSpanElement>(null);
  const play = useRef<Play | null>(null);
  useEffect(() => {
    const own = new Play(stage.current!, after.current);
    play.current = own;
    return () => own.end();
  }, []);
  useEffect(() => play.current?.go(move, text), [move, text]);
  return (
    <span className={text ? "scene" : "scene alone"} role={text ? "status" : undefined} ref={stage}>
      {children && (
        <span className="after" ref={after}>
          {children}
        </span>
      )}
    </span>
  );
}

/** An object at rest, to show it on a page. */
export const Still = ({ move }: { move: Move }) =>
  move === "think" ? (
    <Logo />
  ) : (
    <svg className="logo" viewBox="-54 -54 108 108" fill="currentColor" aria-hidden="true">
      <path d={OBJECTS[move](0, 0).map(({ points }) => `M${points.map((point) => point.map((part) => part.toFixed(1)).join(" ")).join("L")}Z`).join("")} />
    </svg>
  );
