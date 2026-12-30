import { useCallback, useEffect, useState } from "react";
import { api, type ArtifactKind, type Conversation, type Filed } from "./api";
import { ArtifactPanel } from "./ArtifactPanel";
import { Cover } from "./Cover";
import { Library as Books, Talk } from "./icons";
import { baseName, projectOf } from "./state";
import { t } from "./strings";
import { placeName } from "./ProjectName";

const KINDS: ArtifactKind[] = ["page", "text", "image"];

/** All that agents made, whatever the project. */
export function Library(props: {
  conversations: Conversation[];
  agentName: (id: string) => string;
  onSelect: (id: number) => void;
  /** Begins a message about one, in a conversation of its project. */
  onTalk: (conversation: Conversation, text: string) => void;
}) {
  const { conversations, agentName, onSelect, onTalk } = props;
  const [all, setAll] = useState<Filed[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [words, setWords] = useState("");
  const [kind, setKind] = useState<ArtifactKind | null>(null);
  const [open, setOpen] = useState<{ id: number; version: number | null } | null>(null);
  const refresh = useCallback(
    () =>
      api.allArtifacts().then(
        (list) => {
          setAll(list);
          setError(null);
        },
        (problem) => setError(String(problem)),
      ),
    [],
  );
  // Agents may make others meanwhile.
  useEffect(() => {
    void refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  const key = (folder: string) => folder.replace(/[\\/]+$/, "").toLowerCase();
  const nameOf = (item: Filed) => {
    const known = conversations.find((other) => key(projectOf(other)) === item.project);
    return known ? placeName(known) : baseName(item.project);
  };
  const shown = all?.find(({ id }) => id === open?.id);
  if (all && open && shown) {
    const from = conversations.find(({ id }) => id === shown.conversation);
    const near = from ?? conversations.find((other) => !other.aside && key(projectOf(other)) === shown.project);
    return (
      <div className="library one">
        {from && (
          <button className="quiet origin" onClick={() => onSelect(from.id)}>
            <Talk />
            {from.title || t.newConversation}
          </button>
        )}
        <ArtifactPanel
          artifacts={all}
          open={open}
          agentName={agentName}
          onOpen={setOpen}
          onTalk={near && ((text) => onTalk(near, text))}
          onChange={refresh}
          wide={false}
          onWide={() => {}}
        />
      </div>
    );
  }

  const wanted = words.trim().toLowerCase();
  const kinds = KINDS.filter((one) => all?.some((item) => item.kind === one));
  const found = (all ?? []).filter(
    (item) => (!kind || item.kind === kind) && `${item.title} ${nameOf(item)}`.toLowerCase().includes(wanted),
  );
  return (
    <div className="library">
      <header>
        <h1>{t.library}</h1>
        <p>{t.libraryNote}</p>
      </header>
      {error && (
        <p className="notice failed" role="alert">
          {error}
        </p>
      )}
      {all?.length === 0 && (
        <div className="none">
          <Books />
          <p>{t.libraryEmpty}</p>
        </div>
      )}
      {!!all?.length && (
        <>
          <div className="filters">
            <input
              type="search"
              placeholder={t.search}
              aria-label={t.search}
              value={words}
              onChange={(event) => setWords(event.target.value)}
            />
            {kinds.length > 1 && (
              <div className="choice" role="group" aria-label={t.library}>
                {[null, ...kinds].map((one) => (
                  <button key={one ?? "all"} aria-pressed={one === kind} onClick={() => setKind(one)}>
                    {one ? t.artifactKinds[one] : t.everyKind}
                  </button>
                ))}
              </div>
            )}
          </div>
          {found.length === 0 && <p className="hint">{t.nothingFound}</p>}
          <ul className="covers">
            {found.map((item) => (
              <li key={item.id}>
                <button onClick={() => setOpen({ id: item.id, version: null })}>
                  <Cover item={item} />
                  <strong>{item.title}</strong>
                  <span>{nameOf(item)}</span>
                  <small>
                    {agentName(item.agent)}, {t.ago(item.updated_at)}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
