import { useRef } from "react";
import type { Choice, ChildDraft, Conversation, Draft, Permission } from "./api";
import { asked, toolOf } from "./asking";
import { OpenChild } from "./Child";
import { SendLetter } from "./Letter";
import { Diff } from "./Diff";
import { Folded } from "./Folded";
import { Permit } from "./icons";
import { Keep } from "./Keep";
import { Markdown } from "./Markdown";
import { useOtherFolders } from "./Folders";
import { shortcut } from "./shortcuts";
import { baseName, relative, shown, type State } from "./state";
import { t } from "./strings";

/** Before that, in milliseconds, nobody has read what is asked. */
const TO_SEE = 400;

/** A shorter one could be in the title by chance. */
const TELLING = 8;
/** On one line up to there. */
const WIDE = 60;
const exactly = (value: unknown) => {
  const line = JSON.stringify(value);
  return line.length > WIDE ? JSON.stringify(value, null, 2) : line;
};

/** Exactly what the agent asked for, whatever its tools are called. `said`: what the card already shows. */
function Input({ input, said }: { input: unknown; said: string[] }) {
  if (input === null || typeof input !== "object") return null;
  const shown = (value: unknown) =>
    typeof value === "string" && said.some((text) => text === value || (value.length >= TELLING && text.includes(value)));
  const parts = Object.entries(input).filter(([, value]) => !shown(value));
  if (parts.length === 0) return null;
  return (
    <dl className="input">
      {parts.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>
            <Folded>
              {typeof value === "string" ? <p>{value}</p> : <p className="exact">{exactly(value)}</p>}
            </Folded>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Why, in the words of the agent, when its tool has a place for them. */
function reason(input: unknown): string | null {
  const words = input && typeof input === "object" && "description" in input ? input.description : null;
  return typeof words === "string" && words.trim() ? words : null;
}

export function Decision(props: {
  permissions: Permission[];
  folder: string;
  project: string;
  conversation: Conversation;
  state: State;
  /** Missing in a question apart: the agent has none of the tools of SEMPER there, and the shortcuts are for the conversation. */
  onKeep?: (permission: number, note: Draft) => void;
  onOpenChild?: (permission: number, draft: ChildDraft, settings: Record<string, string>) => Promise<unknown>;
  onSendLetter?: (permission: number, to: number, message: string) => Promise<unknown>;
  onAnswer: (permission: number, choice: string) => void;
}) {
  const { permissions, folder, project } = props;
  const others = useOtherFolders();
  const permission = permissions[0];
  // The next one takes the same place: the second click of a double click is not an answer to it.
  const since = useRef({ id: permission?.id, at: performance.now() });
  if (since.current.id !== permission?.id) since.current = { id: permission?.id, at: performance.now() };
  if (!permission) return null;
  const isSeen = () => performance.now() - since.current.at > TO_SEE;
  const onKeep = (id: number, note: Draft) => isSeen() && props.onKeep?.(id, note);
  const onAnswer: typeof props.onAnswer = (...answer) => isSeen() && props.onAnswer(...answer);
  const { note, child, letter } = permission;
  if (child) {
    return (
      <OpenChild
        key={permission.id}
        permission={{ ...permission, child }}
        more={permissions.length - 1}
        conversation={props.conversation}
        state={props.state}
        onOpen={(draft, settings) => props.onOpenChild?.(permission.id, draft, settings) ?? Promise.resolve()}
        onRefuse={() => onAnswer(permission.id, "no")}
      />
    );
  }
  if (letter) {
    return (
      <SendLetter
        key={permission.id}
        permission={{ ...permission, letter }}
        more={permissions.length - 1}
        conversation={props.conversation}
        state={props.state}
        onSend={(to, message) => props.onSendLetter?.(permission.id, to, message) ?? Promise.resolve()}
        onRefuse={() => onAnswer(permission.id, "no")}
      />
    );
  }
  if (note) {
    return (
      <Keep
        key={permission.id}
        permission={{ ...permission, note }}
        more={permissions.length - 1}
        project={project}
        onKeep={(kept) => onKeep(permission.id, kept)}
        onRefuse={() => onAnswer(permission.id, "no")}
      />
    );
  }

  const button = (choice: Choice) => {
    const site = permission.site && { allow_once: t.siteOnce, allow_always: t.siteAlways }[choice.kind as string];
    const label = { allow_once: t.allow, reject_once: t.reject }[choice.kind as string];
    const style = { allow_once: "primary", allow_always: "quiet" }[choice.kind as string];
    const answer = ({ allow_once: "allow", reject_once: "reject" } as const)[choice.kind as string];
    return (
      <button
        key={choice.id}
        className={style}
        title={[choice.label, answer && props.onKeep && shortcut(answer)].filter(Boolean).join("\n")}
        data-answer={answer}
        onClick={() => onAnswer(permission.id, choice.id)}
      >
        {site ? site : (label ?? choice.label)}
      </button>
    );
  };
  const lasting = (choice: Choice) => choice.kind.endsWith("_always");

  const { title, input, diffs, plan, site } = permission;
  const question = asked(permission);
  const why = reason(input);
  const tool = toolOf(permission);
  return (
    <section key={permission.id} className="decision" aria-label={question} role="alert">
      <header>
        <Permit />
        <strong>{question}</strong>
        {tool?.server && <span title={title}>{tool.server}</span>}
        {permissions.length > 1 && <span>{t.permissionMore(permissions.length - 1)}</span>}
      </header>
      <div className="request">
        {permission.agent && <p className="hint">{t.permissionFrom(permission.agent)}</p>}
        {site && <p>{t.siteNote[site.access]}</p>}
        {why && !plan && <p className="why">{why}</p>}
        {diffs.map((diff, index) => {
          const path = shown(relative(diff.path, folder), others);
          return (
            <div key={index}>
              {(diffs.length > 1 || path !== baseName(diff.path)) && (
                <p className="path" title={diff.path}>
                  {path}
                  {diff.old === null && ` (${t.newFile})`}
                </p>
              )}
              <Folded>
                <Diff diff={diff} />
              </Folded>
            </div>
          );
        })}
        {plan && <Markdown text={plan} />}
        {diffs.length === 0 && !plan && !site && (
          <>
            {!tool && (
              <Folded>
                <p className="title">{title}</p>
              </Folded>
            )}
            <Input input={input} said={[title, why ?? ""]} />
          </>
        )}
      </div>
      <footer>
        {permission.choices.filter((choice) => !lasting(choice)).map(button)}
        <div className="lasting">{permission.choices.filter(lasting).map(button)}</div>
      </footer>
    </section>
  );
}
