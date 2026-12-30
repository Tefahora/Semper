/** An artifact as it looks: at a width, at a size, and with its parts to point at. */
import { getCurrentWindow } from "@tauri-apps/api/window";
import { type Ref, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import type { Artifact } from "./api";
import { address } from "./Artifacts";
import { Smaller } from "./icons";
import { Markdown } from "./Markdown";
import { t } from "./strings";
import { scaleOf, type Width, WIDTHS } from "./widths";

/** What the user showed: where it is, and how it is written. */
export interface Pointed {
  where: string;
  source: string;
}

/** Parts of a document that can be pointed at. `.pointing` in style.css says it too. */
const PARTS = "p, li, h1, h2, h3, h4, h5, h6, tr, pre, blockquote";

/** How far down the user was in each one: a new version, or the page run again, opens there. */
const places = new Map<number, number>();

export function Stage(props: {
  ref: Ref<HTMLDivElement>;
  hidden: boolean;
  artifact: Artifact;
  version: number;
  /** Of a document, once it is read. */
  text: string | null;
  width: Width;
  zoom: number;
  pointing: boolean;
  /** Alone on the whole screen. */
  full: boolean;
  onLeaveFull: () => void;
  onScale: (scale: number) => void;
  onZoom: (way: 1 | -1) => void;
  /** Nothing: the user gave up. */
  onPointed: (found: Pointed | null) => void;
  onFailed: (what: string) => void;
}) {
  const { ref, hidden, artifact, version, text, width, zoom, pointing, full, onScale } = props;
  const { id, kind, title } = artifact;
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(props);
  latest.current = props;
  useImperativeHandle(ref, () => box.current!);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setRoom({ width, height });
    });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  const scale = kind === "page" ? scaleOf(width, room.width, zoom) : zoom;
  useEffect(() => onScale(scale), [scale, onScale]);

  // Ctrl and the wheel change the size of what is shown, not that of the app.
  const turned = useRef(0);
  const turn = (by: number) => {
    turned.current = turned.current * by < 0 ? by : turned.current + by;
    if (Math.abs(turned.current) < 90) return;
    latest.current.onZoom(turned.current < 0 ? 1 : -1);
    turned.current = 0;
  };
  useEffect(() => {
    const element = box.current!;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      turn(event.deltaY);
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, []);

  // The engine refuses that of the web: the window itself fills the screen. That of a panel cannot, and is only filled.
  useEffect(() => {
    if (!full) return;
    const element = box.current!;
    const main = element.ownerDocument === document;
    const fill = (on: boolean) => main && void getCurrentWindow().setFullscreen(on).catch(console.warn);
    element.popover = "manual";
    element.showPopover();
    fill(true);
    const leave = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      latest.current.onLeaveFull();
    };
    element.ownerDocument.addEventListener("keydown", leave, true);
    return () => {
      element.ownerDocument.removeEventListener("keydown", leave, true);
      element.popover = null;
      fill(false);
    };
  }, [full]);

  // How many times: in another window, the page begins again, and speaks to that one.
  const [loaded, setLoaded] = useState(0);
  // `pointed.js` of semper-core. The page can say anything: it is only words, that the user sees before they go.
  useEffect(() => {
    const own = box.current!.ownerDocument.defaultView!;
    const listen = ({ source, data }: MessageEvent) => {
      if (!frame.current || source !== frame.current.contentWindow || typeof data !== "object" || !data) return;
      const { wheel, failed, pointed, left, scrolled } = data as Record<string, unknown>;
      if (typeof scrolled === "number") places.set(latest.current.artifact.id, scrolled);
      if (typeof wheel === "number") turn(wheel);
      if (left === true) latest.current.onLeaveFull();
      if (typeof failed === "string") latest.current.onFailed(failed.slice(0, 300));
      if (pointed === undefined || !latest.current.pointing) return;
      const { where, html } = (pointed ?? {}) as Record<string, unknown>;
      const found = typeof where === "string" && typeof html === "string";
      latest.current.onPointed(found ? { where: where.slice(0, 300), source: html.slice(0, 600) } : null);
    };
    own.addEventListener("message", listen);
    return () => own.removeEventListener("message", listen);
  }, [loaded]);
  useEffect(() => {
    const back = places.get(id);
    if (loaded && back) frame.current?.contentWindow?.postMessage({ back }, "*");
  }, [id, loaded]);
  const written = kind === "text" && text !== null && !hidden;
  useLayoutEffect(() => {
    if (written) box.current!.scrollTop = places.get(id) ?? 0;
  }, [id, written]);
  useEffect(() => {
    if (kind !== "page" || !loaded) return;
    const colour = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
    frame.current?.contentWindow?.postMessage({ point: pointing ? colour : false }, "*");
  }, [kind, pointing, loaded]);
  useEffect(() => {
    if (!pointing) return;
    const own = box.current!.ownerDocument;
    const leave = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      latest.current.onPointed(null);
    };
    own.addEventListener("keydown", leave, true);
    return () => own.removeEventListener("keydown", leave, true);
  }, [pointing]);

  return (
    <div
      ref={box}
      hidden={hidden}
      className={`artifact ${{ page: "live", image: "picture", text: "written" }[kind]} ${pointing ? "pointing" : ""}`}
      onScroll={(event) => {
        if (kind === "text") places.set(id, event.currentTarget.scrollTop);
      }}
      onClickCapture={(event) => {
        if (!pointing || kind !== "text") return;
        event.preventDefault();
        event.stopPropagation();
        const part = (event.target as Element).closest<HTMLElement>(PARTS);
        if (part) props.onPointed({ where: part.localName, source: part.innerText.slice(0, 600) });
      }}
    >
      {full && (
        <button className="leave-full" aria-label={t.narrow} title={t.narrow} onClick={props.onLeaveFull}>
          <Smaller />
        </button>
      )}
      {kind === "page" && room.width > 0 && (
        <div className="paged" style={{ width: (WIDTHS[width] ?? room.width / scale) * scale }}>
          {/* Without `allow-same-origin`, it is a stranger to the application. */}
          <iframe
            ref={frame}
            aria-label={title}
            src={`${address(id, version)}/shown`}
            sandbox="allow-scripts allow-forms"
            referrerPolicy="no-referrer"
            onLoad={() => setLoaded((times) => times + 1)}
            style={{
              width: WIDTHS[width] ?? room.width / scale,
              height: room.height / scale,
              transform: `scale(${scale})`,
            }}
          />
        </div>
      )}
      {kind === "image" && (
        <div style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}>
          <img src={address(id, version)} alt={title} />
        </div>
      )}
      {kind === "text" && text !== null && (
        <div style={{ zoom }}>
          <Markdown text={text} />
        </div>
      )}
    </div>
  );
}
