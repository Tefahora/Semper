/**
 * What shows on hover, in the look of Semper. The code only writes `title`, as for the tip of Windows: this one takes its
 * place, also when the keyboard brings the user there.
 */

/** Time to go past without showing anything. */
const WAIT = 500;
/** After one, the next one comes at once: the user is looking for something. */
const NEXT = 300;
const GAP = 6;
const EDGE = 8;

/** Where a tip is written: an attribute, or a `title` in a drawing. */
interface Source {
  on: Element;
  text: string;
  /** Windows would show its own too. */
  hide: () => void;
  back: () => void;
}

function sourceOf(from: Element | null): Source | null {
  for (let on = from; on; on = on.parentElement) {
    const inside = on instanceof SVGElement || on.namespaceURI?.endsWith("svg") ? on.querySelector(":scope > title") : null;
    const text = inside ? inside.textContent : on.getAttribute("title");
    if (!text?.trim()) continue;
    const element = on;
    return {
      on,
      text,
      hide: () => (inside ? (inside.textContent = "") : element.removeAttribute("title")),
      back: () => {
        // The page may have written another one meanwhile.
        if (inside) inside.textContent ||= text;
        else if (!element.hasAttribute("title")) element.setAttribute("title", text);
      },
    };
  }
  return null;
}

/** The tip would only repeat what is read there, whole. */
function repeats(source: Source): boolean {
  // A drawing has none. Not `instanceof`: a panel may be in a window of its own.
  const read = (source.on as Partial<HTMLElement>).innerText;
  if (!read?.includes(source.text.trim())) return false;
  return [source.on, ...source.on.querySelectorAll("*")].every((part) => part.scrollWidth <= part.clientWidth || !part.clientWidth);
}

/** `other` is the window of the app, or one of a panel. */
export function showTips(other: Window): void {
  const page = other.document;
  const tip = page.createElement("div");
  tip.className = "tip";
  tip.popover = "manual";
  // It says what the element already says.
  tip.setAttribute("aria-hidden", "true");
  page.body.append(tip);

  let source: Source | null = null;
  let timer = 0;
  let closed = 0;

  const place = (on: Element) => {
    const near = on.getBoundingClientRect();
    const { width, height } = tip.getBoundingClientRect();
    const { innerWidth, innerHeight } = other;
    if (on.closest(".groups .row")) {
      // Under it, it would cover the next one of the list.
      tip.style.left = `${Math.round(near.right + GAP)}px`;
      tip.style.top = `${Math.round(near.top + (near.height - height) / 2)}px`;
      return;
    }
    const left = Math.max(EDGE, Math.min(near.left + (near.width - width) / 2, innerWidth - width - EDGE));
    const under = near.bottom + GAP;
    const over = near.top - GAP - height;
    // Nothing can be drawn above a site.
    const site = page.querySelector(".preview > .page")?.getBoundingClientRect();
    const hidden = !!site?.width && under + height > site.top && under < site.bottom && left + width > site.left && left < site.right;
    const top = (under + height + EDGE > innerHeight || hidden) && over >= 0 ? over : under;
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  };
  const show = () => {
    if (!source?.on.isConnected) return leave();
    // A title of the list that is read whole needs no tip.
    const words = source.on.querySelector(":scope > .words");
    if (words && words.scrollWidth <= words.clientWidth) return;
    if (repeats(source)) return;
    tip.textContent = source.text;
    // Again: what opened since then must stay under it.
    if (tip.matches(":popover-open")) tip.hidePopover();
    tip.showPopover();
    place(source.on);
  };
  // `Copy` becomes `Copied` under the pointer.
  const changes = new MutationObserver(() => {
    // Emptied by the page: nothing is under the pointer any more.
    if (source?.on.getAttribute("title") === "") return leave();
    const next = source && sourceOf(source.on);
    if (!next || next.on !== source?.on) return;
    source = next;
    next.hide();
    if (tip.matches(":popover-open")) show();
  });
  const close = () => {
    other.clearTimeout(timer);
    if (!tip.matches(":popover-open")) return;
    tip.hidePopover();
    closed = Date.now();
  };
  const leave = () => {
    close();
    changes.disconnect();
    source?.back();
    source = null;
  };
  const come = (next: Source | null) => {
    leave();
    if (!next) return;
    source = next;
    next.hide();
    changes.observe(next.on, { attributes: true, attributeFilter: ["title"] });
    timer = other.setTimeout(show, Date.now() - closed < NEXT ? 0 : WAIT);
  };

  page.addEventListener("pointerover", (event) => {
    const target = event.target as Element;
    if (event.pointerType === "touch") return;
    // Its title is away: it must not be taken for one without.
    const own = sourceOf(target);
    if (source?.on.contains(target) && (!own || !source.on.contains(own.on))) return;
    come(own);
  });
  page.documentElement.addEventListener("pointerleave", leave);
  page.addEventListener("focusin", (event) => {
    const target = event.target as Element;
    if (target.matches(":focus-visible:not(input, textarea, [contenteditable])")) come(sourceOf(target));
  });
  page.addEventListener("focusout", leave);
  for (const kind of ["pointerdown", "keydown", "wheel"] as const) {
    page.addEventListener(kind, close, { capture: true, passive: true });
  }
}
