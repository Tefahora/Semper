import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Artifact, Shown } from "./api";
import { kindIcon } from "./icons";
import { preferences, subscribe } from "./preferences";
import { t } from "./strings";

/** Served by the application, with no access to anything else. */
export const address = (id: number, version: number) => `http://artifact.localhost/${id}/${version}`;

export function shown(text: string): Shown | null {
  try {
    return JSON.parse(text) as Shown;
  } catch {
    return null;
  }
}

export function ArtifactCard(props: {
  text: string;
  onOpen: (shown: Shown) => void;
  onKeep: (shown: Shown) => void;
}) {
  const { text, onOpen, onKeep } = props;
  const value = useMemo(() => shown(text), [text]);
  // A corrected one is another page, with its own size and colours to come.
  if (value?.inline) return <Visual key={`${value.artifact}/${value.version}`} value={value} onKeep={onKeep} />;
  const label = value?.label ?? value?.version ?? 1;
  return (
    value && (
      <button className="artifact-card" onClick={() => onOpen(value)}>
        <KindTile kind={value.kind} />
        <strong>{value.title}</strong>
        <span className="hint">
          {t.artifactKinds[value.kind]}
          {label > 1 && `, ${t.version(label)}`}
        </span>
        <span className="open">{t.diagramOpen}</span>
      </button>
    )
  );
}

function KindTile({ kind }: { kind: Artifact["kind"] }) {
  const Icon = kindIcon[kind];
  return (
    <span className="kind-tile">
      <Icon />
    </span>
  );
}

/** Kept while the application runs: a conversation opened again does not jump. */
const heights = new Map<string, number>();
/** Colours that `DRESS` in artifacts.rs names: a page of an agent gets nothing else. */
const GIVEN = ["--ink", "--muted", "--line", "--fill", "--accent"];
/** `FITTED` in artifacts.rs says it too. */
const HIGHEST = 900;

/** A page or an image inside the conversation. */
function Visual({ value, onKeep }: { value: Shown; onKeep: (shown: Shown) => void }) {
  const key = `${value.artifact}/${value.version}`;
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(heights.get(key));
  const [loaded, setLoaded] = useState(false);
  const [late, setLate] = useState(false);
  useEffect(() => {
    // Written by an agent: only a number is taken from it.
    const listen = (event: MessageEvent) => {
      const told: unknown = event.data?.height;
      if (event.source !== frame.current?.contentWindow || typeof told !== "number" || !(told > 0)) return;
      const height = Math.min(Math.ceil(told), HIGHEST);
      heights.set(key, height);
      setHeight(height);
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [key]);
  const { light, dark, theme } = useSyncExternalStore(subscribe, preferences);
  useEffect(() => {
    if (!loaded) return;
    const give = () => {
      const style = getComputedStyle(document.documentElement);
      const colours = Object.fromEntries(
        GIVEN.map((name) => [name, style.getPropertyValue(name).trim()]),
      );
      frame.current?.contentWindow?.postMessage({ colours }, "*");
    };
    give();
    // The window changes a little after the choice, or with Windows.
    const night = window.matchMedia("(prefers-color-scheme: dark)");
    night.addEventListener("change", give);
    return () => night.removeEventListener("change", give);
  }, [loaded, light, dark, theme]);
  useEffect(() => {
    if (!loaded || height !== undefined) return;
    const timer = setTimeout(() => setLate(true), 3000);
    return () => clearTimeout(timer);
  }, [loaded, height]);
  const missing = height === undefined && late;
  return (
    <figure className="visual">
      {missing && <p className="hint">{t.noVisual}</p>}
      {value.kind === "image" ? (
        !missing && (
          <img
            src={address(value.artifact, value.version)}
            alt={value.title}
            onError={() => setLate(true)}
          />
        )
      ) : (
        <iframe
          ref={frame}
          hidden={missing}
          aria-label={value.title}
          src={`${address(value.artifact, value.version)}/chat`}
          sandbox="allow-scripts allow-forms"
          referrerPolicy="no-referrer"
          loading="lazy"
          style={{ height: height ?? 120 }}
          onLoad={() => setLoaded(true)}
        />
      )}
      <figcaption>
        <span className="hint">{value.title}</span>
        {!missing && (
          <button className="quiet" title={t.keepVisualHint} onClick={() => onKeep(value)}>
            {t.keepVisual}
          </button>
        )}
      </figcaption>
    </figure>
  );
}
