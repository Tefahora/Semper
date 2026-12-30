import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useState } from "react";
import { type Agent, api, type FoundSkill, type Skill, type SkillView } from "./api";
import { pageIcon } from "./icons";
import { InAgents } from "./InAgents";
import { Markdown } from "./Markdown";
import { holds, KeptRows, LONG, Row, RowTools } from "./Rows";
import { t } from "./strings";

/** Where people publish theirs, by the maker of the tool that installs them. SEMPER has no list of its own. */
const SITE = "https://skills.sh";
/** What a skill says of itself, before its text. */
const HEAD = /^\s*---\n([^]*?)\n---\s*?\n/;

/** Folders of the user that every agent gets. Each is read before it is added. */
export function Skills(props: {
  agents: Pick<Agent, "name" | "brand">[];
  onError: (problem: string | null) => void;
}) {
  const { agents, onError } = props;
  const [skills, setSkills] = useState<Skill[] | null>(null);
  /** Looking for one on the web. */
  const [looking, setLooking] = useState(false);
  /** Those of the folder that was chosen, or of a link. */
  const [found, setFound] = useState<SkillView[]>([]);
  const [words, setWords] = useState("");
  const [inAgents, setInAgents] = useState<FoundSkill[]>([]);
  /** The one being read, among those found or those kept. */
  const [reading, setReading] = useState<{ skill: SkillView; kept: boolean } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const refresh = async () => {
    try {
      setSkills(await api.skills());
      setInAgents(await api.foundSkills());
    } catch (reason) {
      onError(t.skillProblem(String(reason)));
    }
  };
  useEffect(() => void refresh(), []);
  const attempt = async (work: () => Promise<unknown>) => {
    try {
      await work();
      onError(null);
      return true;
    } catch (reason) {
      onError(t.skillProblem(String(reason)));
      return false;
    }
  };
  const read = (skill: SkillView | null, kept = false) => {
    setReading(skill && { skill, kept });
    setDeleting(false);
  };
  const pick = () =>
    attempt(async () => {
      const folder = await openDialog({ directory: true, title: t.addSkill });
      if (!folder) return;
      show(await api.findSkills(folder));
    });
  const show = (next: SkillView[]) => {
    onError(null);
    setLooking(false);
    setFound(next);
    if (next.length === 1) read(next[0]!);
  };
  const add = async (skill: SkillView) => {
    if (await attempt(() => api.addSkill(skill.folder))) {
      setFound(found.filter((item) => item !== skill));
      read(null);
    }
    await refresh();
  };

  if (reading) {
    const { skill, kept } = reading;
    return (
      <section className="skills">
        <h3>{skill.name}</h3>
        <p>{skill.description}</p>
        {skill.asks.length > 0 && (
          <>
            <p className="notice">
              {t.skillAsks} <code>{skill.asks.join(", ")}</code>
            </p>
            <pre className="skill-text">{skill.text.match(HEAD)?.[1]}</pre>
          </>
        )}
        <div className="skill-text">
          <Markdown text={skill.text.replace(HEAD, "")} />
        </div>
        {skill.files.length > 0 && (
          <details>
            <summary>{t.skillFiles(skill.files.length)}</summary>
            <ul>
              {skill.files.map((file) => (
                <li key={file}>{file}</li>
              ))}
            </ul>
          </details>
        )}
        <div className="actions">
          {kept && (
            <button
              className={deleting ? "danger" : "quiet"}
              onClick={async () => {
                if (!deleting) return setDeleting(true);
                if (await attempt(() => api.deleteSkill(skill.name))) read(null);
                await refresh();
              }}
            >
              {deleting ? t.deleteSkillConfirm : t.deleteSkill}
            </button>
          )}
          <button
            onClick={() => {
              if (!kept && found.length === 1) setFound([]);
              read(null);
            }}
          >
            {kept ? t.backToList : t.cancel}
          </button>
          {!kept && (
            <button className="primary" onClick={() => void add(skill)}>
              {skill.known ? t.replaceSkill : t.acceptSkill}
            </button>
          )}
        </div>
      </section>
    );
  }

  if (looking) return <Look onFound={show} onClose={() => setLooking(false)} onError={onError} />;

  const kept = skills?.filter(({ name, description }) => holds(words, name, description)) ?? [];
  const count = (skills?.length ?? 0) + inAgents.length;
  const none =
    kept.length === 0 && !inAgents.some(({ name, agent, description }) => holds(words, name, agent, description));
  return (
    <section className="skills">
      <p className="hint">{t.skillsNote}</p>
      <RowTools label={t.searchSkill} words={words} onWords={setWords} search={count >= LONG}>
        <button onClick={() => setLooking(true)}>{t.findSkill}</button>
        <button onClick={() => void pick()}>{t.addSkill}</button>
      </RowTools>
      {found.length > 0 && (
        <>
          <h3>{t.skillsFound}</h3>
          <ul className="rows">
            {found.map((skill) => (
              <Row
                key={skill.folder}
                icon={<pageIcon.skills />}
                name={skill.name}
                about={skill.description}
                onOpen={() => read(skill)}
              >
                <button aria-label={`${t.readSkill} ${skill.name}`} onClick={() => read(skill)}>
                  {skill.known ? t.readAgain : t.readSkill}
                </button>
              </Row>
            ))}
          </ul>
        </>
      )}
      {skills?.length === 0 && !words.trim() && <p className="hint">{t.noSkills}</p>}
      {skills && words.trim() && none && <p className="hint">{t.nothingFound}</p>}
      <KeptRows
        kind="skills"
        items={kept.map(({ name, description, on }) => ({ name, about: description, on }))}
        onOpen={(name) => void attempt(async () => read(await api.skill(name), true))}
        onSwitch={async (name, on) => {
          await attempt(() => api.setSkill(name, on));
          await refresh();
        }}
      />
      <InAgents
        kind="skills"
        agents={agents}
        words={words}
        items={inAgents}
        about={(skill) => skill.description}
        onRead={read}
        onAdd={async (added) => {
          const problems: string[] = [];
          for (const { name, folder } of added) {
            await api
              .addSkill(folder)
              .catch((reason) => problems.push(`${name}: ${t.skillProblem(String(reason))}`));
          }
          onError(problems.length > 0 ? problems.join("\n") : null);
          await refresh();
        }}
      />
    </section>
  );
}

/** The user chooses on the site, and brings the link back. */
function Look(props: {
  onFound: (skills: SkillView[]) => void;
  onClose: () => void;
  onError: (problem: string | null) => void;
}) {
  const { onFound, onClose, onError } = props;
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="connector"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        try {
          onFound(await api.skillsAt(link));
        } catch (reason) {
          const problem = String(reason);
          onError(/^(no_skill|skill_)/.test(problem) ? t.skillProblem(problem) : t.projectProblem(problem));
          setBusy(false);
        }
      }}
    >
      <h3>{t.findSkill}</h3>
      <p className="hint">{t.findSkillNote}</p>
      <label>
        {t.skillLink}
        <input
          autoFocus
          value={link}
          placeholder={`${SITE}/anthropics/skills/pdf`}
          spellCheck={false}
          autoComplete="off"
          disabled={busy}
          onChange={(event) => setLink(event.target.value)}
        />
      </label>
      <div className="actions">
        <button type="button" className="quiet" onClick={() => void openUrl(SITE)}>
          {t.openSkillSite}
        </button>
        <button type="button" onClick={onClose}>
          {t.cancel}
        </button>
        <button className="primary" disabled={busy || !link.trim()}>
          {busy ? t.downloading : t.readSkill}
        </button>
      </div>
    </form>
  );
}
