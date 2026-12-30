import { useState } from "react";
import type { Conversation } from "./api";
import { Archive, Trash, Unarchive } from "./icons";
import { Pair } from "./Mark";
import { families, type State } from "./state";
import { placeName } from "./ProjectName";
import { t } from "./strings";
import type { TalkActions } from "./TalkMenu";

/** The conversations the user put away. */
export function Archives(props: {
  state: State;
  actions: TalkActions;
  onSelect: (id: number) => void;
}) {
  const { state, actions, onSelect } = props;
  const [words, setWords] = useState("");
  const { heads, under } = families(state.conversations);
  const all = heads.filter((item) => item.archived);
  const wanted = words.trim().toLowerCase();
  const nameOf = (item: Conversation) => item.title || t.newConversation;
  const found = all.filter((item) =>
    [item, ...(under.get(item.id) ?? [])].some((one) =>
      `${nameOf(one)} ${placeName(one)}`.toLowerCase().includes(wanted),
    ),
  );
  return (
    <div className="library archives">
      <header>
        <h1>{t.archives}</h1>
        <p>{t.archivesNote}</p>
      </header>
      {all.length === 0 ? (
        <div className="none">
          <Archive />
          <p>{t.archivesEmpty}</p>
        </div>
      ) : (
        <>
          <div className="filters">
            <input
              type="search"
              placeholder={t.search}
              aria-label={t.search}
              value={words}
              onChange={(event) => setWords(event.target.value)}
            />
          </div>
          {found.length === 0 && <p className="hint">{t.nothingFound}</p>}
          <ul className="covers">
            {found.map((item) => (
              <li key={item.id}>
                <button className="open" onClick={() => onSelect(item.id)}>
                  <span className="sign">
                    <Pair state={state} item={item} />
                  </span>
                  <strong>{nameOf(item)}</strong>
                  <small>
                    {placeName(item)}, {t.ago(item.updatedAt)}
                  </small>
                </button>
                <button
                  className="quiet"
                  title={t.unarchive}
                  aria-label={t.withValue(t.unarchive, nameOf(item))}
                  onClick={() => actions.onArchive(item.id, false)}
                >
                  <Unarchive />
                </button>
                <button
                  className="quiet"
                  title={t.delete}
                  aria-label={t.withValue(t.delete, nameOf(item))}
                  onClick={() => actions.onDelete(item)}
                >
                  <Trash />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
