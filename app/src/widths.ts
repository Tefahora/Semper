/** How wide a page of an agent is drawn, and how large. */

/** In pixels of the page. `null`: that of the panel. */
export const WIDTHS = { fit: null, phone: 390, tablet: 820, computer: 1280 } as const;
export type Width = keyof typeof WIDTHS;

/** How large a page is drawn: it is made smaller to be seen whole, never larger by itself. */
export function scaleOf(width: Width, room: number, zoom: number): number {
  const wanted = WIDTHS[width];
  return zoom * (wanted && room ? Math.min(1, room / wanted) : 1);
}
