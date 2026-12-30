import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { bounded, largest, smallest, STEP, turned, whole } from "./zooming";
import { t } from "./strings";

/** The room around the picture, on both sides. */
const EDGES = 24;
/** Lower, a larger picture is seen through a slit. */
const LOWEST = 360;
/** Nearer, it is a click on a block and not a move. */
const NEAR = 4;

/** Where a diagram is drawn. With `zooms` it is a map: Ctrl and the wheel, dragging, and buttons for all of it. */
export function Sheet(props: {
  canvas: RefObject<HTMLDivElement | null>;
  zooms: boolean;
  legend: ReactNode;
  children: ReactNode;
}) {
  const { canvas, zooms, legend, children } = props;
  const all = useRef<HTMLDivElement>(null);
  /** Nothing until the user zooms: it takes the width that there is. */
  const [scale, setScale] = useState<number | null>(null);
  const [height, setHeight] = useState<number>();
  /** The place of the picture that must stay where it is on the screen. */
  const held = useRef<{ x: number; y: number; atX: number; atY: number } | null>(null);
  const picture = () => canvas.current!.querySelector<SVGSVGElement>("svg.diagram")!;
  const natural = () => picture().viewBox.baseVal;
  const shown = () => picture().getBoundingClientRect().width / natural().width;

  /** Without a place, around the middle. */
  const zoom = (by: number, at?: { x: number; y: number }) => {
    const box = canvas.current!.getBoundingClientRect();
    const drawing = picture().getBoundingClientRect();
    const { x, y } = at ?? { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    held.current = { x, y, atX: (x - drawing.x) / drawing.width, atY: (y - drawing.y) / drawing.height };
    setHeight((before) => before ?? Math.max(LOWEST, canvas.current!.offsetHeight));
    setScale(bounded(shown() * by));
  };
  const showAll = () => {
    const { clientWidth, clientHeight } = canvas.current!;
    setHeight((before) => before ?? canvas.current!.offsetHeight);
    setScale(whole(natural(), { width: clientWidth - EDGES, height: clientHeight - EDGES }));
    all.current!.scrollIntoView({ block: "nearest" });
  };
  useLayoutEffect(() => {
    const at = held.current;
    held.current = null;
    if (!at) return;
    const drawing = picture().getBoundingClientRect();
    canvas.current!.scrollLeft += drawing.x + at.atX * drawing.width - at.x;
    canvas.current!.scrollTop += drawing.y + at.atY * drawing.height - at.y;
  }, [scale]);

  const latest = useRef(zoom);
  latest.current = zoom;
  useEffect(() => {
    const element = canvas.current;
    if (!element || !zooms) return;
    // Not the size of the app: `zoom.ts` leaves what is used here.
    const turn = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      latest.current(turned(event.deltaY), { x: event.clientX, y: event.clientY });
    };
    let from: { x: number; y: number; left: number; top: number } | null = null;
    const down = (event: PointerEvent) => {
      // Fingers move it by themselves.
      if (event.button !== 0 || event.pointerType === "touch") return;
      // The scroll bars are not the picture.
      const { left, top } = element.getBoundingClientRect();
      if (event.clientX - left > element.clientWidth || event.clientY - top > element.clientHeight) return;
      from = { x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop };
    };
    const move = (event: PointerEvent) => {
      if (!from) return;
      const [x, y] = [event.clientX - from.x, event.clientY - from.y];
      if (!element.hasPointerCapture(event.pointerId)) {
        if (!event.buttons) from = null;
        if (!from || Math.hypot(x, y) < NEAR) return;
        // From here on, letting go is no click on the block under it.
        element.setPointerCapture(event.pointerId);
        element.classList.add("moving");
      }
      element.scrollLeft = from.left - x;
      element.scrollTop = from.top - y;
    };
    const up = () => {
      from = null;
      element.classList.remove("moving");
    };
    element.addEventListener("wheel", turn, { passive: false });
    element.addEventListener("pointerdown", down);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("pointercancel", up);
    return () => {
      up();
      element.removeEventListener("wheel", turn);
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("pointercancel", up);
    };
  }, [zooms]);

  const chosen = zooms ? scale : null;
  const drawn = (
    <div key="drawn" ref={canvas} className="canvas" style={{ height: zooms ? height : undefined }}>
      <div className={chosen === null ? undefined : "sized"} style={{ width: chosen === null ? undefined : chosen * natural().width }}>
        {children}
      </div>
    </div>
  );
  const bar = (
    <div key="bar" className="diagram-key">
      {legend}
      {zooms && (
        <div className="zooms">
          <button
            className="quiet"
            aria-label={t.diagramSmaller}
            title={t.diagramSmaller}
            disabled={chosen !== null && smallest(chosen)}
            onClick={() => zoom(1 / STEP)}
          >
            −
          </button>
          <button className="quiet" title={t.diagramWholeNote} onClick={showAll}>
            {t.diagramWhole}
          </button>
          <button
            className="quiet"
            aria-label={t.diagramLarger}
            title={t.diagramLarger}
            disabled={chosen !== null && largest(chosen)}
            onClick={() => zoom(STEP)}
          >
            +
          </button>
        </div>
      )}
    </div>
  );
  // Large, the picture may go below the window: its buttons must be seen first.
  return (
    <div ref={all} className={`sheet ${zooms ? "map" : ""}`}>
      {zooms ? [bar, drawn] : [drawn, bar]}
    </div>
  );
}
