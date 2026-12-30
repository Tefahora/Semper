import { type CSSProperties, useMemo } from "react";
import type { Diagram } from "./api";
import { groupHue, uncoded } from "./hues";
import { useLanguage } from "./preferences";
import { HEAD, KEY, LINE, placeTables } from "./placetables";
import { t } from "./strings";
import { USUAL } from "./zooming";

/** In a square of 14: a key, and an arrow that goes to another table. */
const KEY_SIGN = "M6.500 7a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0H13v2.500M10 7v2";
const ARROW_SIGN = "M3 11 10.500 3.500M5 3.500h5.500V9";

/** What is kept, and which table points to which other. Without `onSelect`, only its picture. */
export function TablesDrawing(props: {
  diagram: Diagram;
  selected?: string | null;
  stale?: ReadonlySet<string>;
  onSelect?: (id: string | null) => void;
  /** It scrolls rather than being drawn smaller than this. */
  smallest?: number;
}) {
  useLanguage();
  const { diagram, selected = null, stale, onSelect, smallest = 0 } = props;
  const { title, blocks, tables = [] } = diagram;
  const placed = useMemo(() => placeTables(diagram), [diagram]);
  const { width, height, references } = placed;
  const chosen = blocks.findIndex(({ id }) => id === selected);
  const near = new Set(references.flatMap(({ from, to }) => (from === chosen || to === chosen ? [from, to] : [])));
  const bare = uncoded(diagram);
  const hue = (at: number) => groupHue(blocks[at]!.lane);
  return (
    <svg
      className={`diagram tables ${selected ? "focused" : ""}`}
      viewBox={`0 0 ${width} ${height}`}
      style={{ "--most": `${width * USUAL}px`, "--least": onSelect && `${width * smallest}px` } as CSSProperties}
      role={onSelect ? "group" : "img"}
      aria-label={title}
    >
      {references.map(({ from, to, path, ends }, index) => (
        <g key={index} data-from={blocks[from]!.id} data-to={blocks[to]!.id} className={`link kind-main ${hue(from)} ${from === chosen || to === chosen ? "lit" : ""}`}>
          <path d={path} />
          {ends.map(({ x, y, side, many }, end) => (
            <g key={end}>
              <circle cx={x} cy={y} r="3.500" />
              <text x={x - side * 12} y={y - 7} textAnchor="middle">
                {many ? "∞" : "1"}
              </text>
            </g>
          ))}
        </g>
      ))}
      {blocks.map((block, at) => {
        const { x, y, width: wide, height: tall } = placed.tables[at]!;
        const { columns, left_out } = tables[at]!;
        const choose = () => onSelect?.(block.id === selected ? null : block.id);
        return (
          <g
            key={block.id}
            className={`block ${hue(at)} ${near.has(at) || at === chosen ? "near" : ""} ${bare.has(block.id) ? "uncoded" : ""}`}
            data-block={block.id}
            transform={`translate(${x} ${y})`}
            {...(onSelect && {
              role: "button",
              tabIndex: 0,
              "aria-pressed": block.id === selected,
              "aria-label": `${block.title}: ${columns.map(({ name }) => name).join(", ")}${bare.has(block.id) ? `, ${t.diagramPlanned}` : ""}`,
              onClick: choose,
              onKeyDown: (event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                choose();
              },
            })}
          >
            <rect className="box" width={wide} height={tall} rx="10" />
            <path className="head" d={`M0 ${HEAD}V10a10 10 0 0 1 10-10H${wide - 10}a10 10 0 0 1 10 10V${HEAD}Z`} />
            <text className="name" x="14" y={HEAD / 2 + 5}>
              {block.title}
            </text>
            {stale?.has(block.id) && (
              <circle cx={wide - 14} cy={HEAD / 2} r="4">
                <title>{t.staleNote}</title>
              </circle>
            )}
            {columns.map(({ name, type, key, to }, row) => {
              const line = HEAD + LINE * row;
              const sign = to !== null ? ARROW_SIGN : key === "primary" ? KEY_SIGN : null;
              return (
                <g key={name}>
                  {row > 0 && <path className="rule" d={`M12 ${line}H${wide - 12}`} />}
                  {sign && <path className="sign" transform={`translate(12 ${line + 6})`} d={sign} />}
                  <text className="column" x={KEY} y={line + 18}>
                    {name}
                  </text>
                  <text x={wide - 12} y={line + 18} textAnchor="end">
                    {type}
                  </text>
                </g>
              );
            })}
            {left_out > 0 && (
              <text x={KEY} y={HEAD + LINE * columns.length + 18}>
                {t.tableMore(left_out)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
