import { save } from "@tauri-apps/plugin-dialog";
import { type CSSProperties, memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, type Diagram, type DiagramView } from "./api";
import { fenced } from "./complete";
import { Exchanges, ExchangesDrawing } from "./Exchanges";
import { arrange, BLOCK } from "./flow";
import { groupHue, hues, uncoded } from "./hues";
import { Export, panelIcon } from "./icons";
import { language } from "./links";
import { Markdown } from "./Markdown";
import { Where } from "./ProjectPanel";
import { useLanguage } from "./preferences";
import { Sheet } from "./Sheet";
import { TablesDrawing } from "./Tables";
import { USUAL } from "./zooming";
import { t } from "./strings";

/** In a square of 16. */
const ICONS: Record<string, string> = {
  write: "M3 13l.7-3L11 2.700l2.300 2.300L6 12.300 3 13Z",
  list: "M3 4h10M3 8h10M3 12h6",
  shield: "M8 2l5 2v4c0 3-2 5-5 6-3-1-5-3-5-6V4l5-2Z",
  play: "M5 3l8 5-8 5V3Z",
  spark: "M8 2v4M8 10v4M2 8h4M10 8h4M4 4l2 2M10 10l2 2M12 4l-2 2M6 10l-2 2",
  stream: "M2 5c2-2 4-2 6 0s4 2 6 0M2 10c2-2 4-2 6 0s4 2 6 0",
  chat: "M2 3.500h12v7.500H7l-3 2.500V11H2V3.500Z",
  warn: "M8 2 14 13H2L8 2ZM8 6.500v3M8 11.300v.01",
  check: "M3 8.500l3.200 3.200L13 5",
  data: "M3 4c0-1 2-2 5-2s5 1 5 2-2 2-5 2-5-1-5-2ZM3 4v8c0 1 2 2 5 2s5-1 5-2V4M3 8c0 1 2 2 5 2s5-1 5-2",
  undo: "M6 3 3 6l3 3M3 6h6a4 4 0 0 1 0 8H6",
  folder: "M2 4.500V12a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1H8L6.500 3.500H3a1 1 0 0 0-1 1Z",
  clock: "M8 2a6 6 0 1 1 0 12A6 6 0 0 1 8 2ZM8 5v3.300L10.300 10",
  search: "M7 2.500a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9ZM10.300 10.300 14 14",
  send: "M14 2 7 9M14 2 9.500 14 7 9 2 6.500 14 2Z",
  gear: "M8 5.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5ZM8 1.500v2M8 12.500v2M1.500 8h2M12.500 8h2M3.400 3.400l1.400 1.400M11.200 11.200l1.400 1.400M12.600 3.400l-1.400 1.400M4.800 11.200l-1.400 1.400",
};
const KINDS = ["main", "side", "wait"] as const;

/** Smaller, it can no longer be read: it scrolls instead. In the whole room, seeing all of it comes first. */
const SMALLEST = { beside: 0.8, wide: 0.7 };

/** `selected` and what it touches stay lit. Without `onSelect`, only its picture. */
const Drawing = memo(function Drawing(props: {
  diagram: Diagram;
  selected?: string | null;
  wide?: boolean;
  /** Blocks whose lines have changed. */
  stale?: ReadonlySet<string>;
  /** What changed in each block, in words. */
  changed?: ReadonlyMap<string, string>;
  onSelect?: (id: string | null) => void;
  /** Blocks with a diagram of their own inside. */
  deep?: ReadonlySet<string>;
  onEnter?: (id: string) => void;
  /** Back to a block of the layer above. */
  onAround?: (id: string) => void;
}) {
  useLanguage();
  const { diagram, selected = null, stale, changed, onSelect, deep, onEnter, onAround } = props;
  const { title, lanes, blocks, links, states } = diagram;
  const name = useId();
  const placed = useMemo(
    () => arrange({ lanes: lanes.map((lane) => lane.name), blocks, links }),
    [lanes, blocks, links],
  );
  const { width, height } = placed;
  const near = new Set(
    links.flatMap(({ from, to }) => (from === selected || to === selected ? [from, to] : [])),
  );
  const hue = states ? lanes.map((_, phase) => groupHue(phase)) : hues(lanes);
  const bare = uncoded(diagram);
  const laneOf = new Map(blocks.map(({ id, lane }) => [id, lane]));
  const tint = ({ id, lane }: Diagram["blocks"][number]) => `${hue[lane]} ${near.has(id) ? "near" : ""}`;
  return (
    <svg
      className={`diagram ${states ? "states" : ""} ${selected ? "focused" : ""}`}
      viewBox={`0 0 ${width} ${height}`}
      style={
        {
          "--most": `${width * USUAL}px`,
          "--least": onSelect && `${width * SMALLEST[props.wide ? "wide" : "beside"]}px`,
        } as CSSProperties
      }
      role={onSelect ? "group" : "img"}
      aria-label={title}
    >
      <defs>
        <marker
          id={`${name}-tip`}
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="11"
          markerHeight="11"
          markerUnits="userSpaceOnUse"
          orient="auto"
        >
          <path d="M1 1 9 5 1 9Z" />
        </marker>
      </defs>
      {lanes.map((lane, index) => (
        <g key={index} className={`lane ${hue[index]}`}>
          <rect y={placed.lanes[index]!.y} width={width} height={placed.lanes[index]!.height} rx="12" />
          <text x="24" y={placed.lanes[index]!.y + 23}>
            {lane.name}
          </text>
        </g>
      ))}
      {blocks.map((block, index) => {
        if (!deep?.has(block.id)) return null;
        // Under the links: their arrows stay whole.
        const { x, y, width: wide } = placed.blocks[index]!;
        return (
          <g key={block.id} className={`under ${tint(block)}`}>
            <rect x={x + 12} y={y + 12} width={wide - 24} height={BLOCK.height - 4} rx="10" />
            <rect x={x + 6} y={y + 8} width={wide - 12} height={BLOCK.height - 4} rx="10" />
          </g>
        );
      })}
      {placed.links.map(({ link, path, label }, index) => {
        const lit = link.from === selected || link.to === selected;
        return (
          <g key={index} data-from={link.from} data-to={link.to} className={`link kind-${link.kind} ${link.kind === "main" ? hue[laneOf.get(link.from)!] : `tint-${link.kind}`} ${lit ? "lit" : ""}`}>
            {label && (
              // The line stops for its label, whatever is behind.
              <mask id={`${name}-${index}`} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
                <rect width={width} height={height} fill="#fff" />
                <rect {...label} fill="#000" />
              </mask>
            )}
            <path
              d={path}
              markerEnd={`url(#${name}-tip)`}
              mask={label ? `url(#${name}-${index})` : undefined}
            />
            {label && (
              <text x={label.x + label.width / 2} y={label.y + 13} textAnchor="middle">
                {link.label}
              </text>
            )}
          </g>
        );
      })}
      {blocks.map((block, index) => {
        const { x, y, width: wide } = placed.blocks[index]!;
        const choose = () =>
          block.around ? onAround?.(block.id) : onSelect?.(block.id === selected ? null : block.id);
        return (
          <g
            key={block.id}
            className={`block ${tint(block)} ${block.around ? "around" : ""} ${bare.has(block.id) ? "uncoded" : ""}`}
            data-block={block.id}
            transform={`translate(${x} ${y})`}
            {...(onSelect && {
              role: "button",
              tabIndex: 0,
              "aria-pressed": block.id === selected,
              "aria-label": `${block.title}, ${block.detail}${bare.has(block.id) ? `, ${t.diagramPlanned}` : ""}`,
              onClick: choose,
              onDoubleClick: () => deep?.has(block.id) && onEnter?.(block.id),
              onKeyDown: (event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                choose();
              },
            })}
          >
            <rect className="box" width={wide} height={BLOCK.height} rx={states ? BLOCK.height / 2 : 10} />
            {states ? (
              <g className={states[index]} transform={`translate(29 ${BLOCK.height / 2})`}>
                <circle className="ring" r="10" />
                {states[index] !== "between" && <circle className="core" r="5" />}
              </g>
            ) : (
              <>
                <rect className="chip" x="11" y="14" width="30" height="30" rx="8" />
                <path transform="translate(18 21)" d={ICONS[block.icon] ?? ICONS.gear} />
              </>
            )}
            <text className="name" x={BLOCK.text} y={block.detail ? 26 : 34}>
              {block.title}
            </text>
            <text x={BLOCK.text} y="43">
              {block.detail}
            </text>
            {changed?.has(block.id) && (
              <circle className="new" cx={wide - 12} cy="12" r="4">
                <title>{changed.get(block.id)}</title>
              </circle>
            )}
            {stale?.has(block.id) && (
              <circle cx={wide - (changed?.has(block.id) ? 24 : 12)} cy="12" r="4">
                <title>{t.staleNote}</title>
              </circle>
            )}
          </g>
        );
      })}
    </svg>
  );
});

/** From a layer to another. */
export interface Passage {
  /** The block that is entered: where it was on the screen. */
  from?: DOMRect;
  /** The block that is left. */
  out?: string;
  selected?: string;
}

const blockIn = (canvas: HTMLElement | null, id: string) =>
  canvas?.querySelector(`[data-block="${CSS.escape(id)}"]`);

/** The new diagram grows out of its block, or shrinks back around it: one sees
    where one goes. */
function pass(canvas: HTMLElement, { from, out }: Passage) {
  const picture = canvas.querySelector("svg");
  if (!picture || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const all = picture.getBoundingClientRect();
  const block = out ? blockIn(canvas, out)?.getBoundingClientRect() : undefined;
  const middle = (rect: DOMRect) => [rect.x + rect.width / 2, rect.y + rect.height / 2] as const;
  let start: Keyframe;
  if (from) {
    const [x, y] = middle(from);
    const [toX, toY] = middle(all);
    start = { transform: `translate(${x - toX}px, ${y - toY}px) scale(${from.width / all.width})` };
  } else if (block) {
    const [x, y] = middle(block);
    picture.style.transformOrigin = `${x - all.x}px ${y - all.y}px`;
    start = { transform: `scale(${Math.min(all.width / block.width, 3)})` };
  } else return;
  // Larger than its place for a moment: no scroll bar for that.
  canvas.style.overflow = "hidden";
  const moving = picture.animate([{ ...start, opacity: 0 }, { transform: "none", opacity: 1 }], {
    duration: 320,
    easing: "cubic-bezier(0.2, 0, 0, 1)",
  });
  const end = () => {
    canvas.style.overflow = "";
    picture.style.transformOrigin = "";
  };
  moving.finished.then(end, end);
}

/** What the entry of a conversation holds. */
function read(text: string): Diagram | null {
  try {
    return JSON.parse(text) as Diagram;
  } catch {
    return null;
  }
}

/** In the conversation: a small picture that opens the diagram. */
export function DiagramCard({ text, onOpen }: { text: string; onOpen: () => void }) {
  const diagram = useMemo(() => read(text), [text]);
  return diagram && <Picture diagram={diagram} onOpen={onOpen} />;
}

export function Picture({ diagram, onOpen }: { diagram: Diagram; onOpen: () => void }) {
  return (
    <button className="diagram-card" onClick={onOpen}>
      <panelIcon.diagram />
      <strong>{diagram.title}</strong>
      <span>
        {diagram.planned && <em>{t.diagramPlanned}</em>}
        {t.diagramOpen}
      </span>
      <Drawn diagram={diagram} />
    </button>
  );
}

/** Any form of diagram. With `onSelect`, its blocks can be chosen. */
export function Drawn(props: { diagram: Diagram; onSelect?: (id: string | null) => void; deep?: ReadonlySet<string> }) {
  const { diagram, onSelect } = props;
  if (diagram.exchanges) return <ExchangesDrawing diagram={diagram} onSelect={onSelect} selected={null} />;
  if (diagram.tables) return <TablesDrawing diagram={diagram} onSelect={onSelect} smallest={SMALLEST.wide} />;
  return <Drawing {...props} wide />;
}

/** What the lines and the colours of a diagram mean. */
export function Legend({ diagram }: { diagram: Diagram }) {
  const { exchanges, tables, lanes, links } = diagram;
  const kinds = new Set<string>((exchanges ?? links).map(({ kind }) => kind));
  return (
    <>
      {diagram.planned &&
        (uncoded(diagram).size ? <span className="uncoded">{t.diagramPlanned}</span> : <strong>{t.diagramPlanned}</strong>)}
      {KINDS.filter((kind) => kinds.has(kind)).map((kind) => (
        <span key={kind} className={`tint-${kind}`}>
          {t.diagramLinks[kind]}
        </span>
      ))}
      {kinds.has("answer") && <span className="tint-main kind-answer">{t.exchangeAnswer}</span>}
      {tables &&
        lanes.length > 1 &&
        lanes.map((group, index) => (
          <span key={group.name} className={`group ${groupHue(index)}`}>
            {group.name}
          </span>
        ))}
    </>
  );
}

/** Gives the drawing to others, as a picture. */
function Give({ diagram }: { diagram: Diagram }) {
  const [told, setTold] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const give = async () => {
    setBusy(true);
    setTold(null);
    try {
      const path = await save({
        defaultPath: `${diagram.title.replace(/[<>:"/\\|?*]/g, " ").trim()}.png`,
        filters: [{ name: "PNG", extensions: ["png"] }],
      });
      if (!path) return;
      const { drawn } = await import("./handout");
      const dark = matchMedia("(prefers-color-scheme: dark)").matches;
      await api.exportDrawing(path, { format: "png", dark, ...drawn(diagram) });
      setTold(t.exported(path.split(/[\\/]/).pop()!));
    } catch (problem) {
      setTold(String(problem));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="give">
      {told && <small role="status">{told}</small>}
      <button className="quiet" aria-label={t.exportPicture} title={t.exportPicture} aria-busy={busy} disabled={busy} onClick={give}>
        <Export />
      </button>
    </div>
  );
}

export const hintOf = ({ exchanges, tables, states }: Diagram) =>
  exchanges ? t.exchangeHint : tables ? t.tablesHint : states ? t.statesHint : t.diagramHint;

/** The diagram in full, and what the chosen block does, with its code. */
export function DiagramPanel(props: {
  id: number;
  seq: number;
  /** Reads the code again when it changes. */
  moment: string;
  /** Begins a message about a block. */
  onTalk: (text: string) => void;
  /** In the place of the conversation. */
  wide: boolean;
  onWide: (wide: boolean) => void;
}) {
  const { id, seq, moment, onTalk, wide, onWide } = props;
  const [view, setView] = useState<DiagramView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    api.diagram(id, seq).then(
      (value) => {
        if (!current) return;
        // Placing it again is of no use when only the code moved.
        setView((before) =>
          before
            ? { ...value, diagram: keep(before, value) }
            : value,
        );
        setError(null);
      },
      (reason) => current && setError(String(reason)),
    );
    return () => {
      current = false;
    };
  }, [id, seq, moment]);

  const diagram = view?.diagram;
  return (
    <aside className={`side ${wide ? "wide" : ""}`} aria-label={t.diagram}>
      {diagram && (
        <header>
          <h2>{diagram.title}</h2>
        </header>
      )}
      {error && (
        <p className="notice failed" role="alert">
          {error}
        </p>
      )}
      {diagram && (
        <Explorer
          diagram={diagram}
          code={view.code}
          wide={wide}
          onTalk={(text) => {
            onWide(false);
            onTalk(text);
          }}
        />
      )}
    </aside>
  );
}

/** A diagram, and what the chosen block does, with its code. */
export function Explorer(props: {
  diagram: Diagram;
  /** The lines of each source of each block. */
  code: string[][];
  wide: boolean;
  /** What changed in each block, in words. */
  changed?: ReadonlyMap<string, string>;
  /** What else is known of a block. */
  more?: (block: Diagram["blocks"][number]) => ReactNode;
  onTalk: (text: string) => void;
  /** Blocks with a diagram of their own inside. */
  deep?: string[];
  /** `from`: where the block is on the screen. */
  onEnter?: (id: string, from?: DOMRect) => void;
  onAround?: (id: string) => void;
  /** Where one comes from. */
  passage?: Passage | null;
}) {
  const { diagram, code, wide, changed, more, onTalk, onEnter, onAround, passage } = props;
  const [selected, setSelected] = useState<string | null>(passage?.selected ?? null);
  const canvas = useRef<HTMLDivElement>(null);
  const deep = useMemo(() => new Set(props.deep), [props.deep]);
  const enter = (id: string) => onEnter?.(id, blockIn(canvas.current, id)?.getBoundingClientRect());
  // Only once: this diagram stays until one goes elsewhere.
  useLayoutEffect(() => {
    if (canvas.current && passage) pass(canvas.current, passage);
  }, []);
  // The chosen block may be out of sight when the panel gets narrow.
  useEffect(() => {
    canvas.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [wide]);
  const stale = useMemo(
    () =>
      new Set(
        diagram.blocks
          .filter(({ sources }) => sources.some((source) => source.stale))
          .map((block) => block.id),
      ),
    [diagram],
  );
  const index = diagram.blocks.findIndex((block) => block.id === selected);
  const block = diagram.blocks[index];
  const { exchanges, tables } = diagram;
  const key = (
    <>
      <Legend diagram={diagram} />
      {!!changed?.size && <span className="dot new">{t.diagramChanged(changed.size)}</span>}
      {stale.size > 0 && <span className="dot">{t.diagramStale(stale.size, !!exchanges)}</span>}
      <Give diagram={diagram} />
    </>
  );
  const about = block ? (
      <section className="diagram-block" aria-label={block.title}>
        <div>
          <h3>{exchanges ? `${index + 1}. ${block.title}` : block.title}</h3>
          <p>{block.text}</p>
          {deep.has(block.id) && (
            <button className="primary" title={t.enterBlockNote} onClick={() => enter(block.id)}>
              {t.enterBlock}
            </button>
          )}
          {more?.(block)}
          <button
            onClick={() => onTalk(t.diagramTalkAbout(block.title, diagram.title, block.sources[0], !!exchanges))}
          >
            {t.diagramTalk}
          </button>
        </div>
        <div>
          {block.sources.length === 0 && <p className="hint">{diagram.planned ? t.diagramNoneYet : exchanges ? t.exchangeNoCode : t.diagramNoCode}</p>}
          {block.sources.map((source, at) => (
            <div key={at}>
              <p className="sources">
                <Where source={source} icon />
              </p>
              {code[index]?.[at] ? (
                <Markdown text={fenced(code[index][at], language(source.path))} />
              ) : (
                <p className="hint">{t.diagramLost}</p>
              )}
            </div>
          ))}
        </div>
      </section>
    ) : (
      <p className="hint">{deep.size > 0 ? t.diagramDeepHint : hintOf(diagram)}</p>
    );
  if (exchanges) {
    return (
      <Exchanges
        diagram={diagram}
        selected={selected}
        stale={stale}
        onSelect={setSelected}
        wide={wide}
        smallest={SMALLEST[wide ? "wide" : "beside"]}
        legend={key}
        about={about}
      />
    );
  }
  return (
    <>
      <Sheet canvas={canvas} zooms={wide} legend={key}>
        {tables ? (
          <TablesDrawing
            diagram={diagram}
            selected={selected}
            stale={stale}
            onSelect={setSelected}
            smallest={SMALLEST[wide ? "wide" : "beside"]}
          />
        ) : (
          <Drawing
            diagram={diagram}
            selected={selected}
            wide={wide}
            stale={stale}
            changed={changed}
            onSelect={setSelected}
            deep={deep}
            onEnter={enter}
            onAround={onAround}
          />
        )}
      </Sheet>
      {about}
    </>
  );
}

/** The diagram already shown, unless its lines moved or changed. */
function keep(before: DiagramView, after: DiagramView): Diagram {
  const same = JSON.stringify(before.diagram.blocks) === JSON.stringify(after.diagram.blocks);
  return same ? before.diagram : { ...before.diagram, blocks: after.diagram.blocks };
}
