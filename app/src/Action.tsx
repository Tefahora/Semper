import { createContext, type ReactNode, useContext, useState } from "react";
import { commandOf, laidOut, nameOf, outputOf, rawOutput } from "./deed";
import type { Tool } from "./api";
import { Counts, Diff } from "./Diff";
import { useOpenFile } from "./FilePanel";
import { useOtherFolders } from "./Folders";
import { Chevron } from "./icons";
import { Markdown } from "./Markdown";
import { Media } from "./Media";
import { Coloured } from "./Pieces";
import { relative, shorten, shown } from "./state";
import { t } from "./strings";

/** What the user opened or folded, by entry: kept while the conversation is seen, wherever the action is drawn. */
export const Chosen = createContext(new Map<number, boolean>());

/** One line, and what is behind it, only drawn once open. `open`: as long as the user does not choose. */
export function Fold(props: { seq: number; className: string; open: boolean; line: ReactNode; children: ReactNode }) {
  const { seq, className, open, line, children } = props;
  const chosen = useContext(Chosen);
  const [choice, setChoice] = useState(() => chosen.get(seq));
  const now = choice ?? open;
  const choose = (value: boolean) => {
    chosen.set(seq, value);
    setChoice(value);
  };
  return (
    <div className={`${className} ${now ? "open" : ""}`}>
      <button className="deed" aria-expanded={now} onClick={() => choose(!now)}>
        {line}
        <Chevron />
      </button>
      {now && (
        // What is being read does not fold by itself.
        <div className="deed-inside" onWheel={() => choose(true)} onPointerDown={() => choose(true)}>
          {children}
        </div>
      )}
    </div>
  );
}

/** One action of an agent: its name, what it runs, then what it gave back. */
export function Action(props: { seq: number; tool: Tool; folder: string; open: boolean }) {
  const { seq, tool, folder, open } = props;
  const openFile = useOpenFile();
  const others = useOtherFolders();
  const status = t.toolStatus[tool.status] ?? tool.status;
  const command = commandOf(tool);
  const place = tool.diffs.length === 0 ? tool.place : undefined;
  const images = tool.images ?? [];
  const output = tool.diffs.length === 0 ? outputOf(tool) : "";
  const raw = output && rawOutput(tool);
  const line = (
    <>
      <span className="title">{shorten(nameOf(tool), others)}</span>
      <Counts diffs={tool.diffs} />
      {/* The line above says what goes on: some agents say that it waits while it runs. */}
      {!["pending", "in_progress", "completed"].includes(tool.status) && <span className="state">{status}</span>}
    </>
  );
  if (tool.diffs.length === 0 && !command && !output && !place && images.length === 0) {
    return (
      <div className={`tool ${tool.status}`}>
        <div className="deed">{line}</div>
      </div>
    );
  }
  return (
    <Fold seq={seq} className={`tool ${tool.status}`} open={open} line={line}>
      {tool.diffs.map((diff, index) => (
        <div key={index}>
          <button className="path quiet" onClick={() => openFile({ path: diff.path })}>
            {shown(relative(diff.path, folder), others)}
          </button>
          <Diff diff={diff} />
        </div>
      ))}
      {place && (
        <button
          className="path quiet"
          onClick={() => openFile({ path: place.path, ...(place.line && { line: place.line }) })}
        >
          {shown(relative(place.path, folder), others)}
          {place.line && `:${place.line}`}
        </button>
      )}
      {command && (
        <pre className="deed-command" tabIndex={0}>
          <code>
            <Coloured text={laidOut(command)} language="bash" />
          </code>
        </pre>
      )}
      {raw && (
        <pre className="deed-result" tabIndex={0}>
          {raw}
        </pre>
      )}
      {output && raw === null && <Markdown text={output} />}
      <Media images={images} />
    </Fold>
  );
}
