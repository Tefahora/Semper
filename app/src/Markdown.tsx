import { openUrl } from "@tauri-apps/plugin-opener";
import { createContext, memo, useContext, useState, type ComponentProps } from "react";
import ReactMarkdown, { type ExtraProps } from "react-markdown";
import remarkGfm from "remark-gfm";
import { blocks, type Note } from "./blocks";
import { Dialog } from "./Dialogs";
import { useOpenFile } from "./FilePanel";
import { Chevron, kindIcon, Larger, noteIcon } from "./icons";
import { useKnownFile } from "./KnownFiles";
import { Coloured } from "./Pieces";
import { fileLink } from "./links";
import { useDrawing } from "./mermaid";
import { useLanguage } from "./preferences";
import { t } from "./strings";

function CopyButton({ text }: { text: () => string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(text());
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <button className="quiet copy" onClick={copy}>
      {copied ? t.copied : t.copy}
    </button>
  );
}

type Node = { type: string; value?: string; children?: Node[]; properties?: { className?: string[] } };
const written = (node: Node): string => node.value ?? (node.children ?? []).map(written).join("");

/** A block of code, with its language. A Mermaid one is drawn, and stays code while it cannot be. */
function Code({ node }: ComponentProps<"pre"> & ExtraProps) {
  const text = written(node as Node);
  const classes = (node as Node).children?.[0]?.properties?.className ?? [];
  const language = classes.find((name) => name.startsWith("language-"))?.slice(9) ?? "";
  const drawn = useDrawing(language === "mermaid" ? text : null);
  const [source, setSource] = useState(false);
  const [large, setLarge] = useState(false);
  return (
    <div className="code">
      <header>
        <span>{language}</span>
        {drawn && !source && (
          <button className="quiet" title={t.enlargeWindow} aria-label={t.enlargeWindow} onClick={() => setLarge(true)}>
            <Larger />
          </button>
        )}
        {drawn && (
          <button className="quiet" onClick={() => setSource(!source)}>
            {source ? t.seeDrawing : t.seeCode}
          </button>
        )}
        <CopyButton text={() => text} />
      </header>
      {drawn && !source ? (
        <button className="drawn" aria-label={t.enlargeWindow} onClick={() => setLarge(true)}>
          <img src={drawn} alt={text} />
        </button>
      ) : (
        <pre>
          <code>
            <Coloured text={text} language={language} />
          </code>
        </pre>
      )}
      {drawn && large && (
        <Dialog label={t.diagram} className="drawing" onClose={() => setLarge(false)}>
          <img src={drawn} alt={text} onClick={() => setLarge(false)} />
        </Dialog>
      )}
    </div>
  );
}

/** What an agent sets apart: a note, a tip, a warning. */
function Quote({ children, ...props }: ComponentProps<"blockquote"> & { "data-note"?: Note }) {
  const kind = props["data-note"];
  if (!kind) return <blockquote>{children}</blockquote>;
  const Icon = noteIcon[kind];
  return (
    <div className="framed" role="note">
      <strong>
        <Icon />
        {t.framed[kind]}
      </strong>
      {children}
    </div>
  );
}

function Fold({ children }: ComponentProps<"summary">) {
  return (
    <summary>
      {children}
      <Chevron />
    </summary>
  );
}

/** Agents write the names of files as code: those of the project open. A block of code always ends its line, a name never does. */
function Name({ children, className }: ComponentProps<"code">) {
  const openFile = useOpenFile();
  const file = useKnownFile()(typeof children === "string" ? children : "");
  const code = <code className={className}>{children}</code>;
  if (!file) return code;
  return (
    <a
      href="#"
      title={file.path}
      onClick={(event) => {
        event.preventDefault();
        openFile(file);
      }}
      onAuxClick={(event) => event.preventDefault()}
    >
      {code}
    </a>
  );
}

const InLink = createContext(false);

/** Files open beside the conversation, the rest in the browser: the app window
    must never navigate away. */
function Link({ href = "", children, id, "aria-label": label }: ComponentProps<"a">) {
  const openFile = useOpenFile();
  const web = /^https?:/i.test(href);
  return (
    <a
      href={web ? href : "#"}
      id={id}
      aria-label={label}
      title={href.startsWith("#") ? undefined : href}
      onClick={(event) => {
        event.preventDefault();
        if (href.startsWith("#")) {
          const inside = event.currentTarget.closest(".markdown");
          return inside?.querySelector(`#${CSS.escape(href.slice(1))}`)?.scrollIntoView({ block: "nearest" });
        }
        if (web) return void openUrl(href);
        const file = fileLink(href);
        if (file) openFile(file);
      }}
      onAuxClick={(event) => event.preventDefault()}
    >
      <InLink value={true}>{children}</InLink>
    </a>
  );
}

/** An image is never loaded by itself: its address could tell a site what the agent has read. */
function Image({ src = "", alt }: ComponentProps<"img">) {
  const inLink = useContext(InLink);
  if (/^data:image\//i.test(src)) return <img src={src} alt={alt} />;
  const name = (
    <span className="image-link">
      <kindIcon.image />
      {alt || src}
    </span>
  );
  return inLink ? name : <Link href={src}>{name}</Link>;
}

/** Beyond a few words, a cell keeps the width to read them: the table scrolls instead. */
function Cell({ node, children, style }: ComponentProps<"td"> & ExtraProps) {
  const long = node && written(node as Node).length > 24;
  return (
    <td className={long ? "long" : undefined} style={style}>
      {children}
    </td>
  );
}

const plugins = [remarkGfm, blocks];

export const Markdown = memo(function Markdown({ text }: { text: string }) {
  useLanguage();
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={plugins}
        // `Link` decides what a link may do. The default drops Windows paths.
        urlTransform={(url) => url}
        remarkRehypeOptions={{ footnoteLabel: t.footnotes, footnoteBackLabel: t.footnoteBack }}
        components={{ pre: Code, code: Name, a: Link, td: Cell, blockquote: Quote, summary: Fold, img: Image }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
});
