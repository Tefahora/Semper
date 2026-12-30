import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { t } from "./strings";

/** How many lines show at first, and how many more are worth a button. */
const [FEW, MORE] = [10, 3];

/** Long text shows its beginning, and says how much there is: nobody approves an end that they do not know of. */
export function Folded({ children }: { children: ReactNode }) {
  const body = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState({ line: 0, lines: 0 });
  useLayoutEffect(() => {
    const inside = body.current!.firstElementChild!;
    const measure = () => {
      const { lineHeight, paddingTop, paddingBottom } = getComputedStyle(inside);
      const line = parseFloat(lineHeight);
      const lines = Math.round((inside.scrollHeight - parseFloat(paddingTop) - parseFloat(paddingBottom)) / line);
      setSize((before) => (before.line === line && before.lines === lines ? before : { line, lines }));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(inside);
    return () => watch.disconnect();
  }, []);
  const long = size.lines > FEW + MORE;
  return (
    <div className="folded">
      <div ref={body} className={long && !open ? "cut" : undefined} style={long && !open ? { maxHeight: size.line * FEW } : undefined}>
        {children}
      </div>
      {long && (
        <button type="button" className="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? t.showLess : t.showAll(size.lines)}
        </button>
      )}
    </div>
  );
}
