import type { CSSProperties, ReactNode } from "react";
import { Small } from "../AppearancePage";
import { FileIcon } from "../FileIcon";
import * as icons from "../icons";
import type { Move } from "../alive";
import { Logo } from "../Logo";
import { Mark, SellerMark } from "../Mark";
import { Switch } from "../Switch";
import { Still } from "../Scene";
import { PALETTES } from "../palettes";
import { inColour } from "../ProjectName";
import source from "../style.css?raw";
import * as rules from "./rules";

const valueOf = (name: string) => source.match(new RegExp(`--${name}: ([^;]+);`))![1]!;
const colour = (name: string): CSSProperties => ({ background: `var(--${name})` });

const Name = () => (
  <span className="brand">
    <Logo />
    Semper
  </span>
);

/** The usual size of the interface: the others follow it. */
const BASE = 15;
const time = (name: string) => valueOf(name).replace("ms", " ms");

/** The same as in the app. */
const EXAMPLES: Record<keyof typeof rules.SENSE, ReactNode> = {
  accent: (
    <>
      <button className="primary">Save</button>
      <Still move="search" />
    </>
  ),
  asks: <button className="need">An agent waits for you</button>,
  "added-ink": (
    <span className="counts">
      <ins>+12</ins>
    </span>
  ),
  "removed-ink": <p className="notice failed">Program not found</p>,
};

const SHOWN: Record<keyof typeof rules.THINGS, ReactNode> = {
  primary: <button className="primary">Save</button>,
  button: <button>Continue with another agent…</button>,
  quiet: <button className="quiet">See the changes</button>,
  danger: <button className="danger">Delete</button>,
  field: <input placeholder="Find a file" readOnly />,
  project: (
    <h4>
      {["site", "hexyl", "garden"].map((name, at) => (
        <span key={name} className="project-name" style={inColour(at + 1)}>
          {name}
        </span>
      ))}
    </h4>
  ),
  who: (
    <span className="signs">
      <Mark brand="nunc" />
      <Mark brand="qwen" />
      <SellerMark id="" name="My server" />
    </span>
  ),
  state: (
    <span className="signs">
      <i className="running" />
      <i className="asking" />
      <i className="unread" />
    </span>
  ),
  switch: <Switch label="Switch" on onChange={() => undefined} />,
  tip: <span className="tip">Go to the end</span>,
  counts: (
    <span className="counts">
      <ins>+12</ins> <del>−3</del>
    </span>
  ),
  notice: <p className="notice">The agent changed model.</p>,
};

/** What it is called in the code. */
const Called = ({ children }: { children: string }) => <code className="called">{children}</code>;

/** An icon, and what it says. */
function Drawings({ of, said }: { of: Record<string, () => ReactNode>; said: Record<string, string> }) {
  return (
    <div className="drawings">
      {Object.entries(said).map(([name, sense]) => {
        const Icon = of[name]!;
        return (
          <div key={name}>
            <Icon />
            <span>
              {sense}
              <Called>{name}</Called>
            </span>
          </div>
        );
      })}
    </div>
  );
}

const Part = ({ id, title, lead, children }: { id: string; title: string; lead: string; children: ReactNode }) => (
  <section id={id}>
    <h2>{title}</h2>
    <p>{lead}</p>
    {children}
  </section>
);

const PARTS = {
  name: "Logo and name",
  colours: "Colours",
  themes: "Themes",
  text: "Text",
  shapes: "Shapes and spaces",
  icons: "Icons",
  elements: "Buttons and elements",
  motion: "Motion",
  everyone: "For everyone",
  words: "Words",
  before: "Before adding",
};

export function Charter() {
  return (
    <div className="charter">
      <nav aria-label="Charter">
        <Name />
        {Object.entries(PARTS).map(([id, title]) => (
          <a key={id} href={`#${id}`}>
            {title}
          </a>
        ))}
        <button data-mode>Light or dark</button>
      </nav>
      <main>
        <header className="hero">
          <Name />
        </header>
        <p>
          Models change. Semper stays. This page is made from the code of the app: what it shows is what
          Semper really looks like.
        </p>
        <div className="ideas">
          {rules.IDEAS.map(([title, text]) => (
            <div key={title}>
              <strong>{title}</strong>
              <span>{text}</span>
            </div>
          ))}
        </div>

        <Part id="name" title={PARTS.name} lead="A flower of four petals around a void. It takes the colour of the text around it, never another, except while an agent works.">
          <div className="marks">
            {[96, 48, 24].map((size) => (
              <figure key={size} style={{ "--size": `${size}px` } as CSSProperties}>
                <Logo />
                <figcaption>{size} px</figcaption>
              </figure>
            ))}
          </div>
          <h3>What is not done</h3>
          <p className="lead">
            No other logo or variant, no gradient, no shadow. It never turns to decorate. The name is in Syne bold, with a
            single capital. The logo of another brand only serves to say who makes or
            sells a model, or who makes an agent.
          </p>
        </Part>

        <Part id="colours" title={PARTS.colours} lead="Four colours speak. All the rest is grey. A fifth gets in only if it says something that none says already.">
          <div className="sense">
            {Object.entries(rules.SENSE).map(([name, [title, sense]]) => (
              <div key={name}>
                <i style={colour(name)} />
                <strong>
                  {title}
                  <Called>{`--${name}`}</Called>
                </strong>
                <span>{sense}</span>
                <span className="shown">{EXAMPLES[name as keyof typeof rules.SENSE]}</span>
              </div>
            ))}
          </div>
          <h3>Backgrounds and texts</h3>
          <div className="grounds">
            {rules.GROUNDS.map(([name, sense]) => (
              <div key={name}>
                <i style={colour(name)} />
                <span>
                  {sense}
                  <Called>{`--${name}`}</Called>
                </span>
              </div>
            ))}
          </div>
          <h3>To recognise, not to say</h3>
          <p className="lead">{rules.RECOGNIZE}</p>
        </Part>

        <Part id="themes" title={PARTS.themes} lead="The palettes come from the Zed editor. Semper corrects what reads badly, and a test checks the contrast of each. Click one: the whole page takes it.">
          {(["dark", "light"] as const).map((mode) => (
            <div className="palettes" key={mode}>
              {PALETTES.filter((item) => item.mode === mode).map((item) => (
                <button key={item.name} data-palette={item.name}>
                  <Small palette={item} />
                  <span>{item.name}</span>
                </button>
              ))}
            </div>
          ))}
        </Part>

        <Part id="text" title={PARTS.text} lead="The font of Windows, and a fixed-width font for code. The user can change both. The sizes follow theirs.">
          <div className="steps">
            {Object.entries(rules.TEXTS).map(([name, use]) => (
              <div key={name}>
                <span style={{ fontSize: `var(--${name})` }}>Semper stays</span>
                <small>{Math.round(Number.parseFloat(valueOf(name)) * BASE)} px <Called>{`--${name}`}</Called></small>
                <span>{use}</span>
              </div>
            ))}
            {rules.WEIGHTS.map(([weight, use]) => (
              <div key={weight}>
                <span style={{ fontWeight: weight }}>Semper stays</span>
                <small>weight {weight}</small>
                <span>{use}</span>
              </div>
            ))}
          </div>
        </Part>

        <Part id="shapes" title={PARTS.shapes} lead="The more a thing holds others, the rounder its corners.">
          <div className="shapes">
            {Object.entries(rules.ROUNDS).map(([name, use]) => (
              <figure key={name}>
                <i style={{ borderRadius: `var(--${name})` }} />
                <strong>{valueOf(name)}</strong> <Called>{`--${name}`}</Called>
                <figcaption>{use}</figcaption>
              </figure>
            ))}
          </div>
          <h3>Above the rest</h3>
          <div className="shapes">
            {Object.entries(rules.LIFTS).map(([name, use]) => (
              <figure key={name}>
                <i style={{ boxShadow: `var(--${name})`, borderRadius: "var(--round-4)" }} />
                <Called>{`--${name}`}</Called>
                <figcaption>{use}</figcaption>
              </figure>
            ))}
          </div>
          <h3>Spaces</h3>
          <div className="spaces">
            {rules.SPACES.map((space) => (
              <div key={space}>
                <i style={{ width: space }} />
                {space}
              </div>
            ))}
          </div>
        </Part>

        <Part id="icons" title={PARTS.icons} lead="One icon, one meaning. Its name is beside it, or shows on hover.">
          <h3>Solid: the panels</h3>
          <Drawings of={icons.panelIcon} said={rules.PANEL_ICONS} />
          <h3>Outlined: all the rest</h3>
          <Drawings of={icons as never} said={rules.ICONS} />
          <h3>The pages of the settings, and what agents make</h3>
          <Drawings of={{ ...icons.pageIcon, ...icons.kindIcon, ...icons.noteIcon }} said={{ ...rules.PAGE_ICONS, ...rules.KIND_ICONS, ...rules.NOTE_ICONS }} />
          <h3>In colour: files, and only them</h3>
          <div className="drawings">
            {["Orders.cs", "main.rs", "tool.py", "App.tsx", "state.ts", "style.css", "package.json", "data.json", "README.md", "notes.txt", "photo.png", "report.pdf"].map((name) => (
              <div key={name}>
                <FileIcon path={name} />
                {name}
              </div>
            ))}
          </div>
        </Part>

        <Part id="elements" title={PARTS.elements} lead="The real elements of the app, and when to use them.">
          <div className="things">
            {Object.entries(rules.THINGS).map(([name, [title, use]]) => (
              <div key={name}>
                <div>{SHOWN[name as keyof typeof SHOWN]}</div>
                <div>
                  <strong>{title}</strong>
                  <br />
                  <small>{use}</small>
                </div>
              </div>
            ))}
          </div>
        </Part>

        <Part id="motion" title={PARTS.motion} lead={rules.MOTION}>
          <p className="lead">
            An answer to a gesture takes {time("quick")}, a move {time("calm")}.
          </p>
          <div className="marks">
            {(Object.entries(rules.MOVES) as [Move, string][]).map(([move, said]) => (
              <figure key={move} className={`said ${move === "wait" ? "asking" : move}`} style={{ "--size": "48px" } as CSSProperties}>
                <Still move={move} />
                <figcaption>{said}</figcaption>
              </figure>
            ))}
          </div>
        </Part>

        <Part id="everyone" title={PARTS.everyone} lead="Everyone can read it and use it.">
          <ul className="before">
            {rules.ACCESS.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </Part>

        <Part id="words" title={PARTS.words} lead="Short sentences and simple words. Informal where the language allows it. Semper never corrects or translates what an agent says.">
          <table className="words">
            <thead>
              <tr>
                <th>Write</th>
                <th>Do not write</th>
                <th>Because one must</th>
              </tr>
            </thead>
            <tbody>
              {rules.WORDS.map(([yes, no, why]) => (
                <tr key={yes}>
                  <td>{yes}</td>
                  <td>{no}</td>
                  <td>{why}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3>One thing, one name</h3>
          <div className="grounds">
            {rules.NAMES.map(([name, thing]) => (
              <div key={name}>
                <span>
                  <strong>{name}</strong>: {thing}
                </span>
              </div>
            ))}
          </div>
        </Part>

        <Part id="before" title={PARTS.before} lead="Five questions before putting something new on the screen.">
          <ol className="before">
            {rules.BEFORE.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ol>
        </Part>
      </main>
    </div>
  );
}
