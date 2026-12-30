import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "./api";
import { Line } from "./Line";
import { type Palette, PALETTES } from "./palettes";
import {
  FOLLOWS,
  fontOf,
  isUsualLook,
  type Preferences,
  preferences,
  resetLook,
  setFont,
  setPreferences,
  SIZES,
  subscribe,
  type Width,
  WIDTHS,
  type Zone,
  ZONES,
  ZOOMS,
} from "./preferences";
import { t } from "./strings";
import { Switch } from "./Switch";
import { colours } from "./theme";

type Fonts = Awaited<ReturnType<typeof api.fonts>>;
/** They do not change while the app runs, and there are hundreds. */
let known: Promise<Fonts> | undefined;

/** The themes, the fonts and the place of the panels. */
export function AppearancePage({ onResetLayout }: { onResetLayout: () => void }) {
  const chosen = useSyncExternalStore(subscribe, preferences);
  const [fonts, setFonts] = useState<Fonts>([]);
  useEffect(() => {
    known ??= api.fonts();
    known.then(setFonts, (reason) => {
      known = undefined;
      console.warn(reason);
    });
  }, []);
  // Only those that can be seen: both when Windows decides.
  const modes = chosen.theme === "system" ? (["light", "dark"] as const) : [chosen.theme];
  return (
    <>
      <h3>{t.theme}</h3>
      <Line label={t.themeMode} note={t.themeNotes[chosen.theme]}>
        <div className="choice" role="group" aria-label={t.themeMode}>
          {(["system", "light", "dark"] satisfies Preferences["theme"][]).map((theme) => (
            <button
              key={theme}
              aria-pressed={chosen.theme === theme}
              onClick={() => setPreferences({ theme })}
            >
              {t.themes[theme]}
            </button>
          ))}
        </div>
      </Line>
      {modes.map((mode) => (
        <section key={mode}>
          {modes.length > 1 && <p className="hint">{t.whenWindows[mode]}</p>}
          <div className="palettes" role="group" aria-label={t.whenWindows[mode]}>
            {PALETTES.filter((item) => item.mode === mode).map((item) => (
              <button
                key={item.name}
                aria-pressed={chosen[mode] === item.name}
                onClick={() => setPreferences({ [mode]: item.name })}
              >
                <Small palette={item} />
                <span>{item.name}</span>
              </button>
            ))}
          </div>
        </section>
      ))}

      <h3>{t.fonts}</h3>
      {ZONES.map((zone) => (
        <FontLine key={zone} zone={zone} fonts={fonts} />
      ))}
      <p className="hint">{t.sample.title}</p>
      <div className="sample" aria-hidden>
        <span className="mine">{t.sample.mine}</span>
        <span className="replies">{t.sample.replies}</span>
        <pre>
          <b>const</b> total = prices.reduce((a, b) =&gt; a + b, 0);
        </pre>
        <pre className="terminal">PS C:\&gt; npm test</pre>
      </div>

      <h3>{t.zoom}</h3>
      <Line label={t.zoomLabel} note={t.zoomNote}>
        <select
          aria-label={t.zoomLabel}
          value={chosen.zoom}
          onChange={(event) => setPreferences({ zoom: Number(event.target.value) })}
        >
          {ZOOMS.map((value) => (
            <option key={value} value={value}>
              {value} %
            </option>
          ))}
        </select>
      </Line>
      <Line label={t.widthLabel} note={t.widthNote}>
        <div className="choice" role="group" aria-label={t.widthLabel}>
          {(Object.keys(WIDTHS) as Width[]).map((width) => (
            <button key={width} aria-pressed={chosen.width === width} onClick={() => setPreferences({ width })}>
              {t.widths[width]}
            </button>
          ))}
        </div>
      </Line>

      <h3>{t.panelPlaces}</h3>
      <Line label={t.panelPlacesLabel} note={t.panelPlacesNote}>
        <button onClick={onResetLayout}>{t.resetLayout}</button>
      </Line>

      <h3>{t.motion}</h3>
      <Line label={t.still} note={t.stillNote}>
        <Switch label={t.still} on={chosen.still} onChange={(still) => setPreferences({ still })} />
      </Line>
      {!isUsualLook() && (
        <p className="version">
          <button onClick={resetLook}>{t.resetLook}</button>
        </p>
      )}
    </>
  );
}

function FontLine({ zone, fonts }: { zone: Zone; fonts: Fonts }) {
  const { family, size } = preferences().fonts[zone];
  const follows = FOLLOWS[zone];
  const code = zone === "code" || zone === "terminal";
  const names = (mono: boolean) =>
    fonts
      .filter((font) => font.mono === mono)
      .map(({ name }) => (
        <option key={name} value={name}>
          {name}
        </option>
      ));
  return (
    <Line label={t.zones[zone]} note={t.zoneNotes[zone]}>
      <div className="typeface">
        <select
          aria-label={t.withValue(t.zones[zone], t.font)}
          value={family}
          onChange={(event) => setFont(zone, { family: event.target.value })}
        >
          <option value="">{follows ? t.asZone(t.zones[follows]) : t.usualFont}</option>
          {family && !fonts.some(({ name }) => name === family) && <option value={family}>{family}</option>}
          {code ? (
            <>
              <optgroup label={t.monoFonts}>{names(true)}</optgroup>
              <optgroup label={t.otherFonts}>{names(false)}</optgroup>
            </>
          ) : (
            <>
              {names(false)}
              <optgroup label={t.monoFonts}>{names(true)}</optgroup>
            </>
          )}
        </select>
        <select
          aria-label={t.withValue(t.zones[zone], t.fontSize)}
          value={size}
          onChange={(event) => setFont(zone, { size: Number(event.target.value) })}
        >
          {follows && <option value={0}>{t.sameSize(fontOf(follows).size)}</option>}
          {SIZES[zone].map((value) => (
            <option key={value} value={value}>
              {value} px
            </option>
          ))}
        </select>
      </div>
    </Line>
  );
}

/** What the app looks like with it. */
export function Small({ palette }: { palette: Palette }) {
  const own = colours(palette);
  const bar = (name: keyof typeof own, className?: string) => (
    <i className={className} style={{ background: own[name] }} />
  );
  return (
    <span className="window" aria-hidden>
      <span style={{ background: own.side }}>
        {bar("muted")}
        {bar("line")}
        {bar("line")}
      </span>
      <span style={{ background: own.main }}>
        {bar("primary", "own")}
        {bar("ink")}
        {bar("keyword")}
        {bar("string")}
      </span>
    </span>
  );
}
