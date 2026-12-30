import { Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Agent, Setting } from "./api";
import { Back, Chevron, Plus } from "./icons";
import { type Brand, brandOf, brandOfSeller, makerOf } from "./brands";
import { Mark, ModelMark, SellerMark } from "./Mark";
import { byMaker, type Model, modelOf, search as find, sellersIn } from "./sellers";
import { choseModel, type Recent } from "./recent";
import { agentBrand } from "./state";
import { t } from "./strings";

/** From this many options, they can be searched. */
const MANY = 15;
/** With one seller and no more models than this, all are seen at once: the last ones would only be there twice. */
const FEW = 8;
/** How many of the last models are shown. */
const LAST = 3;

/** Who makes a choice, shown before its name. */
type MarkOf = (value: string) => ReactNode;
/** False, at once or later: it was refused. */
type OnSet = (setting: string, value: string) => unknown;

/**
 * The settings the agent offers. The mode has its button. All that
 * says who works is behind another one.
 */
export function Settings(props: {
  settings: Setting[];
  brand: Brand | null;
  onSet: OnSet;
  /** Before the model. */
  agent?: ReactNode;
  /** The agent, where another one is not chosen in the line itself. */
  own?: Own;
  /** The last models that served, the latest first. */
  recent: Recent;
  /** After them, on the same side. */
  children?: ReactNode;
}) {
  const { brand, onSet, agent, own, recent, children } = props;
  const settings = props.settings.map(named);
  const mode = settings.find(({ category }) => category === "mode");
  return (
    <>
      {/* Not before the agent told the one it begins in. */}
      {mode?.value && <Picker name="mode" settings={[mode]} onSet={onSet} />}
      <span className="how">
        {agent ?? (own && <Driver own={own} brand={brand} />)}
        <Who settings={settings.filter((item) => item !== mode)} brand={brand} onSet={onSet} recent={recent} />
        {children}
      </span>
    </>
  );
}

/** On or off, in the language of the user: the agent gives no name. */
export const named = (setting: Setting): Setting =>
  setting.switch
    ? { ...setting, options: setting.options.map((option) => ({ ...option, label: option.value === "true" ? t.on : t.off })) }
    : setting;

interface Own {
  name: string;
  /** None when no other agent can take the conversation. */
  onSwitch?: (() => void) | undefined;
  /** It works: another one cannot take its place now. */
  busy?: boolean;
}

/** The model, its effort and who sells it on the button. In the menu, the models, then a line for each other thing that can be chosen. */
export function Who(props: {
  settings: Setting[];
  brand: Brand | null;
  onSet: OnSet;
  recent: Recent;
}) {
  const { settings, brand, recent } = props;
  const { current, choose } = useChosen(settings, props.onSet);
  const [open, setOpen] = useState(false);
  /** What is open in the menu, the last one on the screen. */
  const [path, setPath] = useState<string[]>([]);
  const find = (category: string) => settings.find((item) => item.category === category);
  const [model, effort] = [find("model"), find("thought_level")];
  const others = settings.filter((item) => item !== model && item !== effort);
  if (settings.length === 0) return null;
  const said = (setting: Setting) => shortName(current(setting)?.label ?? setting.value);

  const models = (model?.options ?? []).map(modelOf);
  const sellers = sellersIn(models);
  const value = model && (current(model)?.value ?? model.value);
  const chosen = models.find((item) => item.value === value);
  // One that the agent does not offer any more still has its name.
  const modelName = chosen?.name ?? value ?? "";
  const seller = sellers.length > 1 ? (chosen?.seller ?? null) : null;
  // The model has no logo of its own when it would be the one of its seller again.
  const again = !!chosen?.seller && !madeByAnother(chosen);
  const label = [
    seller && t.withValue(t.provider, seller.name),
    model && t.withValue(model.label, modelName),
    effort && t.withValue(effort.label, said(effort)),
  ]
    .filter(Boolean)
    .join("\n");

  const go = (page: string) => setPath([...path, page]);
  const back = () => setPath(path.slice(0, -1));
  const page = path.at(-1);
  // A menu of one line would only be a step more.
  const alone = !model && settings.length === 1;
  const seen = alone ? settings[0] : settings.find(({ id }) => id === page);
  const shop = sellers.find(({ id }) => page === `seller ${id}`);
  const pick = (setting: Setting, next: string) => {
    setOpen(false);
    choose(setting, next);
  };
  const lineOf = (setting: Setting) => (
    <ChoiceOf key={setting.id} setting={setting} said={said(setting)} effort={setting === effort} onOpen={go} onSet={choose} />
  );
  const title = alone ? null : seen?.label ?? shop?.name ?? (page === "more" ? t.moreSettings : null);
  // Beside others, one line for all that is rarely changed.
  const rest = others.length > 1 && model ? (
    <button type="button" role="menuitem" className="choice-of" onClick={() => go("more")}>
      {t.moreSettings}
      <span />
      <Chevron />
    </button>
  ) : (
    others.map(lineOf)
  );
  return (
    <Drop
      name="who"
      label={label || settings[0]!.label}
      open={open}
      onOpen={(next) => {
        setPath([]);
        setOpen(next);
      }}
      onBack={title ? back : undefined}
      page={page ?? null}
      face={
        <>
          {chosen && !again && <ModelMark model={chosen} agent={brand} several={sellers.length > 0} />}
          <span>{model ? shortName(modelName.split("/").at(-1)!) : said(settings[0]!)}</span>
          {effort && (model || effort !== settings[0]) && <small>{said(effort)}</small>}
          {seller && (
            <span className="seller">
              <SellerMark {...seller} />
              <span>{t.sellerOf(seller.name)}</span>
            </span>
          )}
          <Chevron />
        </>
      }
    >
      {title && (
        <button type="button" className="back" onClick={back}>
          <Back />
          {title}
        </button>
      )}
      {seen ? (
        <Options settings={[seen]} untitled current={current} onChoose={(setting, next) => pick(setting, next)} />
      ) : page === "more" ? (
        others.map(lineOf)
      ) : (
        <>
          {model && (
            <Models
              key={shop?.id ?? ""}
              models={shop ? models.filter((item) => item.seller?.id === shop.id) : models}
              sellers={shop ? [] : sellers}
              recent={shop ? [] : recent.models}
              value={value!}
              brand={brand}
              several={sellers.length > 0}
              onSeller={(id) => go(`seller ${id}`)}
              onChoose={(next) => {
                if (next !== value) choseModel(recent.agent, next, value!);
                pick(model, next);
              }}
            />
          )}
          {!shop && (effort || others.length > 0) && (
            <div className={model ? "end-of-menu" : undefined}>
              {effort && lineOf(effort)}
              {rest}
            </div>
          )}
        </>
      )}
    </Drop>
  );
}

/** Its maker is known, and has another logo than who sells it: both are shown. */
const madeByAnother = ({ value, seller }: Model) => {
  const maker = brandOf(value);
  return !!seller && !!maker && maker !== brandOfSeller(seller.id, seller.name);
};

/** A line of the menu for a setting: it opens its list, or turns it on and off. */
function ChoiceOf(props: {
  setting: Setting;
  said: string;
  effort: boolean;
  onOpen: (setting: string) => void;
  onSet: (setting: Setting, value: string) => void;
}) {
  const { setting, said, effort, onOpen, onSet } = props;
  const on = setting.switch && said === t.on;
  return (
    <button
      type="button"
      role={setting.switch ? "menuitemcheckbox" : "menuitem"}
      aria-checked={setting.switch ? on : undefined}
      className="choice-of"
      data-page={effort ? "effort" : undefined}
      title={setting.description ?? undefined}
      onClick={() => (setting.switch ? onSet(setting, on ? "false" : "true") : onOpen(setting.id))}
    >
      {setting.label}
      <span>{said}</span>
      {!setting.switch && <Chevron />}
    </button>
  );
}

/** The models that can be chosen: searched all together, the last ones, then by who sells them. With one seller, or none, they are all there. */
function Models(props: {
  models: Model[];
  sellers: ReturnType<typeof sellersIn>;
  recent: string[];
  value: string;
  brand: Brand | null;
  /** Others than the agent sell them. */
  several: boolean;
  onSeller: (id: string) => void;
  onChoose: (value: string) => void;
}) {
  const { models, sellers, recent, value, brand, onSeller, onChoose } = props;
  const [words, setWords] = useState("");
  const several = sellers.length > 1;
  // The one that is chosen is on the button.
  const last = recent.filter((id) => id !== value).flatMap((id) => models.find((item) => item.value === id) ?? []);
  if (!several && models.length <= FEW) last.length = 0;
  last.splice(LAST);
  const line = (model: Model, withSeller: boolean) => (
    <button
      key={model.value}
      type="button"
      role="menuitemradio"
      className="model"
      aria-checked={model.value === value}
      title={model.description ?? undefined}
      onClick={() => onChoose(model.value)}
    >
      <ModelMark model={model} agent={brand} several={props.several} />
      <strong>{model.name}</strong>
      {withSeller && model.seller && (
        <span className="seller">
          {madeByAnother(model) && <SellerMark {...model.seller} />}
          <span>{model.seller.name}</span>
        </span>
      )}
      {!several && model.description && <span className="about">{model.description}</span>}
    </button>
  );
  const found = words.trim() ? find(models, ({ value, name, seller }) => `${name} ${seller?.name ?? ""} ${makerOf(value) ?? ""}`, words) : null;
  const apart = several ? models.filter(({ seller }) => !seller) : models;
  // The agent may have its own groups.
  const makers = apart.length >= MANY && !apart.some(({ group }) => group) ? byMaker(apart) : [];
  return (
    <>
      {(several || models.length >= MANY) && (
        <input
          type="search"
          placeholder={t.searchModel}
          aria-label={t.searchModel}
          value={words}
          onChange={(event) => setWords(event.target.value)}
        />
      )}
      {found ? (
        <div role="group" aria-label={t.searchModel}>
          {found.map((model) => line(model, several))}
          {found.length === 0 && <p>{t.nothingFound}</p>}
        </div>
      ) : (
        <>
          {last.length > 0 && (
            <div role="group" aria-label={t.recentModels}>
              <p>{t.recentModels}</p>
              {last.map((model) => line(model, several))}
            </div>
          )}
          {several && (
            <div role="group" aria-label={t.providers}>
              <p>{t.providers}</p>
              {sellers.map((seller) => (
                <button key={seller.id} type="button" role="menuitem" className="choice-of" onClick={() => onSeller(seller.id)}>
                  <SellerMark {...seller} />
                  {seller.name}
                  <span>{t.modelsCount(seller.models)}</span>
                  <Chevron />
                </button>
              ))}
            </div>
          )}
          {makers.length > 1 &&
            makers.map(({ maker, models }) => (
              <div key={maker} role="group" aria-label={maker ?? t.otherMakers}>
                <p>{maker ?? t.otherMakers}</p>
                {models.map((model) => line(model, false))}
              </div>
            ))}
          {makers.length <= 1 && apart.length > 0 && (
            <div role="group" aria-label={t.settingName.model}>
              {last.length > 0 && !apart[0]!.group && <p>{t.settingName.model}</p>}
              {apart.map((model, index) => (
                <Fragment key={model.value}>
                  {model.group && model.group !== apart[index - 1]?.group && <p>{model.group}</p>}
                  {line(model, false)}
                </Fragment>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}

/** The agent of a conversation: who drives it is always in sight. A click goes on with another one. */
function Driver({ own, brand }: { own: Own; brand: Brand | null }) {
  const { name, onSwitch, busy } = own;
  const label = t.withValue(t.agent, name);
  const inside = (
    <>
      <Mark brand={brand} />
      <span>{name}</span>
    </>
  );
  if (!onSwitch || busy)
    return (
      <span className="only-agent" title={onSwitch ? `${label}\n${t.undoLocked}` : label}>
        {inside}
      </span>
    );
  return (
    <div className="picker">
      <button
        type="button"
        data-picker="agent"
        className="quiet"
        title={`${label}\n${t.handoverTitle}`}
        aria-label={`${label}. ${t.handoverTitle}`}
        onClick={onSwitch}
      >
        {inside}
      </button>
    </div>
  );
}

/** The agent of a conversation that has not begun. */
export function AgentPicker(props: {
  agents: Agent[];
  current: string;
  onChange: (agent: string) => void;
  /** Another one, not in the list yet. */
  onAdd: () => void;
}) {
  const { agents, current, onChange, onAdd } = props;
  return (
    <Chooser
      name="agent"
      label={t.agent}
      current={current}
      options={agents.map(({ id, name }) => ({ value: id, label: name, description: null }))}
      onChange={onChange}
      mark={(value) => <Mark brand={agentBrand(agents.find(({ id }) => id === value))} />}
      end={(close) => (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            close();
            onAdd();
          }}
        >
          <Plus />
          {t.addAgent}
        </button>
      )}
    />
  );
}

/** One of several, for what is not a setting of the agent. */
export function Chooser(props: {
  name: string;
  label: string;
  current: string;
  options: Setting["options"];
  /** As for `OnSet`. */
  onChange: (value: string) => unknown;
  mark?: MarkOf;
  icon?: ReactNode;
  /** After the name of what is chosen. */
  more?: ReactNode;
  /** At the end of the menu, always in sight. */
  end?: (close: () => void) => ReactNode;
}) {
  const { name, label, current, options, onChange, mark, icon, more, end } = props;
  const setting: Setting = {
    id: name,
    label,
    category: null,
    value: current,
    options,
  };
  return (
    <Picker
      name={name}
      settings={[setting]}
      onSet={(_, value) => onChange(value)}
      mark={mark}
      icon={icon}
      after={more}
      end={end}
    />
  );
}

/** On the button only, the menu has the whole name: not who sells the model, and as a label begins. */
const shortName = (label: string) => {
  const name = label.split(" / ").at(-1)!;
  return name.charAt(0).toUpperCase() + name.slice(1);
};

/** What is set, or what was just chosen: shown until the agent confirms, or refuses, the change. */
function useChosen(settings: Setting[], onSet: OnSet) {
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const signature = JSON.stringify(settings);
  useEffect(() => setChosen({}), [signature]);
  const current = (setting: Setting) => {
    const value = chosen[setting.id] ?? setting.value;
    return setting.options.find((option) => option.value === value);
  };
  const choose = (setting: Setting, value: string) => {
    if (value === current(setting)?.value) return;
    setChosen({ ...chosen, [setting.id]: value });
    void Promise.resolve(onSet(setting.id, value)).then((done) => {
      if (done === false) setChosen(({ [setting.id]: _, ...rest }) => rest);
    });
  };
  return { current, choose };
}

/** One button, and its menu. With several settings, the first one is on the button. */
export function Picker(props: {
  settings: Setting[];
  onSet: OnSet;
  name: string;
  mark?: MarkOf | undefined;
  icon?: ReactNode;
  after?: ReactNode;
  end?: ((close: () => void) => ReactNode) | undefined;
}) {
  const { settings, name, mark, icon, after, end } = props;
  const { current, choose } = useChosen(settings, props.onSet);
  const [open, setOpen] = useState(false);
  const first = settings[0]!;
  const option = current(first);
  const shown = option?.label ?? first.value;
  return (
    <Drop
      name={name}
      label={t.withValue(first.label, shown)}
      open={open}
      onOpen={setOpen}
      face={
        <>
          {icon}
          {mark?.(option?.value ?? first.value)}
          <span>{first.category ? shortName(shown) : shown}</span>
          {after}
          <Chevron />
        </>
      }
    >
      <Options
        settings={settings}
        current={current}
        mark={mark}
        onChoose={(setting, value) => {
          setOpen(false);
          choose(setting, value);
        }}
      />
      {end && <div className="end-of-menu">{end(() => setOpen(false))}</div>}
    </Drop>
  );
}

/** A button and the menu that it opens. */
function Drop(props: {
  name: string;
  label: string;
  open: boolean;
  onOpen: (open: boolean) => void;
  /** Of a list that is behind a line of the menu. */
  onBack?: (() => void) | undefined;
  page?: string | null;
  face: ReactNode;
  children: ReactNode;
}) {
  const { name, label, open, onOpen, onBack, page, face, children } = props;
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const chosen = box.current?.querySelector<HTMLElement>('[aria-checked="true"]');
    const menu = chosen?.closest<HTMLElement>(".menu");
    // Only the menu: `scrollIntoView` would move the whole panel too.
    if (chosen && menu) {
      const [one, all] = [chosen.getBoundingClientRect(), menu.getBoundingClientRect()];
      menu.scrollTop += one.y + one.height / 2 - all.y - all.height / 2;
    }
    const first = box.current?.querySelector<HTMLElement>("input") ?? chosen;
    (first ?? box.current?.querySelector<HTMLElement>(".menu button:enabled"))?.focus({ preventScroll: true });
  }, [open, page]);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) onOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div
      className="picker"
      ref={box}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          // It closes only this.
          event.preventDefault();
          if (onBack) return onBack();
          onOpen(false);
          box.current?.querySelector("button")?.focus();
        }
        if (!open) return;
        const items = [...box.current!.querySelectorAll<HTMLElement>('[role^="menuitem"]:enabled')];
        const choices = items.filter(({ role }) => role === "menuitemradio");
        // By position: digits need Shift on some keyboards, such as French ones.
        const typing = event.target instanceof HTMLInputElement;
        if (typing && event.key === "Enter") {
          event.preventDefault();
          if ((event.target as HTMLInputElement).value.trim()) choices[0]?.click();
        }
        const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1];
        if (digit && !typing && !event.ctrlKey && !event.altKey) choices[Number(digit) - 1]?.click();
        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const index = items.indexOf(document.activeElement as HTMLElement);
        // Going up from the search box, which is not an item, is the last one.
        const next = index < 0 && step < 0 ? items.length - 1 : index + step;
        items[(next + items.length) % items.length]?.focus();
      }}
    >
      <button
        type="button"
        data-picker={name}
        className="quiet"
        aria-haspopup="menu"
        aria-expanded={open}
        title={label}
        aria-label={label}
        onClick={() => onOpen(!open)}
      >
        {face}
      </button>
      {open && (
        <div className="menu" role="menu" aria-label={label}>
          {children}
        </div>
      )}
    </div>
  );
}

/** What can be chosen, with a search when there is a lot of it. */
function Options(props: {
  settings: Setting[];
  /** Its name is already above. */
  untitled?: boolean;
  current: (setting: Setting) => Setting["options"][number] | undefined;
  mark?: MarkOf | undefined;
  onChoose: (setting: Setting, value: string) => void;
}) {
  const { settings, untitled, current, mark, onChoose } = props;
  const [search, setSearch] = useState("");
  const searched = settings.some(({ options }) => options.length >= MANY);
  return (
    <>
      {searched && (
        <input
          type="search"
          placeholder={t.search}
          aria-label={t.search}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      {settings.map((setting) => (
        <div key={setting.id} role="group" aria-label={setting.label}>
          {!untitled && (!searched || settings.length > 1) && <p>{setting.label}</p>}
          {find(setting.options, (item) => `${item.group ?? ""} ${item.label}`, search).map((item, index, all) => (
            <Fragment key={item.value}>
            {item.group && item.group !== all[index - 1]?.group && <p>{item.group}</p>}
            <button
              type="button"
              role="menuitemradio"
              aria-checked={item === current(setting)}
              title={item.description ?? undefined}
              onClick={() => onChoose(setting, item.value)}
            >
              <strong>
                {mark?.(item.value)}
                {item.label}
              </strong>
              {item.description && <span>{item.description}</span>}
            </button>
            </Fragment>
          ))}
        </div>
      ))}
    </>
  );
}

/** What leaves the line when there is no room, one after the other. Then the long names are cut. */
const LEAVES = ["", "branch", "branch effort", "branch effort seller", "branch effort seller agent", "branch effort seller agent cut"];

/** The line under the message: always one, and nothing cut while something less useful can leave. */
export function Place({ children }: { children: ReactNode }) {
  const line = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const place = line.current!;
    const settle = () => {
      // A question that has not begun has no settings yet.
      const last = place.lastElementChild;
      if (!last) return;
      const room = place.getBoundingClientRect().right - parseFloat(getComputedStyle(place).paddingRight);
      for (const leaves of LEAVES) {
        place.dataset.without = leaves;
        if (last.getBoundingClientRect().right <= room + 0.5) return;
      }
    };
    settle();
    const size = new ResizeObserver(settle);
    size.observe(place);
    const words = new MutationObserver(settle);
    words.observe(place, { childList: true, characterData: true, subtree: true });
    return () => {
      size.disconnect();
      words.disconnect();
    };
  }, []);
  return (
    <div className="place" ref={line}>
      {children}
    </div>
  );
}
