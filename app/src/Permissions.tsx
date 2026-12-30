import { type ReactNode, useEffect, useState } from "react";
import { api } from "./api";
import { Folder, Online } from "./icons";
import { holds, LONG, Row, RowTools } from "./Rows";
import { baseName } from "./state";
import { t } from "./strings";

/** What the user allowed for good, to take it back. */
export function Permissions({ onError }: { onError: (problem: string) => void }) {
  const [allowed, setAllowed] = useState<{ folders: string[]; sites: string[] } | null>(null);
  const [words, setWords] = useState("");
  const refresh = () => api.allowed().then(setAllowed, (reason) => onError(String(reason)));
  useEffect(() => void refresh(), []);
  const takeBack = async (work: Promise<void>) => {
    await work.catch((reason) => onError(String(reason)));
    await refresh();
  };
  if (!allowed) return null;
  const fit = (items: string[]) => items.filter((item) => holds(words, item));
  const [folders, sites] = [fit(allowed.folders), fit(allowed.sites)];
  const searching = words.trim() !== "";
  return (
    <section className="skills">
      <RowTools
        label={t.searchAllowed}
        words={words}
        onWords={setWords}
        search={allowed.folders.length + allowed.sites.length >= LONG}
      />
      {searching && folders.length + sites.length === 0 && <p className="hint">{t.nothingFound}</p>}
      {(folders.length > 0 || !searching) && (
        <Allowed
          title={t.trustedFolders}
          note={t.trustedFoldersNote}
          icon={<Folder />}
          items={folders}
          whole={searching}
          onRemove={(folder) => void takeBack(api.distrust(folder))}
        />
      )}
      {(sites.length > 0 || !searching) && (
        <Allowed
          title={t.readableSites}
          note={t.readableSitesNote}
          icon={<Online />}
          items={sites}
          whole={searching}
          onRemove={(site) => void takeBack(api.forgetSite(site))}
        />
      )}
    </section>
  );
}

function Allowed(props: {
  title: string;
  note: string;
  icon: ReactNode;
  items: string[];
  /** Otherwise a long list shows its beginning: the next one is not far. */
  whole: boolean;
  onRemove: (item: string) => void;
}) {
  const { title, note, icon, items, whole, onRemove } = props;
  const [all, setAll] = useState(false);
  const shown = whole || all || items.length <= LONG ? items : items.slice(0, LONG);
  return (
    <>
      <h3>{title}</h3>
      <p className="hint">{items.length === 0 ? t.none : note}</p>
      <ul className="rows">
        {shown.map((item) => {
          // A folder by its name first.
          const folder = /[\\/]/.test(item);
          return (
            <Row key={item} icon={icon} name={folder ? baseName(item) : item} about={folder ? item : ""}>
              <button className="quiet" aria-label={`${t.remove} ${item}`} onClick={() => onRemove(item)}>
                {t.remove}
              </button>
            </Row>
          );
        })}
      </ul>
      {items.length > LONG && !whole && (
        <button className="quiet more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? t.showLess : t.showMore(items.length - LONG)}
        </button>
      )}
    </>
  );
}
