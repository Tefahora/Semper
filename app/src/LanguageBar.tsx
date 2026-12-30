import type { Project } from "./api";
import { t } from "./strings";
import { colourOf, shares } from "./written";

/** What it is written in: a bar whose parts are as long as their share of the lines. */
export function Languages({ languages }: { languages: Project["languages"] }) {
  const all = shares(languages);
  if (all.length === 0) return null;
  return (
    <div className="languages">
      <div className="bar" aria-hidden="true">
        {all.map(({ name, share }) => (
          <i key={name} style={{ flexGrow: share, background: colourOf(name) }} />
        ))}
      </div>
      <ul>
        {all.map(({ name, share }) => (
          <li key={name}>
            <i style={{ background: colourOf(name) }} />
            {t.languageShare(name || t.languagesOther, share)}
          </li>
        ))}
      </ul>
    </div>
  );
}
