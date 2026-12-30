/** What an artifact looks like, small: a picture of a page, the beginning of a text. */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, type Artifact } from "./api";
import { address } from "./Artifacts";
import { kindIcon } from "./icons";

/** What it looks like. */
export function Cover({ item }: { item: Artifact }) {
  const last = item.versions.at(-1);
  const Icon = kindIcon[item.kind];
  return (
    <span className={`cover ${item.kind}`}>
      {last && item.kind === "text" && <Beginning id={item.id} version={last.number} />}
      {last && item.kind === "image" && (
        <img src={address(item.id, last.number)} alt="" loading="lazy" />
      )}
      {last && item.kind === "page" ? (
        <PagePicture key={last.number} id={item.id} version={last.number} />
      ) : (
        <span className="chip">
          <Icon />
        </span>
      )}
    </span>
  );
}

const DARK = matchMedia("(prefers-color-scheme: dark)");
const watchDark = (listener: () => void) => {
  DARK.addEventListener("change", listener);
  return () => DARK.removeEventListener("change", listener);
};

/** Pages that run at once, only to be pictured: they may be heavy. */
const MOST = 2;
/** For a page to draw itself, once it is loaded, and at worst. */
const DRAWS = 2500;
const LATE = 15_000;
let running = 0;
const waiting: (() => void)[] = [];
const leave = () => {
  running -= 1;
  // Those that leave the screen together take themselves off the list first.
  queueMicrotask(() => waiting.shift()?.());
};

/** This part of the window, as it is now. */
async function part({ x, y, width, height }: DOMRect): Promise<string> {
  const whole = new Image();
  whole.src = `data:image/jpeg;base64,${await api.pictureWindow()}`;
  await whole.decode();
  const scale = whole.width / innerWidth;
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  canvas.getContext("2d")!.drawImage(whole, -x * scale, -y * scale);
  return canvas.toDataURL("image/webp", 0.85).split(",")[1]!;
}

/** A page runs once, in its place, then its picture replaces it. */
function PagePicture({ id, version }: { id: number; version: number }) {
  const Icon = kindIcon.page;
  const dark = useSyncExternalStore(watchDark, () => DARK.matches);
  const [taken, setTaken] = useState(0);
  const [state, setState] = useState<"picture" | "wait" | "live" | "none">("picture");
  const frame = useRef<HTMLSpanElement>(null);
  const loaded = useRef(() => {});
  useEffect(() => setState("picture"), [dark]);

  // Only what is wholly on the screen can be pictured.
  useEffect(() => {
    if (state !== "wait") return;
    // Only the main window can be pictured, not that of a panel.
    if (frame.current!.ownerDocument !== document) return setState("none");
    let turn: (() => void) | undefined;
    const forget = () => {
      const place = turn ? waiting.indexOf(turn) : -1;
      if (place >= 0) waiting.splice(place, 1);
      turn = undefined;
    };
    const seen = new IntersectionObserver(
      ([entry]) => {
        forget();
        if (!entry!.isIntersecting) return;
        turn = () => {
          running += 1;
          setState("live");
        };
        if (running < MOST) turn();
        else waiting.push(turn);
      },
      { threshold: 0.99 },
    );
    seen.observe(frame.current!);
    return () => {
      seen.disconnect();
      forget();
    };
  }, [state]);

  useEffect(() => {
    if (state !== "live") return;
    let current = true;
    const take = async () => {
      const place = frame.current!.getBoundingClientRect();
      const list = frame.current!.closest(".library, .artifacts")!.getBoundingClientRect();
      // Something could be over it, or it was scrolled away.
      if (place.top < list.top || place.bottom > list.bottom || document.querySelector("dialog[open]")) {
        return setState("wait");
      }
      try {
        await api.pictureArtifact(id, version, dark, await part(place));
        if (!current) return;
        setTaken(Date.now());
        setState("picture");
      } catch {
        if (current) setState("none");
      }
    };
    let timer = setTimeout(take, LATE);
    loaded.current = () => {
      clearTimeout(timer);
      timer = setTimeout(take, DRAWS);
    };
    return () => {
      current = false;
      clearTimeout(timer);
      leave();
    };
  }, [state, id, version, dark]);

  const source = address(id, version);
  return (
    <span ref={frame} className="page-picture">
      {state === "picture" && (
        <img
          src={`${source}/${dark ? "dark" : "light"}?${taken}`}
          alt=""
          loading="lazy"
          // Not taken yet. When it was just taken, asking again would never end.
          onError={() => setState(taken ? "none" : "wait")}
        />
      )}
      {state === "live" && (
        <iframe
          src={source}
          title=""
          sandbox="allow-scripts"
          scrolling="no"
          tabIndex={-1}
          inert
          onLoad={() => loaded.current()}
        />
      )}
      {state !== "live" && (
        <span className="chip">
          <Icon />
        </span>
      )}
    </span>
  );
}

/** Without the marks of Markdown: it is only a glimpse. */
const plain = (text: string) =>
  text
    .replace(/^[\s|:-]+$/gm, "")
    .replace(/^\s*(#+|>|[-*])\s+/gm, "")
    .replace(/^[ \t]*\|[ \t]*|[ \t]*\|[ \t]*$/gm, "")
    .replace(/[*`]|_{2}/g, "")
    .replace(/\n{2,}/g, "\n");

function Beginning({ id, version }: { id: number; version: number }) {
  const [text, setText] = useState("");
  useEffect(() => {
    let current = true;
    // Without it, its icon and its title say enough.
    api.artifactText(id, version).then((all) => current && setText(plain(all.slice(0, 600))), () => {});
    return () => {
      current = false;
    };
  }, [id, version]);
  return <span className="beginning">{text}</span>;
}
