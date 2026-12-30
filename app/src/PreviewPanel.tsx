import { openUrl } from "@tauri-apps/plugin-opener";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { api, type Place, type Preview } from "./api";
import { Back, Close, Halt, Online, Outside, Plus, Reload, Server, Start } from "./icons";
import { preferences } from "./preferences";
import { t } from "./strings";

// One after the other: the last place asked for must win.
let placing = Promise.resolve();
function place(id: number | null, where: Place | null) {
  placing = placing.then(() => api.placePreview(id, where)).catch(console.warn);
}

export function PreviewPanel(props: {
  id: number;
  /** Something must show above the page, which always covers the interface. */
  covered: boolean;
  /** Changes when the user has answered the agent. */
  answered: number;
}) {
  const { id, covered, answered } = props;
  const [view, setView] = useState<Preview | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  /** Writing the address of a new tab. */
  const [adding, setAdding] = useState(false);
  const address = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState<string | null>(null);
  const [logs, setLogs] = useState<{ name: string; text: string } | null>(null);
  /** The servers, while a page is open: they are of use before it. */
  const [unfolded, setUnfolded] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const refresh = useCallback(() => {
    api.preview(id).then(setView, (problem) => setError(String(problem)));
  }, [id]);
  useEffect(() => {
    refresh();
    const unlisten = api.onPreview("changed", (changed) => changed === id && refresh());
    return () => void unlisten.then((stop) => stop());
  }, [id, refresh]);

  const open = !!view?.url;
  const servers = view?.servers ?? [];
  const running = servers.filter((server) => server.running);
  const serversTip = running.length
    ? `${running.map((server) => server.name).join(", ")}\n${t.serverRuns}`
    : t.startServer;
  // The accesses change when the user answers the agent.
  useEffect(refresh, [answered, refresh]);
  const visible = open && !covered && !logs;
  useLayoutEffect(() => {
    if (!visible) return;
    const update = () => {
      const { x, y, width, height } = box.current!.getBoundingClientRect();
      // The page is placed in the window, whatever the size of the interface.
      const scale = preferences().zoom / 100;
      place(id, { x: x * scale, y: y * scale, width: width * scale, height: height * scale });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box.current!);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      place(null, null);
    };
  }, [id, visible]);

  const attempt = async (work: () => Promise<unknown>) => {
    setError(null);
    try {
      await work();
    } catch (problem) {
      setError(t.previewProblem(String(problem)));
    }
    refresh();
  };

  // The output of a server while it is shown.
  const followed = logs?.name;
  useEffect(() => {
    if (!followed) return;
    const read = () =>
      api.serverLogs(id, followed).then(
        (text) => setLogs((now) => (now?.name === followed ? { name: followed, text } : now)),
        () => setLogs(null),
      );
    void read();
    const timer = setInterval(read, 1000);
    return () => clearInterval(timer);
  }, [id, followed]);

  return (
    <aside className="side preview" aria-label={t.preview}>
      <header>
        {open ? (
          <>
            <button
              className="quiet"
              title={t.back}
              aria-label={t.back}
              onClick={() => attempt(() => api.movePreview(id, "back"))}
            >
              <Back />
            </button>
            <button
              className="quiet"
              title={t.reload}
              aria-label={t.reload}
              onClick={() => attempt(() => api.movePreview(id, "reload"))}
            >
              <Reload />
            </button>
          </>
        ) : null}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const url = typed?.trim();
            setTyped(null);
            setAdding(false);
            address.current?.blur();
            if (url) void attempt(() => api.openPreview(id, url, adding));
          }}
        >
          <input
            ref={address}
            value={typed ?? (adding ? "" : (view?.url ?? ""))}
            placeholder="localhost:3000"
            aria-label={t.address}
            spellCheck={false}
            onFocus={(event) => event.target.select()}
            onChange={(event) => setTyped(event.target.value)}
            onBlur={() => {
              setTyped(null);
              setAdding(false);
            }}
          />
        </form>
        {open && servers.length > 0 && (
          <button
            className="quiet servers"
            title={serversTip}
            aria-label={serversTip}
            aria-expanded={unfolded}
            onClick={() => {
              setUnfolded(!unfolded);
              setLogs(null);
            }}
          >
            <Server />
            {running.length > 0 && <span className="mark" aria-hidden="true" />}
          </button>
        )}
        {open && (
          <button
            className="quiet"
            title={t.openOutside}
            aria-label={t.openOutside}
            onClick={() => void openUrl(view.url!)}
          >
            <Outside />
          </button>
        )}
      </header>
      {open && (
        <div className="pages" role="tablist">
          {view.tabs.map((tab) => (
            <span key={tab.id} className={tab.shown ? "shown" : undefined}>
              <button
                role="tab"
                aria-selected={tab.shown}
                title={tab.agent ? `${tab.url}\n${t.agentTab}` : tab.url}
                onClick={() => attempt(() => api.showTab(id, tab.id))}
              >
                {tab.title || tab.url.replace(/^https?:\/\//, "")}
              </button>
              <button
                aria-label={t.closeTab}
                title={t.closeTab}
                onClick={() => attempt(() => api.closeTab(id, tab.id))}
              >
                <Close />
              </button>
            </span>
          ))}
          <button
            className="quiet"
            aria-label={t.newTab}
            title={t.newTab}
            onClick={() => {
              setAdding(true);
              address.current?.focus();
            }}
          >
            <Plus />
          </button>
        </div>
      )}
      {view?.site && (
        <div className="server">
          <span className="access">{t.siteAccess[view.access ?? "none"]}</span>
          {view.access && (
            <button
              className="quiet"
              onClick={() => attempt(() => api.forgetSite(view.site!))}
            >
              {t.takeBack}
            </button>
          )}
          <button
            className="quiet"
            title={t.clearCookiesNote}
            onClick={() => attempt(() => api.clearCookies(id))}
          >
            {t.clearCookies}
          </button>
        </div>
      )}
      {error && (
        <p className="notice failed" role="alert">
          {error}
        </p>
      )}
      {view?.problem && <p className="notice failed">{view.problem}</p>}
      {view?.blocked && (
        <p className="undone">
          <span>{t.blockedPage(view.blocked)}</span>
          {/^(https?|mailto|tel):/.test(view.blocked) && (
            <button onClick={() => void openUrl(view.blocked!)}>{t.openOutside}</button>
          )}
        </p>
      )}
      {(!open || unfolded) && servers.map((server) => (
        <div className="server" key={server.name}>
          <span className={server.running ? "mark running" : "mark"} aria-hidden="true" />
          {/* What it runs is read before it starts. After, it is only under the pointer. */}
          {server.running ? (
            <span className="what now" title={server.command ?? undefined}>
              <strong>{server.name}</strong>
              <span>{t.serverRuns}</span>
            </span>
          ) : (
            <span className="what">
              <strong>{server.name}</strong>
              <code title={server.command ?? undefined}>{server.command}</code>
            </span>
          )}
          {server.running && (
            <button
              className="quiet"
              aria-pressed={logs?.name === server.name}
              onClick={() =>
                setLogs(logs?.name === server.name ? null : { name: server.name, text: "" })
              }
            >
              {t.logs}
            </button>
          )}
          {server.running && starting !== server.name ? (
            <button
              className="quiet"
              onClick={() => attempt(() => api.stopServer(id, server.name))}
            >
              <Halt />
              {t.stopServer}
            </button>
          ) : (
            <button
              disabled={starting !== null}
              onClick={async () => {
                setStarting(server.name);
                await attempt(() => api.startServer(id, server.name, server.command));
                setStarting(null);
              }}
            >
              {starting === server.name ? <span className="spinner" /> : <Start />}
              {starting === server.name ? t.startingServer : t.startServer}
            </button>
          )}
        </div>
      ))}
      {logs && <pre className="logs">{logs.text}</pre>}
      {!open && !logs && (
        <div className="none">
          <Online />
          <p>{servers.length ? t.previewHint : t.previewEmpty}</p>
        </div>
      )}
      {open && !logs && (
        <div className="page" ref={box}>
          {view.loading ? t.loading : ""}
        </div>
      )}
    </aside>
  );
}
