/** Who gives models to an agent that works with several: the ones of the user, and how to add one. The agent tries a key and keeps it: Semper
 *  only hands it over. */
import { useState } from "react";
import { api, type Gift, type Login, type Provider } from "./api";
import { Back, Chevron, Plus } from "./icons";
import { learnLogins } from "./logins";
import { SellerMark } from "./Mark";
import { toAdd } from "./sellers";
import { t } from "./strings";

const about = ({ from, variable, models }: Provider) =>
  [t.modelsCount(models), from === "variable" && variable ? t.keyInVariable(variable) : from === "local" ? t.onThisComputer : null]
    .filter(Boolean)
    .join(" · ");

/** What is open in place of the page: one provider, the list of those to add, or one that the agent does not know. */
export type Seen = { id: string } | "add" | "other";

export function ProviderList(props: { providers: Provider[]; onOpen: (seen: Seen) => void }) {
  const { providers, onOpen } = props;
  const mine = providers.filter(({ from }) => from);
  return (
    <>
      <h3>{t.myProviders}</h3>
      {mine.length === 0 && <p className="hint">{t.noProvider}</p>}
      <ul className="rows">
        {mine.map((one) => {
          const inside = (
            <>
              <span className="sign">
                <SellerMark {...one} />
              </span>
              <span className="words">
                <strong>{one.name}</strong>
                <span className="hint">{about(one)}</span>
              </span>
            </>
          );
          return (
            <li key={one.id}>
              {one.fields.length > 0 || one.removable ? (
                <button className="quiet row opens" onClick={() => onOpen({ id: one.id })}>
                  {inside}
                  <Chevron />
                </button>
              ) : (
                <div className="row">{inside}</div>
              )}
            </li>
          );
        })}
      </ul>
      <button className="quiet adds" onClick={() => onOpen("add")}>
        <Plus />
        {t.addProvider}
      </button>
    </>
  );
}

export function ProviderPage(props: {
  agent: { id: string; name: string };
  known: NonNullable<Login["providers"]>;
  seen: Seen;
  onOpen: (seen: Seen | null) => void;
  /** What the agent offers may have changed. The note is what to know of it. */
  onChanged: (note: string | null) => void;
  onError: (problem: string | null) => void;
}) {
  const { agent, known, seen, onOpen, onChanged, onError } = props;
  const back = (to: Seen | null) => {
    onError(null);
    onOpen(to);
  };
  if (seen === "add") return <Choose known={known} onOpen={back} />;
  const one = seen === "other" ? null : known.providers.find(({ id }) => id === seen.id);
  if (one === undefined) return null;
  return (
    <Give
      key={one?.id ?? ""}
      agent={agent}
      one={one}
      fields={one ? one.fields : known.other}
      onBack={() => back(one?.from ? null : "add")}
      onDone={(note) => {
        onOpen(null);
        onChanged(note);
      }}
      onError={onError}
    />
  );
}

function Choose({ known, onOpen }: { known: NonNullable<Login["providers"]>; onOpen: (seen: Seen | null) => void }) {
  const [words, setWords] = useState("");
  const shown = toAdd(known.providers, words);
  return (
    <section className="skills agents">
      <BackTo name={t.addProvider} onBack={() => onOpen(null)} />
      <input
        autoFocus
        className="search"
        type="search"
        aria-label={t.searchProvider}
        placeholder={t.searchProvider}
        value={words}
        onChange={(event) => setWords(event.target.value)}
      />
      {known.other.length > 0 && (
        <div className="preference">
          <span>
            {t.otherProvider}
            <small>{t.otherProviderNote}</small>
          </span>
          <button onClick={() => onOpen("other")}>{t.connectAgent}</button>
        </div>
      )}
      <ul className="every">
        {shown.map(({ id, name }) => (
          <li key={id}>
            <button className="quiet" onClick={() => onOpen({ id })}>
              <strong>
                <SellerMark id={id} name={name} />
                {name}
              </strong>
            </button>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="hint">{t.nothingFound}</p>}
    </section>
  );
}

/** The way back, and where one is. */
export function BackTo({ name, onBack }: { name: string; onBack: () => void }) {
  return (
    <div className="back-to">
      <button className="quiet" title={t.backToList} aria-label={t.backToList} onClick={onBack}>
        <Back />
      </button>
      <h3>{name}</h3>
    </div>
  );
}

/** What a provider asks. Nothing of it stays here once it is given. */
function Give(props: {
  agent: { id: string; name: string };
  one: Provider | null;
  fields: Provider["fields"];
  onBack: () => void;
  onDone: (note: string | null) => void;
  onError: (problem: string | null) => void;
}) {
  const { agent, one, fields, onBack, onDone, onError } = props;
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  /** It can be kept all the same. */
  const [anyway, setAnyway] = useState(false);
  const [removing, setRemoving] = useState(false);
  const ready = fields.every(({ id, required }) => !required || values[id]?.trim());
  const attempt = async (work: () => Promise<void>) => {
    onError(null);
    setSaid(null);
    setBusy(true);
    try {
      await work();
    } catch (reason) {
      onError(t.agentProblem(String(reason)));
    }
    setBusy(false);
  };
  const give = (sure: boolean) =>
    attempt(async () => {
      const gift: Gift = { id: one?.id ?? null, values, anyway: sure };
      const [given, login] = await api.giveProvider(agent.id, gift);
      learnLogins({ [agent.id]: login });
      if (given.outcome === "kept") {
        // One without a key says why it is not checked too: there is nothing to know.
        const secret = fields.some(({ id, secret }) => secret && values[id]);
        return onDone(given.checked || !secret ? null : t.keyNotChecked(given.reason ?? ""));
      }
      const why = given.reason && given.outcome !== "refused" ? ` (${given.reason})` : "";
      setSaid((t.providerSaid[given.outcome] ?? given.outcome) + why);
      setAnyway(given.outcome === "unprotected" || (given.outcome === "refused" && !!one));
    });
  const remove = () =>
    attempt(async () => {
      learnLogins({ [agent.id]: await api.removeProvider(agent.id, one!.id) });
      onDone(null);
    });
  return (
    <form
      className="connector agent"
      onSubmit={(event) => {
        event.preventDefault();
        void give(false);
      }}
    >
      <BackTo name={one?.name ?? t.otherProvider} onBack={onBack} />
      {!one && <p className="hint">{t.otherProviderNote}</p>}
      {fields.map(({ id, name, secret, required }, index) => (
        <label key={id}>
          {t.providerFields[id] ?? name}
          {!required && <small> {t.optional}</small>}
          <input
            autoFocus={index === 0}
            type={secret ? "password" : "text"}
            autoComplete="off"
            spellCheck={false}
            placeholder={secret && one?.from ? t.secretKept : id === "address" ? "http://localhost:1234/v1" : undefined}
            value={values[id] ?? ""}
            onChange={(event) => {
              setValues({ ...values, [id]: event.target.value });
              setAnyway(false);
            }}
          />
          {id === "models" && <small>{t.providerModelsNote}</small>}
        </label>
      ))}
      {fields.some(({ secret }) => secret) && <p className="hint">{t.providerKeyNote(agent.name)}</p>}
      {(busy || said) && (
        <p className={said ? "notice failed" : "hint"} role={said ? "alert" : "status"}>
          {said ?? t.keyTried}
        </p>
      )}
      <div className="actions">
        {one?.removable && (
          <button
            type="button"
            className={removing ? "danger" : "quiet"}
            disabled={busy}
            onClick={() => (removing ? void remove() : setRemoving(true))}
          >
            {removing ? t.removeProvider : t.remove}
          </button>
        )}
        {anyway && (
          <button type="button" disabled={busy} onClick={() => void give(true)}>
            {t.keepAnyway}
          </button>
        )}
        <button className="primary" disabled={busy || !ready}>
          {one?.from ? t.save : t.connectAgent}
        </button>
      </div>
    </form>
  );
}
