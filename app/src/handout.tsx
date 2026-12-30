import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { api, type Diagram, type Project, type Pulse } from "./api";
import { learn } from "./code";
import { Drawn, hintOf, Legend } from "./Diagram";
import { Languages } from "./LanguageBar";
import { language } from "./links";
import { Coloured } from "./Pieces";
import { shorten } from "./state";
import { t } from "./strings";
import { themeText } from "./theme";

/** The page of a project in one file, for someone without SEMPER: it opens in any browser, and asks nothing to anyone. */

/** The styles of the app that it needs: those of the drawings, of the languages and of the code. */
const KEPT = /^:root$|\.(diagram(?!-card)|exchanges|tables|states|hue-|tint-|languages|code-)/;
/** Its own. The colours are those of `theme.ts`, light or dark as its reader has chosen. */
const STYLE = `
html { height: auto; background: var(--main) }
body { max-width: 1240px; margin: 0 auto; padding: 48px 24px 80px; line-height: 1.55 }
* { box-sizing: border-box }
h1 { margin: 0 0 16px; font-size: 32px; line-height: 1.2 }
h1 small { margin-left: 8px; font-size: 15px; font-weight: 400; color: var(--muted) }
h2 { margin: 56px 0 4px; font-size: 21px }
h1, h2, h3, h4 { font-weight: 600 }
h3 { margin: 32px 0 4px; font-size: 17px }
p { margin: 0 0 12px; max-width: 75ch }
ul, ol { margin: 0; padding: 0; list-style: none }
code, pre { font: 13px/1.55 var(--mono) }
pre { margin: 0; padding: 12px 16px; overflow-x: auto; background: var(--code); border: 1px solid var(--line); border-radius: 8px }
.muted, .languages, .hint { color: var(--muted); font-size: 13px }
.known { max-width: 640px; margin-bottom: 24px }
.known > p { margin: 8px 0 0 }
.languages ul { display: flex; flex-wrap: wrap; gap: 4px 16px; margin-top: 8px }
.purpose { font-size: 18px }
figure { margin: 12px 0 0 }
.canvas { padding: 12px; overflow-x: auto; background: var(--main); border: 1px solid var(--line); border-radius: 0 0 10px 10px }
.diagram-key { border: 1px solid var(--line); border-bottom: 0; border-radius: 10px 10px 0 0 }
.diagram-key:empty { display: none }
.diagram-key:empty + .canvas { border-radius: 10px }
.about { margin-top: 12px }
.diagram-block h4 { margin: 0 0 4px; font-size: 15px }
.diagram-block .from { margin: 0 0 6px; color: var(--muted); overflow-wrap: anywhere }
.diagram-block pre + .from { margin-top: 16px }
.live .diagram-block:not(.chosen), .live .open .hint { display: none }
.start li { padding: 12px 0 }
.start li + li { border-top: 1px solid var(--line-soft) }
.start li p { margin: 0 0 6px }
.start code { padding: 4px 8px; overflow-wrap: anywhere; background: var(--code); border-radius: 6px }
.by { max-width: none; margin-top: 56px; padding-top: 16px; border-top: 1px solid var(--line-soft) }
a { color: var(--accent) }
@media (min-width: 1000px) {
  .steps { display: grid; grid-template-columns: minmax(0, 1fr) 380px; gap: 0 20px; align-items: start }
  .steps .about { position: sticky; top: 12px; margin-top: 0 }
  .steps .diagram-block { margin-top: 0 }
}
@media print {
  .live .diagram-block { display: flex !important }
  .diagram.focused * { opacity: 1 !important }
  figure, .diagram-block { break-inside: avoid }
}`;
/** Shows what is known of the block that is chosen. Without it, all of it is shown under each diagram. */
const SCRIPT = `
document.body.classList.add("live");
for (const figure of document.querySelectorAll("figure")) {
  const picture = figure.querySelector("svg");
  const blocks = [...picture.querySelectorAll("[data-block]")];
  const links = [...picture.querySelectorAll("[data-from]")];
  const told = [...figure.querySelectorAll("[data-about]")];
  let chosen = null;
  const choose = (id) => {
    if (!told.some((one) => one.dataset.about === id)) return;
    chosen = chosen === id ? null : id;
    const near = new Set([chosen]);
    for (const link of links) {
      const { from, to } = link.dataset;
      const lit = from === chosen || to === chosen;
      link.classList.toggle("lit", lit);
      if (lit) near.add(from).add(to);
    }
    for (const block of blocks) {
      block.setAttribute("aria-pressed", block.dataset.block === chosen);
      block.classList.toggle("near", near.has(block.dataset.block));
    }
    picture.classList.toggle("focused", chosen !== null);
    for (const one of told) one.classList.toggle("chosen", one.dataset.about === chosen);
    figure.classList.toggle("open", chosen !== null);
  };
  for (const block of blocks) {
    if (told.some((one) => one.dataset.about === block.dataset.block)) continue;
    for (const name of ["role", "tabindex", "aria-pressed"]) block.removeAttribute(name);
  }
  const at = (event) => event.target.closest("[data-block]");
  picture.addEventListener("click", (event) => at(event) && choose(at(event).dataset.block));
  picture.addEventListener("keydown", (event) => {
    if ((event.key !== "Enter" && event.key !== " ") || !at(event)) return;
    event.preventDefault();
    choose(at(event).dataset.block);
  });
}`;
/** It never needs the network, and cannot use it. */
const POLICY = "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'";

/** The inside of a block, that an agent explained. */
interface Inside {
  path: string[];
  /** From the project to this block. */
  title: string;
  diagram: Diagram;
  code: string[][];
}

async function insidesOf(id: number, deep: string[], above: string[] = []): Promise<Inside[]> {
  const found: Inside[] = [];
  for (const block of deep) {
    const path = [...above, block];
    const { detail, trail, deep: further } = await api.layer(id, path);
    if (!detail) continue;
    const title = trail.map((step) => step.title).join(" › ");
    found.push({ path, title, diagram: detail.diagram, code: detail.code }, ...(await insidesOf(id, further, path)));
  }
  return found;
}

const placeOf = (path: string[]) => `in-${path.join("/")}`;
const nothing = () => {};

function Figure(props: { diagram: Diagram; code: string[][]; path?: string[]; insides?: Inside[]; folders: string[] }) {
  const { diagram, code, path = [], insides = [], folders } = props;
  const entries = new Map(
    insides
      .filter((inside) => inside.path.length === path.length + 1 && path.every((step, at) => inside.path[at] === step))
      .map((inside) => [inside.path.at(-1)!, placeOf(inside.path)]),
  );
  return (
    <figure className={diagram.exchanges && "steps"}>
      <div>
        <div className="diagram-key">
          <Legend diagram={diagram} />
        </div>
        <div className="canvas">
          <Drawn diagram={diagram} onSelect={nothing} deep={new Set(entries.keys())} />
        </div>
      </div>
      <div className="about">
        <p className="hint">{hintOf(diagram)}</p>
        {diagram.blocks.map(
          (block, index) =>
            !block.around && (
              <section key={block.id} className="diagram-block" data-about={block.id}>
                <div>
                  <h4>{diagram.exchanges ? `${index + 1}. ${block.title}` : block.title}</h4>
                  <p>{block.text}</p>
                  {entries.has(block.id) && <a href={`#${encodeURI(entries.get(block.id)!)}`}>{t.enterBlock}</a>}
                </div>
                {block.sources.length > 0 && (
                  <div>
                    {block.sources.map((source, at) => (
                      <Lines key={at} source={source} code={code[index]?.[at]} folders={folders} />
                    ))}
                  </div>
                )}
              </section>
            ),
        )}
      </div>
    </figure>
  );
}

function Lines(props: { source: Diagram["blocks"][number]["sources"][number]; code: string | undefined; folders: string[] }) {
  const { source, code, folders } = props;
  const lines = source.end > source.line ? `${source.line}-${source.end}` : source.line;
  return (
    <>
      <p className="from">
        <code>{shorten(`${source.path}:${lines}`, folders)}</code>
      </p>
      {code && (
        <pre>
          <code>
            <Coloured text={code} language={language(source.path)} />
          </code>
        </pre>
      )}
    </>
  );
}

interface Told {
  name: string;
  project: Project;
  explanation: NonNullable<Project["explanation"]>;
  pulse: Pulse | null;
  insides: Inside[];
  /** Folders of the project that are not its first one. */
  folders: string[];
  agent: string;
}

function Page({ name, project, explanation, pulse, insides, folders, agent }: Told) {
  const { purpose, diagram, example, data, start } = explanation;
  const files = project.parts.reduce((total, part) => total + part.files.length, 0);
  return (
    <>
      <h1>
        {name} {pulse?.version && <small>{pulse.version}</small>}
      </h1>
      <div className="known">
        <Languages languages={project.languages} />
        <p className="muted">
          {[t.projectFiles(files, project.truncated), project.licence?.name && `${t.licence} ${project.licence.name}`].filter(Boolean).join(", ")}
        </p>
      </div>
      <p className="purpose">{purpose.text}</p>
      <h2>{t.projectMade}</h2>
      <Figure diagram={diagram} code={project.code} insides={insides} folders={folders} />
      {insides.map((inside) => (
        <section key={placeOf(inside.path)} id={placeOf(inside.path)}>
          <h3>{inside.title}</h3>
          <Figure diagram={inside.diagram} code={inside.code} path={inside.path} insides={insides} folders={folders} />
        </section>
      ))}
      {example && (
        <>
          <h2>{t.projectWorks}</h2>
          <p className="muted">{example.title}</p>
          <Figure diagram={example} code={project.example_code} folders={folders} />
        </>
      )}
      {data && (
        <>
          <h2>{t.projectKeeps}</h2>
          <p className="muted">{data.title}</p>
          <Figure diagram={data} code={project.data_code} folders={folders} />
        </>
      )}
      {start.length > 0 && (
        <>
          <h2>{t.projectStart}</h2>
          <ol className="start">
            {start.map((step, index) => (
              <li key={index}>
                <p>{step.text}</p>
                {step.about && step.folder && (
                  <p className="muted">{t.startIn(shorten(`${step.folder}/`, folders).slice(0, -1))}</p>
                )}
                {step.about && <code>{step.about}</code>}
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="by muted">{t.projectBy(agent, explanation.at)}</p>
    </>
  );
}

/** Those of the app that `KEPT` names. */
const styles = () =>
  [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .filter((rule) => rule instanceof CSSStyleRule && KEPT.test(rule.selectorText))
    .map((rule) => rule.cssText)
    .join("\n");

/** One drawing as a document of its own, to be pictured. `width`: of its window. */
export function drawn(diagram: Diagram): { document: string; width: number } {
  const body = document.createElement("body");
  const root = createRoot(body);
  flushSync(() =>
    root.render(
      <>
        <h1>{diagram.title}</h1>
        <div className="diagram-key">
          <Legend diagram={diagram} />
        </div>
        <Drawn diagram={diagram} />
      </>,
    ),
  );
  const width = Math.ceil(body.querySelector("svg")!.viewBox.baseVal.width);
  const shown = body.outerHTML;
  root.unmount();
  const style = `
html { height: auto; background: var(--main) }
body { box-sizing: border-box; margin: 0; padding: 24px }
h1 { margin: 0 0 12px; font-size: 20px; line-height: 1.3 }
.diagram-key { padding: 0; margin-bottom: 16px; border: 0 }
.diagram-key:empty { display: none }
.diagram { display: block; width: ${width}px; max-width: none; max-height: none; margin: 0 }`;
  const text = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${styles()}\n${themeText()}${style}</style></head>${shown}</html>`;
  return { document: text, width: Math.max(480, width + 48) };
}

/** All of the page, as the text of one file. `id`: of a conversation of its project. */
export async function handout(id: number, told: Omit<Told, "insides" | "explanation">): Promise<string> {
  const { explanation, deep } = told.project;
  if (!explanation) throw Error(t.projectEmpty);
  const insides = await insidesOf(id, deep);
  const diagrams = [explanation, ...insides].map(({ diagram }) => diagram);
  for (const diagram of [explanation.example, explanation.data]) if (diagram) diagrams.push(diagram);
  const written = new Set(diagrams.flatMap(({ blocks }) => blocks.flatMap(({ sources }) => sources.map(({ path }) => language(path)))));
  await Promise.all([...written].map((name) => learn(name).catch(console.warn)));

  const body = document.createElement("body");
  const root = createRoot(body);
  flushSync(() => root.render(<Page {...told} explanation={explanation} insides={insides} />));
  const shown = body.outerHTML;
  root.unmount();
  const title = document.createElement("title");
  title.textContent = told.name;
  return `<!DOCTYPE html>
<html lang="${document.documentElement.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
${title.outerHTML}
<style>${styles()}
${themeText()}${STYLE}</style>
</head>
${shown.replace(/<\/body>$/, () => `<script>${SCRIPT}</script></body>`)}
</html>
`;
}
