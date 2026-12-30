import { along, DISCS, LOGO, petals } from "./alive";

const to = ([x, y]: readonly [number, number]) => `${x.toFixed(2)} ${y.toFixed(2)}`;
const FLOWER = petals(DISCS, LOGO.hole)
  .map((arcs) => {
    const way = arcs.map((arc) => {
      const [large, clockwise] = [Math.abs(arc.by) > Math.PI, arc.by > 0].map(Number);
      return `A${arc.r} ${arc.r} 0 ${large} ${clockwise} ${to(along(arc, 1))}`;
    });
    return `M${to(along(arcs[0]!, 0))}${way.join("")}Z`;
  })
  .join("");

/** A flower that turns around an empty centre, in the colour of the text around it. */
export function Logo() {
  return (
    <svg className="logo" viewBox="-50 -50 100 100" fill="currentColor" aria-hidden="true">
      <path d={FLOWER} />
    </svg>
  );
}
