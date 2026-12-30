import { type CSSProperties, useEffect, useState } from "react";
import type { Conversation } from "./api";
import { useProjectColour } from "./projectColour";
import { baseName, projectOf } from "./state";
import { t } from "./strings";

/** What tells where a conversation is. */
export const placeName = (item: Conversation) => (item.loose ? t.noProject : baseName(projectOf(item)));

/** One of the colours of the projects, for what is drawn with it. */
export const inColour = (colour: number) => ({ "--tint": `var(--project-${colour})`, "--tint-ink": `var(--project-${colour}-ink)` }) as CSSProperties;

/** The name of a project, on its colour. */
export function ProjectName({ folder }: { folder: string }) {
  return (
    <span className="project-name" style={inColour(useProjectColour(folder))}>
      {baseName(folder)}
    </span>
  );
}

/** Draws again from time to time: the times on the page stay true. */
export function useClock(every: number, ticking = true) {
  const [, setCount] = useState(0);
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setCount((value) => value + 1), every);
    return () => clearInterval(timer);
  }, [every, ticking]);
}
