import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useRef, useState } from "react";
import { api, type Offer, type Way } from "./api";
import { Outside } from "./icons";
import { t } from "./strings";

/** Where it runs. */
const PLACES = ["all", "online", "local"] as const;
type Place = (typeof PLACES)[number];

/** Its place is kept. */
const NONE = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/** The way to reach it that fits what the user wants. */
const wayOf = (offer: Offer, place: Place): Way | null =>
  place === "all" ? (offer.online ?? offer.local) : offer[place];

/** The servers that are published. Choosing one only fills the form. */
export function Offers(props: {
  /** It stays as it was behind the form. */
  hidden: boolean;
  words: string;
  /** What the user has, as `line` writes it. */
  has: (way: Way) => boolean;
  onChoose: (offer: Offer, way: Way) => void;
}) {
  const { hidden, words, has, onChoose } = props;
  const [place, setPlace] = useState<Place>("all");
  const [own, setOwn] = useState(false);
  const [found, setFound] = useState<Offer[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const [faces, setFaces] = useState<Record<string, string>>({});
  /** Only the last question counts. */
  const asked = useRef(0);

  const ask = async (after: string | null) => {
    const mine = ++asked.current;
    setBusy(true);
    setProblem(null);
    try {
      const page = await api.offers(words, after);
      if (mine !== asked.current) return;
      setFound((before) => (after ? [...before, ...page.items] : page.items));
      setNext(page.next);
      const pictures = page.items.flatMap(({ picture }) => picture ?? []);
      // A name is enough without them.
      void api.faces(pictures).then((came) => setFaces((before) => ({ ...before, ...came })), () => {});
    } catch (reason) {
      if (mine === asked.current) setProblem(t.connectorProblem(String(reason)));
    }
    if (mine === asked.current) setBusy(false);
  };
  useEffect(() => {
    setBusy(true);
    // Not for each letter.
    const wait = setTimeout(() => void ask(null), words ? 400 : 0);
    return () => {
      clearTimeout(wait);
      asked.current++;
    };
  }, [words]);

  const shown = found.flatMap((offer) => {
    const way = wayOf(offer, place);
    return way && (!own || offer.own) ? [{ offer, way }] : [];
  });
  return (
    <section className="offers" hidden={hidden}>
      <h3>{t.offersTitle}</h3>
      <p className="hint">{t.offersNote}</p>
      <div className="filters">
        <div className="choice" role="group" aria-label={t.offersPlace}>
          {PLACES.map((one) => (
            <button key={one} aria-pressed={one === place} onClick={() => setPlace(one)}>
              {t.offersPlaces[one]}
            </button>
          ))}
        </div>
        <label title={t.offersOwnHint}>
          <input type="checkbox" checked={own} onChange={(event) => setOwn(event.target.checked)} />
          {t.offersOwn}
        </label>
      </div>
      {problem && <p className="notice failed">{problem}</p>}
      <ul aria-busy={busy}>
        {shown.map(({ offer, way }) => (
          <li key={`${offer.by} ${offer.title} ${offer.page}`}>
            <div className="offer">
              <img src={faces[offer.picture ?? ""] ?? NONE} alt="" />
              <div>
                <strong>{offer.title}</strong>
                <span className="hint">{offer.about}</span>
                <small>
                  {offer.by}
                  {offer.stars > 0 && `, ${t.stars(offer.stars)}`}
                </small>
              </div>
            </div>
            <button
              className="quiet apart"
              title={t.offerPage}
              aria-label={`${t.offerPage} ${offer.title}`}
              onClick={() => void openUrl(offer.page)}
            >
              <Outside />
            </button>
            {has(way) ? (
              <span className="hint">{t.offerAdded}</span>
            ) : (
              <button aria-label={`${t.acceptSkill} ${offer.title}`} onClick={() => onChoose(offer, way)}>
                {t.acceptSkill}
              </button>
            )}
          </li>
        ))}
      </ul>
      <div role="status">
        {busy && <p className="hint">{t.loading}</p>}
        {!busy && !problem && shown.length === 0 && <p className="hint">{t.offersNone}</p>}
      </div>
      {next && !busy && (
        <div className="actions">
          <button onClick={() => void ask(next)}>{t.offersMore}</button>
        </div>
      )}
    </section>
  );
}
