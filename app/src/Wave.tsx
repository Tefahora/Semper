import { type RefObject, useEffect, useRef } from "react";

/** From one line to the next, and how wide it is. */
const STEP = 5;
const WIDE = 2;

/** The voice as it comes, the latest on the right. A silence is a row of dots. `told` is set here. */
export function Wave({ told }: { told: RefObject<(level: number) => void> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const own = canvas.current!;
    const brush = own.getContext("2d")!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const levels: number[] = [];
    let count = 0;
    told.current = (level) => {
      levels.push(level);
      // Who asked for less movement sees it change twice a second.
      if (calm.matches && count++ % 10) return;
      const { clientWidth: width, clientHeight: height } = own;
      const scale = devicePixelRatio;
      own.width = width * scale;
      own.height = height * scale;
      brush.scale(scale, scale);
      brush.fillStyle = getComputedStyle(own).color;
      const room = Math.floor(width / STEP);
      levels.splice(0, levels.length - room);
      for (let index = 0; index < room; index++) {
        const level = levels[levels.length - 1 - index] ?? 0;
        // Louder than the noise of the room.
        const tall = level > 0.04 ? Math.max(4, level ** 0.7 * height) : WIDE;
        brush.globalAlpha = tall > WIDE ? 1 : 0.5;
        brush.beginPath();
        brush.roundRect(width - WIDE - index * STEP, (height - tall) / 2, WIDE, tall, WIDE / 2);
        brush.fill();
      }
    };
    told.current(0);
    return () => {
      told.current = () => {};
    };
  }, [told]);
  return <canvas ref={canvas} className="wave" aria-hidden="true" />;
}
