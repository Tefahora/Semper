/** Where the panels are. Pure: `Dock.tsx` shows them. */
import type { SerializedDockview } from "dockview-react";

export const PANELS = [
  "conversations",
  "project",
  "files",
  "changes",
  "terminal",
  "preview",
  "artifacts",
  "diagram",
  "aside",
] as const;
export type Panel = (typeof PANELS)[number];
/** Their buttons: the project and its code, then what runs and what comes out of it, then a question. */
export const BUTTONS: readonly (readonly Panel[])[] = [
  ["project", "files", "changes"],
  ["terminal", "preview", "artifacts", "diagram"],
  ["aside"],
];
/** A second conversation is placed like a panel. */
export type Movable = Panel | "beside";
/** The conversation has its place too. It is always there. */
export type Place = Movable | "chat";
export type Talking = "chat" | "beside";
const PLACES: readonly string[] = [...PANELS, "beside", "chat"];

/** Where everything is, as the library writes it. */
export type Saved = SerializedDockview & {
  /** Of each group. Its own are those of the moment: one that was hidden has none. */
  sizes?: Record<string, Size>;
};
export interface Size {
  width: number;
  height: number;
}

/** How the panels are placed at first: the list, then the conversation. */
export function start(width: number, height: number): Saved {
  const list = Math.min(270, width);
  const leaf = (id: Place, size: number) => ({ type: "leaf", size, data: { id, views: [id], activeView: id } });
  const panel = (id: Place) => ({ id, contentComponent: "panel", renderer: "always" });
  return {
    grid: {
      root: { type: "branch", size: height, data: [leaf("conversations", list), leaf("chat", width - list)] },
      width,
      height,
      orientation: "HORIZONTAL",
    },
    panels: { conversations: panel("conversations"), chat: panel("chat") },
    activeGroup: "chat",
  } as unknown as Saved;
}

/** How the user left the panels. Undefined at first, or when this version cannot show it. */
export function readLayout(text: string | null): Saved | undefined {
  try {
    const read = JSON.parse(text ?? "null");
    // There were several, each with its name: the one in use stays.
    const layout = read?.saved ? read.saved[read.now] : read;
    return isWhole(layout) ? layout : undefined;
  } catch {
    return undefined;
  }
}

function isWhole(layout: Saved | undefined): layout is Saved {
  const ids = Object.keys(layout?.panels ?? {});
  return !!layout?.grid?.root && ids.includes("chat") && ids.every((id) => PLACES.includes(id));
}
