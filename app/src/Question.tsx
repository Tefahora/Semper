import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useRef, useState } from "react";
import type { Answers, Field, Question as Asked } from "./api";
import { Ask, Back } from "./icons";
import { forgetKept, useKept } from "./kept";
import { steps } from "./steps";
import { t } from "./strings";

export function Question(props: {
  question: Asked;
  /** The conversation where it is asked. */
  within: number;
  /** False if it failed. */
  onReply: (answers: Answers | null) => Promise<boolean>;
}) {
  const { question, within, onReply } = props;
  const kept = `${within} ${JSON.stringify(question)}`;
  const [answers, setAnswers] = useKept<Answers>(kept, usual(question.fields));
  const [step, setStep] = useKept(`${kept} step`, 0);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const all = steps(question.fields);
  const fields = all[step]!;
  const last = step === all.length - 1;
  const missing = (last ? question.fields : fields).some(
    (field) => (field.required && !(field.id in answers)) || !counts(field, answers[field.id]),
  );
  const box = useRef<HTMLDivElement>(null);
  const before = useRef(step);
  useEffect(() => {
    if (before.current === step) return;
    before.current = step;
    box.current?.scrollTo({ top: 0 });
    // The next question is read, and its answers are one key away.
    box.current?.focus({ preventScroll: true });
  }, [step]);

  const set = (id: string, value: Answers[string] | undefined) => {
    const { [id]: _, ...rest } = answers;
    setAnswers(value === undefined ? rest : { ...rest, [id]: value });
  };
  const reply = (value: Answers | null) => {
    setSent(true);
    // It goes away with the answer, unless that failed.
    void onReply(value).then((done) => {
      setSent(false);
      if (!done) return;
      forgetKept(kept);
      forgetKept(`${kept} step`);
    });
  };

  const { page } = question;
  if (page) {
    return (
      <section className="decision" aria-label={t.questionTitle}>
        <header>
          <Ask />
          <h2>{t.questionTitle}</h2>
        </header>
        <div className="request">
          <p role="alert">{question.message}</p>
          <code>{page}</code>
          {problem && <p role="alert">{problem}</p>}
        </div>
        <footer>
          <button className="primary" disabled={sent} onClick={() => void openUrl(page).then(() => reply({}), (reason) => setProblem(String(reason)))}>
            {t.openPage}
          </button>
          <button disabled={sent} onClick={() => reply(null)}>
            {t.skip}
          </button>
        </footer>
      </section>
    );
  }

  return (
    <form
      className="decision"
      aria-label={t.questionTitle}
      onSubmit={(event) => {
        event.preventDefault();
        if (last) reply(answers);
        else setStep(step + 1);
      }}
    >
      <header>
        <Ask />
        <h2>{t.questionTitle}</h2>
        {all.length > 1 && <span>{t.questionStep(step + 1, all.length)}</span>}
      </header>
      <div ref={box} className="request" tabIndex={-1}>
        <p role="alert">{question.message}</p>
        {fields.map((field) => (
          <FieldInput
            key={field.id}
            field={field}
            value={answers[field.id]}
            onChange={(value) => set(field.id, value)}
            onPick={last ? undefined : () => setStep(step + 1)}
          />
        ))}
      </div>
      <footer>
        {step > 0 && (
          <button type="button" className="quiet" aria-label={t.questionBack} title={t.questionBack} onClick={() => setStep(step - 1)}>
            <Back />
          </button>
        )}
        <button className="primary" disabled={sent || missing || (last && question.fields.length > 0 && Object.keys(answers).length === 0)}>
          {last ? t.reply : t.questionNext}
        </button>
        <button type="button" disabled={sent} onClick={() => reply(null)}>
          {t.skip}
        </button>
      </footer>
    </form>
  );
}

/** What the agent would answer. */
const usual = (fields: Field[]): Answers =>
  Object.fromEntries(fields.flatMap(({ id, kind, required, default: value }) => {
      // A box that is not ticked says no.
      const first = value ?? (kind === "boolean" && required ? false : null);
      return first === null ? [] : [[id, first]];
    }),
  );

/** Whether as many are chosen as the agent wants. */
function counts({ kind, least, most }: Field, value: Answers[string] | undefined): boolean {
  if (kind !== "many" || !Array.isArray(value)) return true;
  return value.length >= (least ?? 0) && value.length <= (most ?? Infinity);
}

const TYPES: Record<string, string> = { email: "email", uri: "url", date: "date", "date-time": "datetime-local" };

/** The time of this computer, and the one that everyone reads. */
const localTime = (text: string) => {
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

function FieldInput(props: {
  field: Field;
  value: Answers[string] | undefined;
  onChange: (value: Answers[string] | undefined) => void;
  /** One was chosen with the mouse. The arrows of the keyboard choose each one they pass. */
  onPick?: () => void;
}) {
  const { field, value, onChange, onPick } = props;
  if (field.kind === "text" || field.kind === "number") {
    return (
      <label className="field">
        {field.label ?? field.description}
        <input
          type={field.kind === "number" ? "number" : (TYPES[field.format ?? ""] ?? "text")}
          step={field.kind === "number" ? (field.whole ? 1 : "any") : undefined}
          min={field.kind === "number" ? (field.least ?? undefined) : undefined}
          max={field.kind === "number" ? (field.most ?? undefined) : undefined}
          minLength={field.kind === "text" ? (field.least ?? undefined) : undefined}
          maxLength={field.kind === "text" ? (field.most ?? undefined) : undefined}
          pattern={field.pattern ? `.*(?:${field.pattern}).*` : undefined}
          defaultValue={
            typeof value === "string" && field.format === "date-time"
              ? localTime(value)
              : typeof value === "string" || typeof value === "number"
                ? value
                : undefined
          }
          placeholder={field.label ? (field.description ?? "") : ""}
          onChange={({ target }) => {
            const number = Number.isNaN(target.valueAsNumber) ? undefined : target.valueAsNumber;
            const text = target.value.trim();
            const at = field.format === "date-time" && text ? new Date(text).toISOString() : text;
            onChange(field.kind === "number" ? number : at || undefined);
          }}
        />
      </label>
    );
  }
  if (field.kind === "boolean") {
    return (
      <label className="option">
        <input
          type="checkbox"
          checked={value === true}
          onChange={(event) => onChange(event.target.checked)}
        />
        <strong>{field.label ?? field.id}</strong>
        {field.description && <span>{field.description}</span>}
      </label>
    );
  }
  const many = field.kind === "many";
  const picked = Array.isArray(value) ? value : [];
  return (
    <fieldset className="field">
      <legend>{field.description ?? field.label}</legend>
      {many && (field.least || field.most) ? <small>{t.howMany(field.least ?? 0, field.most ?? null)}</small> : null}
      {field.options.map((option) => (
        <label className="option" key={option.value}>
          <input
            type={many ? "checkbox" : "radio"}
            name={field.id}
            onClick={(event) => !many && event.detail > 0 && onPick?.()}
            checked={many ? picked.includes(option.value) : value === option.value}
            onChange={() => {
              if (!many) return onChange(option.value);
              const next = picked.includes(option.value)
                ? picked.filter((item) => item !== option.value)
                : [...picked, option.value];
              onChange(next.length > 0 ? next : undefined);
            }}
          />
          <strong>{option.label}</strong>
          {option.description && <span>{option.description}</span>}
        </label>
      ))}
    </fieldset>
  );
}
