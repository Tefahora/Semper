/** The page of an agent: where its models come from, how a conversation begins, and folded: the other settings, then how it is started. What is chosen is saved at once. */
import { openUrl } from "@tauri-apps/plugin-opener";
import { lazy, Suspense, type ToggleEvent, useEffect, useRef, useState } from "react";
import { type AgentDraft, type AgentSheet, api, type Setting } from "./api";
import { line, reach } from "./connect";
import { Back, Chevron, Copy, Dots, Pencil, Trash } from "./icons";
import { Line } from "./Line";
import { useLogins, whoIs } from "./logins";
import { Mark, ModelMark, SellerMark } from "./Mark";
import { OwnFile } from "./OwnFile";
import { ProviderList, ProviderPage, type Seen } from "./Providers";
import { modelOf, sellersIn, sellersOf } from "./sellers";
import { type Secret, Secrets, secretsOf } from "./Secrets";
import { Chooser, named } from "./Settings";
import { useSignIn } from "./SignIn";
import { agentBrand, baseName } from "./state";
import { t } from "./strings";
import { Switch } from "./Switch";
import type { Given } from "./Welcome";

const InstallTerminal = lazy(() => import("./InstallTerminal"));
/** How often the program is looked for while it is installed. */
const LOOK = 2000;
/** What most people choose, in this order. The rest is folded. */
const FIRST = ["model", "thought_level", "mode"];

type OnError = (problem: string | null) => void;

/** Whether it can work, in a word. */
export const stateOf = (sheet: AgentSheet, signedOut: boolean) =>
  !sheet.on ? t.agentOff : !sheet.found ? t.agentMissing : signedOut ? t.agentLogin.signed_out : t.agentReady;

export function AgentPage(props: {
  sheet: AgentSheet;
  settings: Setting[];
  /** False when it was refused: the page then says why. */
  onSave: (draft: AgentDraft) => Promise<boolean>;
  onSwitch: (on: boolean) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  /** To read the agent again. */
  onChanged: () => void;
  onClose: () => void;
  onError: OnError;
}) {
  const { sheet, settings, onSave, onSwitch, onDelete, onDuplicate, onChanged, onClose, onError } = props;
  const { id, name } = sheet;
  const login = useLogins()[id] ?? null;
  const [file, setFile] = useState<string | null>(null);
  const [seen, setSeen] = useState<Seen | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [open, setOpen] = useState({ more: false, launch: false });

  // An agent that was just asked for the account may have told what it offers too.
  useEffect(() => {
    if (login && settings.length === 0) onChanged();
  }, [login]);

  if (file) return <OwnFile agent={id} path={file} onClose={() => setFile(null)} onError={onError} />;
  if (seen && login?.providers) {
    return (
      <ProviderPage
        agent={sheet}
        known={login.providers}
        seen={seen}
        onOpen={setSeen}
        onChanged={(said) => {
          setNote(said);
          onChanged();
        }}
        onError={onError}
      />
    );
  }

  const save = (change: Partial<AgentDraft>) =>
    onSave({
      name,
      program: sheet.program,
      args: sheet.args,
      start: sheet.start,
      variables: Object.fromEntries(sheet.variables.map((variable) => [variable, null])),
      ...change,
    });
  const choose = (setting: string, value: string) => {
    const { [setting]: _, ...rest } = sheet.start;
    return save({ start: value ? { ...rest, [setting]: value } : rest });
  };
  const first = FIRST.flatMap((category) => settings.find((setting) => setting.category === category) ?? []);
  const rest = settings.filter((setting) => !first.includes(setting));
  const fold = (part: keyof typeof open) => (event: ToggleEvent<HTMLDetailsElement>) => {
    const { open: now } = event.currentTarget;
    setOpen((all) => ({ ...all, [part]: now }));
  };
  /** Without a provider there is nothing to choose yet, and the page already says what to do. */
  const waits = first.length === 0 && !!login?.providers && !login.providers.providers.some(({ from }) => from);
  const choice = (setting: Setting) => (
    <Choice key={setting.id} sheet={sheet} setting={setting} onChoose={(value) => choose(setting.id, value)} />
  );
  return (
    <section className="skills agents agent-page">
      <Head
        sheet={sheet}
        state={stateOf(sheet, login?.state === "signed_out")}
        onRename={(next) => void save({ name: next })}
        onSwitch={onSwitch}
        onDelete={onDelete}
        onDuplicate={onDuplicate}
        onClose={onClose}
      />
      {!sheet.found && <Install sheet={sheet} onFound={onChanged} onError={onError} />}
      {sheet.found && sheet.on && <Access sheet={sheet} settings={settings} onOpen={setSeen} onError={onError} />}
      {note && (
        <p className="hint" role="status">
          {note}
        </p>
      )}

      {!waits && <h3>{t.agentStart}</h3>}
      {!waits && first.length === 0 && <p className="hint">{t.agentStartUnknown}</p>}
      {first.map(choice)}

      {rest.length + sheet.own_files.length > 0 && (
        <details className="fold" open={open.more} onToggle={fold("more")}>
          <summary>
            <Chevron />
            {t.moreSettings}
          </summary>
          {rest.map(choice)}
          {sheet.own_files.map((path) => (
            <Line key={path} label={path.endsWith(".md") ? t.ownFiles.rules : t.ownFiles.settings} note={baseName(path)}>
              <button onClick={() => setFile(path)}>{t.edit}</button>
            </Line>
          ))}
          {sheet.own_files.length > 0 && <p className="hint">{t.ownSettingsNote}</p>}
        </details>
      )}
      <details className="fold" open={open.launch} onToggle={fold("launch")}>
        <summary>
          <Chevron />
          {t.agentLaunch}
        </summary>
        <Launch key={JSON.stringify([sheet.program, sheet.args, sheet.variables])} sheet={sheet} onSave={save} />
      </details>
    </section>
  );
}

function Choice(props: { sheet: AgentSheet; setting: Setting; onChoose: (value: string) => Promise<boolean> }) {
  const { sheet, onChoose } = props;
  const setting = named(props.setting);
  const mode = setting.category === "mode";
  const label = t.settingName[setting.category ?? ""] ?? setting.label;
  const usual = { value: "", label: mode ? t.startUsual : t.startSame, description: null };
  const models = setting.category === "model" ? setting.options.map(modelOf) : [];
  const markOf = (value: string) => {
    const model = models.find((one) => one.value === value);
    return model && <ModelMark model={model} agent={agentBrand(sheet)} several={sellersIn(models).length > 0} />;
  };
  return (
    <Line label={label} note={mode ? t.modeNote : (setting.description ?? undefined)}>
      <Chooser
        name={setting.id}
        label={label}
        current={sheet.start[setting.id] ?? ""}
        options={[usual, ...setting.options]}
        onChange={onChoose}
        mark={markOf}
      />
    </Line>
  );
}

/** Its name and its state. What is rarely done is behind the button at the end. */
function Head(props: {
  sheet: AgentSheet;
  state: string;
  onRename: (name: string) => void;
  onSwitch: (on: boolean) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onClose: () => void;
}) {
  const { sheet, state, onRename, onSwitch, onDelete, onDuplicate, onClose } = props;
  const [name, setName] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const then = (act: () => void) => () => {
    menu.current?.hidePopover();
    act();
  };
  const rename = () => {
    const next = name?.trim();
    setName(null);
    if (next && next !== sheet.name) onRename(next);
  };
  return (
    <div className="back-to">
      <button className="quiet" title={t.backToList} aria-label={t.backToList} onClick={onClose}>
        <Back />
      </button>
      <Mark brand={agentBrand(sheet)} />
      {name === null ? (
        <h3>{sheet.name}</h3>
      ) : (
        <input
          autoFocus
          aria-label={t.agentName}
          value={name}
          maxLength={40}
          spellCheck={false}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => setName(event.target.value)}
          onBlur={rename}
          onKeyDown={(event) => {
            if (event.key === "Enter") rename();
            if (event.key !== "Escape") return;
            // It closes only this.
            event.preventDefault();
            setName(null);
          }}
        />
      )}
      <span className={sheet.on && !sheet.found ? "hint failed" : "hint"}>{state}</span>
      <button className="quiet" title={t.actions} aria-label={t.actions} popoverTarget="agent-menu">
        <Dots />
      </button>
      <Switch label={sheet.name} on={sheet.on} onChange={onSwitch} />
      <div
        className="menu actions-menu to-left"
        id="agent-menu"
        popover="auto"
        ref={menu}
        onToggle={(event) => event.newState === "closed" && setDeleting(false)}
      >
        <button onClick={then(() => setName(sheet.name))}>
          <Pencil />
          {t.rename}
        </button>
        <button title={t.otherAccountNote} onClick={then(onDuplicate)}>
          <Copy />
          {t.otherAccount}
        </button>
        <hr />
        <button className="deletes" onClick={() => (deleting ? then(onDelete)() : setDeleting(true))}>
          <Trash />
          {deleting ? t.deleteSkillConfirm : t.deleteSkill}
        </button>
      </div>
    </div>
  );
}

/** What gives it its models: its providers when it works with several, the account of the user otherwise. */
function Access(props: { sheet: AgentSheet; settings: Setting[]; onOpen: (seen: Seen) => void; onError: OnError }) {
  const { sheet, settings, onOpen, onError } = props;
  const { login, said, ways, below, leave, busy } = useSignIn(sheet.id, onError);
  const [leaving, setLeaving] = useState(false);
  if (login?.providers) return <ProviderList providers={login.providers.providers} onOpen={onOpen} />;
  const sellers = sellersOf(settings);
  const several = sellers.length > 0;
  // It says nothing of an account, and there is nothing to do.
  const silent = login?.state === "unknown" && login.ways.length === 0;
  if (silent && !several) return null;
  // Nothing to click would add one.
  const adds = several && !!login && login.state !== "not_needed" && login.ways.length > 0;
  return (
    <>
      <h3>{several ? t.myProviders : t.myAccount}</h3>
      {several && (
        <ul className="rows">
          {sellers.map(({ id, name, models }) => (
            <li key={id}>
              <div className="row">
                <span className="sign">
                  <SellerMark id={id} name={name} />
                </span>
                <span className="words">
                  <strong>{name}</strong>
                  <span className="hint">{t.modelsCount(models)}</span>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {!silent && !(several && login?.state === "not_needed") && (
        <Line
          label={adds && !busy && login.state !== "signed_out" ? t.addProvider : said}
          note={adds ? t.addProviderThere(sheet.name) : login ? whoIs(login) : ""}
        >
          <span className="ways-in">
            {ways}
            {login?.state === "signed_in" && login.leaves && !busy && (
              <button
                type="button"
                className={leaving ? "danger" : "quiet"}
                title={t.signOutNote}
                onClick={() => {
                  if (leaving) void leave();
                  setLeaving(!leaving);
                }}
              >
                {leaving ? t.signOutEverywhere : t.signOut}
              </button>
            )}
          </span>
        </Line>
      )}
      {below}
    </>
  );
}

/** The command as it is written in its field: with its arguments, unless SEMPER decides of them. */
export const written = ({ program, usual, args }: AgentSheet) =>
  args ? line({ type: "program", command: program ?? usual, args }) : (program ?? "");

/** What the field says, as it is saved. */
export function commandOf(sheet: AgentSheet, text: string): Pick<AgentDraft, "program" | "args"> {
  if (!sheet.args) return { program: text.trim() || null, args: null };
  const to = reach(text);
  const [command, args] = to.type === "program" ? [to.command, to.args] : [to.url, []];
  return { program: command === sheet.usual ? null : command, args };
}

/** How it is started. Half a command starts nothing: this alone waits for a button, that shows once something changed. */
function Launch(props: { sheet: AgentSheet; onSave: (change: Partial<AgentDraft>) => Promise<boolean> }) {
  const { sheet, onSave } = props;
  const [program, setProgram] = useState(written(sheet));
  const [variables, setVariables] = useState<Secret[]>(sheet.variables.map((name) => ({ name, value: null })));
  const [busy, setBusy] = useState(false);
  const changed =
    program !== written(sheet) ||
    variables.length !== sheet.variables.length ||
    variables.some(({ name, value }, at) => value !== null || name !== sheet.variables[at]);
  return (
    <form
      className="connector"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        const saved = await onSave({ ...commandOf(sheet, program), variables: secretsOf(variables) });
        // Windows has them: they do not stay on the page.
        if (saved) setVariables((all) => all.map(({ name }) => ({ name, value: null })));
        setBusy(false);
      }}
    >
      <Command sheet={sheet} program={program} onProgram={setProgram} variables={variables} onVariables={setVariables} />
      {changed && (
        <div className="actions">
          <button className="primary" disabled={busy || (!sheet.usual && !program.trim())}>
            {t.save}
          </button>
        </div>
      )}
    </form>
  );
}

export function Command(props: {
  sheet: AgentSheet;
  program: string;
  onProgram: (program: string) => void;
  variables: Secret[];
  onVariables: (variables: Secret[]) => void;
}) {
  const { sheet, program, onProgram, variables, onVariables } = props;
  return (
    <>
      <label>
        {sheet.args ? t.agentCommand : t.agentProgram}
        <input
          value={program}
          placeholder={sheet.args ? "my-agent acp" : sheet.usual}
          spellCheck={false}
          onChange={(event) => onProgram(event.target.value)}
        />
      </label>
      <p className="hint">{sheet.args ? t.agentCommandNote : t.agentProgramNote}</p>
      <Secrets
        title={t.connectorVariables}
        note={t.agentVariablesNote}
        secrets={variables}
        example={["API_KEY", t.secretValue]}
        add={t.addVariable}
        onChange={onVariables}
      />
    </>
  );
}

function Install(props: { sheet: AgentSheet; onFound: () => void; onError: (problem: string) => void }) {
  const { sheet, onFound, onError } = props;
  const { id, base, install, site } = sheet;
  const [copied, setCopied] = useState(false);
  const [given, setGiven] = useState<Given | null>(null);
  useEffect(() => {
    if (!given) return;
    const look = () =>
      void api.agents().then(({ agents, offered }) => {
        const now = agents.find((agent) => agent.id === id) ?? offered.find((agent) => agent.id === base);
        if (now?.found) onFound();
      }, console.warn);
    const timer = setInterval(look, LOOK);
    return () => clearInterval(timer);
  }, [given]);
  return (
    <div className="install">
      <p>{t.agentInstall}</p>
      {install && (
        <div>
          <code>{install}</code>
          <button type="button" disabled={!!given} onClick={() => setGiven({ text: install })}>
            {t.install}
          </button>
          <button
            type="button"
            className="quiet"
            onClick={() => void navigator.clipboard.writeText(install).then(() => setCopied(true))}
          >
            {copied ? t.copied : t.copy}
          </button>
        </div>
      )}
      {site && (
        <button type="button" className="quiet" onClick={() => void openUrl(site)}>
          {t.agentSite}
        </button>
      )}
      {given && (
        <Suspense>
          <InstallTerminal given={given} onError={onError} />
        </Suspense>
      )}
    </div>
  );
}
