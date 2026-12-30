import { getAllWebviews } from "@tauri-apps/api/webview";
import { preferences, setPreferences, ZOOMS } from "./preferences";
import { t } from "./strings";

/** One step larger or smaller, or back to the usual size. */
export function zoom(way: 1 | -1 | 0) {
  const now = preferences().zoom;
  const next = way === 0 ? 100 : way > 0 ? ZOOMS.find((one) => one > now) : ZOOMS.findLast((one) => one < now);
  if (next && next !== now) setPreferences({ zoom: next });
  // Also at the end of the scale: it says why nothing moves.
  tell?.();
}

/** How long the size stays on the screen, unless the pointer is on it. */
const STAYS = 2000;
/** Says the size in the window that the user is in. */
let tell: (() => void) | undefined;

/** The size, for a moment, with what changes it. In the title bar: a web page beside the chat covers all the rest. */
export function showZoom(other: Window): void {
  const page = other.document;
  const box = page.createElement("div");
  box.className = "zoom";
  box.popover = "manual";
  const button = (words: string, title: string, way: 1 | -1 | 0) => {
    const made = page.createElement("button");
    made.className = "quiet";
    made.textContent = words;
    if (title) made.title = title;
    made.addEventListener("click", () => zoom(way));
    return made;
  };
  const size = page.createElement("output");
  let timer = 0;
  const hide = () => box.matches(":popover-open") && box.hidePopover();
  const wait = () => {
    other.clearTimeout(timer);
    timer = other.setTimeout(hide, STAYS);
  };
  box.addEventListener("pointerenter", () => other.clearTimeout(timer));
  box.addEventListener("pointerleave", wait);
  page.body.append(box);

  const show = () => {
    const now = preferences().zoom;
    // Made again: the language may have changed.
    if (!box.matches(":popover-open")) {
      const reset = button(t.zoomReset, "", 0);
      reset.classList.add("reset");
      box.replaceChildren(button("−", t.zoomOut, -1), size, button("+", t.zoomIn, 1), reset);
      box.showPopover();
    }
    size.textContent = `${now} %`;
    const [less, , more, reset] = box.children as unknown as HTMLButtonElement[];
    less!.disabled = now === ZOOMS[0];
    more!.disabled = now === ZOOMS.at(-1);
    reset!.disabled = now === 100;
    if (!box.matches(":hover")) wait();
  };
  const here = () => {
    tell = show;
  };
  for (const kind of ["pointermove", "wheel", "focus"] as const) other.addEventListener(kind, here, { capture: true, passive: true });
  tell ??= show;
}

/** Every window of the app has the same size. The web pages beside the chat keep theirs. */
export async function applyZoom() {
  for (const view of await getAllWebviews()) {
    if (!view.label.startsWith("preview")) await view.setZoom(preferences().zoom / 100);
  }
}

/** What a notch of a wheel gives. Two fingers give much less at a time. */
const NOTCH = 100;
/** Ctrl and the wheel, wherever nothing else uses them. */
export function zoomWithWheel(target: Window) {
  let turned = 0;
  let last = 0;
  const turn = (event: WheelEvent) => {
    if (!event.ctrlKey || event.defaultPrevented) return;
    event.preventDefault();
    if (event.timeStamp - last > 400 || turned * event.deltaY < 0) turned = 0;
    last = event.timeStamp;
    // The distance shrinks as the window grows.
    turned += (event.deltaY * preferences().zoom) / 100;
    if (Math.abs(turned) < NOTCH * 0.9) return;
    zoom(turned < 0 ? 1 : -1);
    turned = 0;
  };
  target.addEventListener("wheel", turn, { passive: false });
}
