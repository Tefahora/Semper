import { type CSSProperties, Fragment, type ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Diagram } from "./api";
import { ACTOR, LINE, place, ROW } from "./exchange";
import { hues } from "./hues";
import { useLanguage } from "./preferences";
import { Sheet } from "./Sheet";
import { USUAL } from "./zooming";
import { t } from "./strings";

interface Props {
  diagram: Diagram;
  selected: string | null;
  /** Steps whose lines have changed. */
  stale: ReadonlySet<string>;
  onSelect: (id: string | null) => void;
}

/** What is said of a step, beside the drawing: it goes down, and would push it out of sight. */
const ABOUT = 380;
/** The edges of the drawing. */
const EDGES = 26;

/** Who tells what to whom. In a narrow place, a list: it can always be read. */
export function Exchanges(
  props: Props & { wide: boolean; smallest: number; legend: ReactNode; about: ReactNode },
) {
  useLanguage();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(Infinity);
  const { width } = useMemo(() => place(props.diagram), [props.diagram]);
  useLayoutEffect(() => {
    const element = box.current!;
    const look = () => setRoom(element.clientWidth);
    look();
    const observer = new ResizeObserver(look);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const { wide, smallest, legend, about, selected } = props;
  const least = width * smallest + EDGES;
  const beside = wide && room >= least + ABOUT;
  const list = room < least;
  return (
    <div ref={box} className={beside ? "exchange-beside" : undefined}>
      <div>
        {/* The list has no picture whose size could be kept. */}
        <Sheet key={list ? "list" : "drawing"} canvas={canvas} zooms={wide && !list} legend={legend}>
          {list ? <List {...props} /> : <ExchangesDrawing {...props} />}
        </Sheet>
      </div>
      {!(list && selected) && <div>{about}</div>}
    </div>
  );
}

/** Without `onSelect`, only its picture. */
export function ExchangesDrawing({ diagram, selected, stale, onSelect }: Partial<Props> & Pick<Props, "diagram">) {
  const { lanes, blocks, exchanges = [] } = diagram;
  const placed = useMemo(() => place(diagram), [diagram]);
  const { width, height, actors } = placed;
  const hue = hues(lanes);
  return (
    <svg
      className="diagram exchanges"
      viewBox={`0 0 ${width} ${height}`}
      style={{ "--most": `${width * USUAL}px` } as CSSProperties}
      role={onSelect ? "group" : "img"}
      aria-label={diagram.title}
    >
      {actors.map(({ x }, at) => (
        <g key={at} className={hue[at]}>
          <line className="life" x1={x} x2={x} y1={ACTOR.top + ACTOR.height} y2={height} />
          <rect className="busy" x={x - 5} width="10" rx="4" {...placed.busy[at]!} />
        </g>
      ))}
      {blocks.map((step, at) => {
        const { to, kind, case: when } = exchanges[at]!;
        const { y, label } = placed.steps[at]!;
        const from = actors[step.lane]!.x;
        const end = actors[to]!.x;
        const way = end < from ? -1 : 1;
        const line = y + LINE;
        const alone = to === step.lane;
        const tip = alone ? from + 7 : end - way * 7;
        const point = alone ? -1 : way;
        return (
          <g
            key={step.id}
            data-block={step.id}
            className={`step kind-${kind} ${kind === "wait" ? "tint-wait" : hue[step.lane]}`}
            {...(onSelect && {
              role: "button",
              tabIndex: 0,
              "aria-pressed": step.id === selected,
              "aria-label": [t.exchangeStep(at + 1, step.title, lanes[step.lane]!.name, lanes[to]!.name), when].filter(Boolean).join(", "),
              onClick: () => onSelect(step.id === selected ? null : step.id),
              onKeyDown: (event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                onSelect(step.id === selected ? null : step.id);
              },
            })}
          >
            <rect className="row" x="8" y={y + 2} width={width - 16} height={ROW - 4} rx="6" />
            <path className="line" d={alone ? `M${from + 6} ${line - 12}h18v16H${tip}` : `M${from + way * 7} ${line}H${tip}`} />
            <path className="tip" d={`M${tip - point * 6} ${line + (alone ? 4 : 0) - 5}l${point * 6} 5l${-point * 6} 5Z`} />
            <circle className="number" cx="26" cy={line} r="11" />
            <text x="26" y={line + 4} textAnchor="middle">
              {at + 1}
            </text>
            <text className="words" x={label} y={alone ? line : line - 9} textAnchor={alone ? "start" : "middle"}>
              {step.title}
            </text>
            {stale?.has(step.id) && (
              <circle cx={width - 20} cy={line} r="4">
                <title>{t.staleNote}</title>
              </circle>
            )}
          </g>
        );
      })}
      {placed.cases.map(({ name, y, height: tall }, at) => (
        <g key={at} className="case">
          <rect x="44" y={y} width={width - 52} height={tall} rx="8" />
          <text x={actors[0]!.x + 16} y={y + 20}>
            {name}
          </text>
        </g>
      ))}
      {placed.waits.map(({ x, y, height: tall }, at) => (
        <rect key={at} className="waits tint-wait" x={x - 3} y={y} width="6" height={tall} rx="3" />
      ))}
      {actors.map(({ x, width: wide }, at) => (
        <g key={at} className={`actor ${hue[at]}`}>
          <rect x={x - wide / 2} y={ACTOR.top} width={wide} height={ACTOR.height} rx="8" />
          <text x={x} y={ACTOR.top + 29} textAnchor="middle">
            {lanes[at]!.name}
          </text>
        </g>
      ))}
    </svg>
  );
}

function List({ diagram, selected, stale, onSelect, about }: Props & { about: ReactNode }) {
  const { lanes, blocks, exchanges = [] } = diagram;
  return (
    <ol className="exchange-list">
      {blocks.map((step, at) => {
        const { to, kind, case: when } = exchanges[at]!;
        const before = exchanges[at - 1]?.case ?? "";
        return (
          <Fragment key={step.id}>
            {when !== before && <li className="case">{when || t.exchangeAlways}</li>}
            <li>
              <button
                className={`quiet tint-${kind === "wait" ? "wait" : "main"}`}
                aria-pressed={step.id === selected}
                onClick={() => onSelect(step.id === selected ? null : step.id)}
              >
                <span>{at + 1}</span>
                <strong>{step.title}</strong>
                {stale.has(step.id) && <i title={t.staleNote}>●</i>}
                <small>{to === step.lane ? lanes[to]!.name : `${lanes[step.lane]!.name} → ${lanes[to]!.name}`}</small>
              </button>
              {step.id === selected && about}
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
