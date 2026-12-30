import { t } from "./strings";

/** `value` is null for one that stays as it is. */
export type Secret = { name: string; value: string | null };

export const secretsOf = (secrets: Secret[]): Record<string, string | null> =>
  Object.fromEntries(
    secrets.filter(({ name }) => name.trim()).map(({ name, value }) => [name.trim(), value]),
  );

/** Names with values that Windows keeps, and that are never shown again. */
export function Secrets(props: {
  title: string;
  note: string;
  secrets: Secret[];
  /** What a name and a value look like. */
  example: [string, string];
  /** What the button says. */
  add?: string;
  onChange: (secrets: Secret[]) => void;
}) {
  const { title, note, secrets, example, add = t.addSecret, onChange } = props;
  const set = (index: number, next: Secret) =>
    onChange(secrets.map((item, at) => (at === index ? next : item)));
  return (
    <fieldset>
      <legend>{title}</legend>
      {secrets.map((item, index) => (
        <div key={index}>
          <input
            aria-label={t.secretName}
            placeholder={example[0]}
            value={item.name}
            spellCheck={false}
            onChange={(event) =>
              set(index, { name: event.target.value, value: item.value ?? "" })
            }
          />
          <input
            type="password"
            aria-label={t.secretValue}
            placeholder={item.value === null ? t.secretKept : example[1]}
            value={item.value ?? ""}
            autoComplete="off"
            onChange={(event) => set(index, { ...item, value: event.target.value })}
          />
          <button
            type="button"
            className="quiet"
            aria-label={`${t.remove} ${item.name}`}
            onClick={() => onChange(secrets.filter((_, at) => at !== index))}
          >
            {t.remove}
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...secrets, { name: "", value: "" }])}>
        {add}
      </button>
      <p className="hint">{note}</p>
    </fieldset>
  );
}
