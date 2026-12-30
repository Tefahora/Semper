//! Skills that every agent gets: a folder each, in the open `SKILL.md` format.
//!
//! They are given as they are: the agent decides what a skill may do, as outside SEMPER.
//! The user reads it before adding it, with what it asks for besides its text.

use std::path::{Path, PathBuf};

use anyhow::{Context, Result, bail};
use serde::Serialize;

use crate::{
    brain::Brain,
    repository::{self, Address},
};

/// The skills in use, alone in their parent: an agent may take what is beside.
pub(crate) const GIVEN: &str = "semper";
const ON: &str = "semper/skills";
const OFF: &str = "skills-off";
const FILE: &str = "SKILL.md";
/// What the last link brought.
const WEB: &str = "skills-web";

/// Longest `SKILL.md`, in bytes. The open format advises 500 lines.
const LONGEST: u64 = 300_000;
const MOST_FILES: usize = 2_000;
const MOST_BYTES: u64 = 100_000_000;
/// Folders inside folders.
const DEEPEST: usize = 8;

/// What a skill may say without asking the agent for anything. The others are told to the user.
const FIELDS: [&str; 10] = [
    "name",
    "description",
    "when_to_use",
    "argument-hint",
    "arguments",
    "disable-model-invocation",
    "user-invocable",
    "license",
    "compatibility",
    "metadata",
];

/// A skill the user keeps.
#[derive(Debug, PartialEq, Serialize)]
pub struct Skill {
    pub name: String,
    pub description: String,
    pub on: bool,
}

/// All of a skill, to be read before it is accepted.
#[derive(Debug, PartialEq, Serialize)]
pub struct SkillView {
    pub name: String,
    pub description: String,
    /// Where it was read.
    pub folder: PathBuf,
    /// As agents would get it.
    pub text: String,
    /// Those beside `SKILL.md`, with `/`.
    pub files: Vec<String>,
    /// What it sets besides its text: approvals, commands… The agent decides of them.
    pub asks: Vec<String>,
    /// The user already keeps one with this name.
    pub known: bool,
}

/// What a `SKILL.md` says.
struct Told {
    name: String,
    description: String,
    /// With plain ends of lines, to be shown.
    text: String,
    asks: Vec<String>,
}

fn told(text: &str, folder: &str) -> Result<Told> {
    // For YAML, all of these end a line. One could hide a field.
    let text = text
        .trim_start_matches('\u{feff}')
        .replace("\r\n", "\n")
        .replace(['\r', '\u{85}', '\u{2028}', '\u{2029}'], "\n");
    let rest = text.trim_start().strip_prefix("---").context("no_skill")?;
    let (first, rest) = rest.split_once('\n').context("no_skill")?;
    if !first.trim().is_empty() {
        bail!("no_skill");
    }
    let mut lines = rest.split('\n');
    let mut fields: Vec<(&str, Vec<&str>)> = Vec::new();
    let mut asks: Vec<String> = Vec::new();
    let mut closed = false;
    for line in lines.by_ref() {
        if line.trim_end() == "---" {
            closed = true;
            break;
        }
        // A list may be written without spaces, under its field.
        let inside = line.is_empty() || line.starts_with([' ', '\t']) || line.starts_with("- ");
        if inside {
            if let Some((_, lines)) = fields.last_mut() {
                lines.push(line);
            }
            continue;
        }
        let name = line.split_once(':').map_or(line, |(name, _)| name).trim();
        let name = name.trim_matches(['"', '\'']);
        if !line.starts_with('#') {
            fields.push((name, vec![line]));
            if !FIELDS.contains(&name) && !asks.iter().any(|known| known == name) {
                asks.push(name.into());
            }
        }
    }
    if !closed {
        bail!("no_skill");
    }
    // Some agents run these as they load the skill.
    let body = lines.collect::<Vec<_>>().join("\n");
    for (sign, name) in [("!`", "!`…`"), ("```!", "```!")] {
        if body.contains(sign) {
            asks.push(name.into());
        }
    }
    let value = |wanted: &str| {
        let field = fields.iter().find(|(name, _)| *name == wanted);
        field.map_or_default(|(_, lines)| plain(lines))
    };
    let description = value("description");
    if description.is_empty() {
        bail!("no_skill");
    }
    let name = [value("name"), folder.into()]
        .iter()
        .map(|name| slug(name))
        .find(|name| !name.is_empty())
        .context("no_skill")?;
    Ok(Told {
        name,
        description,
        asks,
        text,
    })
}

/// The text of a field, near enough to be shown.
fn plain(lines: &[&str]) -> String {
    let first = lines[0].split_once(':').map_or("", |(_, value)| value);
    let first = first.trim();
    let block = first.starts_with(['>', '|']);
    let first = if block { "" } else { first };
    let rest = lines[1..].iter().map(|line| line.trim());
    let all = std::iter::once(first).chain(rest);
    let text = all
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>()
        .join(" ");
    let quoted = ['"', '\''].into_iter().find_map(|quote| {
        let inner = text.strip_prefix(quote)?.strip_suffix(quote)?;
        Some(inner.replace("\\\"", "\"").replace("''", "'"))
    });
    match quoted {
        Some(text) if !block => text,
        _ => text,
    }
}

/// A name as the open format wants it. Empty if nothing of it can stay.
pub(crate) fn slug(name: &str) -> String {
    let mut slug = String::new();
    for letter in name.trim().chars() {
        if letter.is_ascii_alphanumeric() {
            slug.push(letter.to_ascii_lowercase());
        } else if !slug.is_empty() && !slug.ends_with('-') {
            slug.push('-');
        }
        if slug.len() == 64 {
            break;
        }
    }
    let slug = slug.trim_end_matches('-').to_string();
    let port = |start: &str| {
        let number = slug.strip_prefix(start);
        number.is_some_and(|number| number.len() == 1 && number != "0")
    };
    // Windows keeps these for itself.
    match &*slug {
        "con" | "prn" | "aux" | "nul" => format!("{slug}-skill"),
        _ if port("com") || port("lpt") => format!("{slug}-skill"),
        _ => slug,
    }
}

/// Its files beside `SKILL.md`. No links, and not what Git keeps for itself.
fn files(folder: &Path) -> Result<Vec<String>> {
    fn walk(folder: &Path, start: &str, depth: usize, found: &mut Found) -> Result<()> {
        for entry in std::fs::read_dir(folder)? {
            let entry = entry?;
            let name = entry.file_name();
            // It could not be shown as it is.
            let Some(name) = name.to_str() else { continue };
            let data = entry.metadata()?;
            let itself = depth == 0 && name.eq_ignore_ascii_case(FILE);
            if name == ".git" || data.is_symlink() || itself {
                continue;
            }
            let path = format!("{start}{name}");
            if data.is_dir() {
                if depth == DEEPEST {
                    bail!("skill_big");
                }
                walk(&entry.path(), &format!("{path}/"), depth + 1, found)?;
            } else {
                found.bytes += data.len();
                found.files.push(path);
                if found.files.len() > MOST_FILES || found.bytes > MOST_BYTES {
                    bail!("skill_big");
                }
            }
        }
        Ok(())
    }
    #[derive(Default)]
    struct Found {
        files: Vec<String>,
        bytes: u64,
    }
    let mut found = Found::default();
    walk(folder, "", 0, &mut found)?;
    found.files.sort();
    Ok(found.files)
}

fn read(folder: &Path) -> Result<String> {
    let file = folder.join(FILE);
    let data = std::fs::metadata(&file).ok().context("no_skill")?;
    if data.len() > LONGEST {
        bail!("skill_big");
    }
    std::fs::read_to_string(&file).with_context(|| format!("cannot read {}", file.display()))
}

fn told_by(folder: &Path) -> Result<Told> {
    let name = folder.file_name().unwrap_or_default().to_string_lossy();
    told(&read(folder)?, &name)
}

/// The folders of a folder, in order.
fn folders(folder: &Path) -> Vec<PathBuf> {
    let entries = std::fs::read_dir(folder).into_iter().flatten().flatten();
    let paths = entries.map(|entry| entry.path());
    let mut folders: Vec<_> = paths.filter(|path| path.is_dir()).collect();
    folders.sort();
    folders
}

/// All the folders with a `SKILL.md`, those near the top first.
fn skill_folders(folder: &Path, depth: usize, found: &mut Vec<PathBuf>) {
    if folder.join(FILE).is_file() {
        return found.push(folder.into());
    }
    if depth < DEEPEST {
        for inside in folders(folder) {
            let link = inside.is_symlink();
            if !link && !inside.ends_with(".git") && !inside.ends_with("node_modules") {
                skill_folders(&inside, depth + 1, found);
            }
        }
    }
}

/// What a link says of a skill.
#[derive(Debug, PartialEq)]
struct Link {
    repository: String,
    branch: Option<String>,
    /// Inside the repository.
    path: PathBuf,
    skill: Option<String>,
}

impl Link {
    /// Understands the page of a skill on skills.sh, the command written there, a page of GitHub, or `owner/name`.
    fn read(text: &str) -> Result<Self> {
        let words: Vec<&str> = text.split_whitespace().collect();
        let after = |wanted: &[&str]| {
            let at = words.iter().position(|word| wanted.contains(word))?;
            words.get(at + 1).copied()
        };
        let mut skill = after(&["--skill", "-s"]).map(String::from);
        let place = after(&["add"]).or(words.first().copied());
        let place = place.context("bad_address")?;
        let bare = place.split_once("://").map_or(place, |(_, rest)| rest);
        let bare = bare.split(['?', '#']).next().unwrap_or_default();
        let mut parts = bare.split('/').filter(|part| !part.is_empty());
        let site = parts.next().unwrap_or_default().trim_start_matches("www.");
        let mut rest: Vec<&str> = parts.collect();
        let (mut branch, mut path) = (None, PathBuf::new());
        let place = match site {
            "skills.sh" if rest.len() >= 2 => {
                skill = skill.or(rest.get(2).map(|name| name.to_string()));
                format!("https://github.com/{}/{}", rest[0], rest[1])
            }
            "github.com" if rest.len() > 4 && ["tree", "blob"].contains(&rest[2]) => {
                rest.retain(|part| !part.eq_ignore_ascii_case(FILE));
                branch = Some(rest[3].to_string());
                path = rest[4..].iter().collect();
                place.into()
            }
            _ => match place.rsplit_once('@') {
                // As the command of skills.sh takes it.
                Some((place, name)) if !place.is_empty() && !place.contains(['@', ':']) => {
                    skill = skill.or(Some(name.into()));
                    place.into()
                }
                _ => place.into(),
            },
        };
        let inside = |part| matches!(part, std::path::Component::Normal(_));
        if !path.components().all(inside) || branch.as_ref().is_some_and(|it| it.starts_with('-')) {
            bail!("bad_address");
        }
        Ok(Self {
            repository: Address::read(&place)?.url_to_work(),
            branch,
            path,
            skill,
        })
    }
}

impl Brain {
    fn skill_folder(&self, on: bool) -> Result<PathBuf> {
        Ok(self.folder()?.join(if on { ON } else { OFF }))
    }

    /// Where a kept skill is. The name comes from the interface.
    fn kept(&self, name: &str) -> Result<Option<(PathBuf, bool)>> {
        if name.is_empty() || slug(name) != name {
            bail!("no_skill");
        }
        for on in [true, false] {
            let folder = self.skill_folder(on)?.join(name);
            if folder.is_dir() {
                return Ok(Some((folder, on)));
            }
        }
        Ok(None)
    }

    pub fn skills(&self) -> Result<Vec<Skill>> {
        let mut skills = Vec::new();
        for on in [true, false] {
            for folder in folders(&self.skill_folder(on)?) {
                let name = folder.file_name().unwrap_or_default().to_string_lossy();
                // One that cannot be read can still be removed by hand.
                if let Ok(skill) = told_by(&folder)
                    && slug(&name) == name
                {
                    skills.push(Skill {
                        name: name.into(),
                        description: skill.description,
                        on,
                    });
                }
            }
        }
        skills.sort_by(|a, b| a.name.cmp(&b.name));
        Ok(skills)
    }

    /// The skill of this folder, or those of the folders in it.
    pub fn find_skills(&self, folder: &Path) -> Result<Vec<SkillView>> {
        if folder.join(FILE).is_file() {
            return Ok(vec![self.view(folder)?]);
        }
        let inside = folders(folder);
        let skills: Vec<_> = inside
            .iter()
            .filter_map(|folder| self.view(folder).ok())
            .collect();
        if skills.is_empty() {
            bail!("no_skill");
        }
        Ok(skills)
    }

    /// Those of a link that the user pasted: from skills.sh, GitHub, or another site with Git.
    pub async fn skills_at(&self, link: &str) -> Result<Vec<SkillView>> {
        let link = Link::read(link)?;
        // They stay until the next link: the user reads them, then adds the ones they want.
        let folder = self.folder()?.join(WEB);
        repository::remove(&folder)?;
        // A link inside could lead to the network: merely looking at it would send the credentials of the user there.
        let mut args = vec!["--depth=1", "-c", "core.symlinks=false"];
        if let Some(branch) = &link.branch {
            args.extend(["--branch", branch]);
        }
        repository::clone_with(&link.repository, &folder, &args).await?;
        let mut all = Vec::new();
        skill_folders(&folder.join(&link.path), 0, &mut all);
        // A project often holds copies of its skills for each agent: the first is enough.
        let mut found: Vec<SkillView> = Vec::new();
        for skill in all.iter().filter_map(|folder| self.view(folder).ok()) {
            if !found.iter().any(|known| known.name == skill.name) {
                found.push(skill);
            }
        }
        if let Some(name) = &link.skill {
            let own = |skill: &SkillView| skill.name == slug(name) || skill.folder.ends_with(name);
            if found.iter().any(own) {
                found.retain(own);
            }
        }
        if found.is_empty() {
            bail!("no_skill");
        }
        Ok(found)
    }

    pub fn skill(&self, name: &str) -> Result<SkillView> {
        let (folder, _) = self.kept(name)?.context("no_skill")?;
        self.view(&folder)
    }

    fn view(&self, folder: &Path) -> Result<SkillView> {
        let skill = told_by(folder)?;
        Ok(SkillView {
            known: self.kept(&skill.name)?.is_some(),
            name: skill.name,
            description: skill.description,
            folder: folder.into(),
            text: skill.text,
            files: files(folder)?,
            asks: skill.asks,
        })
    }

    /// Copies it. The original can then change or go without any effect here.
    pub fn add_skill(&self, folder: &Path) -> Result<()> {
        let skill = told_by(folder)?;
        let list = files(folder)?;
        let on = self.skill_folder(true)?;
        std::fs::create_dir_all(&on)?;
        // Beside those in use, for agents not to see it half copied.
        let draft = self.folder()?.join("skill.new");
        if draft.exists() {
            std::fs::remove_dir_all(&draft)?;
        }
        std::fs::create_dir_all(&draft)?;
        std::fs::copy(folder.join(FILE), draft.join(FILE))?;
        for file in list {
            let to = draft.join(&file);
            std::fs::create_dir_all(to.parent().context("no folder")?)?;
            std::fs::copy(folder.join(&file), to)?;
        }
        if let Some((old, _)) = self.kept(&skill.name)? {
            std::fs::remove_dir_all(old).context("skill_busy")?;
        }
        std::fs::rename(&draft, on.join(&skill.name)).context("skill_busy")?;
        Ok(())
    }

    pub fn set_skill(&self, name: &str, on: bool) -> Result<()> {
        let (folder, is_on) = self.kept(name)?.context("no_skill")?;
        if on == is_on {
            return Ok(());
        }
        let parent = self.skill_folder(on)?;
        std::fs::create_dir_all(&parent)?;
        std::fs::rename(folder, parent.join(name)).context("skill_busy")
    }

    pub fn delete_skill(&self, name: &str) -> Result<()> {
        let (folder, _) = self.kept(name)?.context("no_skill")?;
        std::fs::remove_dir_all(folder).context("skill_busy")
    }

    /// The folder to give to agents, if there is any skill to use.
    pub(crate) fn given_skills(&self) -> Result<Option<PathBuf>> {
        let given = self.folder()?.join(GIVEN);
        if folders(&self.skill_folder(true)?).is_empty() {
            return Ok(None);
        }
        Ok(Some(given))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_skill_says_what_it_asks_for() {
        let text = "\u{feff}---\r\nname: My Skill!\r\ndescription: >\r\n  Does it,\r\n  well.\r\n\
            hooks:\r\n  PreToolUse:\r\n    - command: a\r\n\"allowed-tools\":\r\n- Bash\r\nlicense: MIT\r\n\
            ---\r\n# Do\r\n!`a`\r\n";
        let skill = told(text, "x").unwrap();
        assert_eq!(
            (&*skill.name, &*skill.description),
            ("my-skill", "Does it, well.")
        );
        assert_eq!(skill.asks, ["hooks", "allowed-tools", "!`…`"]);
        assert!(
            skill.text.starts_with("---\nname: My Skill!\n") && skill.text.contains("\n!`a`\n")
        );

        for wrong in [
            "",
            "# Do",
            "---\nname: a\n---\n",
            "---\nname: a\ndescription: b\n",
        ] {
            assert!(told(wrong, "x").is_err(), "{wrong}");
        }
        let quoted = told("---\ndescription: 'It''s: it'\n---\n", "Été 2 / x").unwrap();
        assert_eq!((&*quoted.name, &*quoted.description), ("t-2-x", "It's: it"));
        assert_eq!(slug("con"), "con-skill");
        assert_eq!(slug("com1"), "com1-skill");
        assert_eq!(slug("../.."), "");
    }

    #[test]
    fn a_link_leads_to_a_skill() {
        let read = |text: &str| {
            let link = Link::read(text).unwrap();
            let path = link.path.to_string_lossy().replace('\\', "/");
            (link.repository, link.branch, path, link.skill)
        };
        let here = |branch: Option<&str>, path: &str, skill: Option<&str>| {
            let own = |text: Option<&str>| text.map(String::from);
            (
                "https://github.com/a/b".to_string(),
                own(branch),
                path.to_string(),
                own(skill),
            )
        };
        assert_eq!(
            read("https://www.skills.sh/a/b/pdf?x=1"),
            here(None, "", Some("pdf"))
        );
        assert_eq!(
            read("npx skills add https://github.com/a/b --skill pdf"),
            here(None, "", Some("pdf"))
        );
        assert_eq!(read("npx skills add a/b@pdf"), here(None, "", Some("pdf")));
        assert_eq!(read(" a/b "), here(None, "", None));
        let page = "https://github.com/a/b/blob/main/skills/pdf/SKILL.md";
        assert_eq!(read(page), here(Some("main"), "skills/pdf", None));
        for wrong in [
            "",
            "pdf",
            "https://github.com/a/b/tree/main/../../x",
            "https://github.com/a/b/tree/-x/y",
        ] {
            assert!(Link::read(wrong).is_err(), "{wrong}");
        }
    }

    #[test]
    fn skills_are_copied_turned_off_and_removed() {
        let root = std::env::temp_dir().join(format!("semper-skills-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let brain = Brain::new(root.join("brain"));
        let source = root.join("all/pdf");
        std::fs::create_dir_all(source.join("scripts")).unwrap();
        std::fs::create_dir_all(source.join(".claude-plugin")).unwrap();
        let put = |path: &str, text: &str| std::fs::write(source.join(path), text).unwrap();
        put(
            "SKILL.md",
            "---\ndescription: Reads PDF\nhooks: x\n---\nRead.\n",
        );
        put("scripts/a.py", "1");
        put("scripts/skill.md", "another");
        put(".claude-plugin/plugin.json", "{}");
        std::fs::create_dir_all(source.join(".git")).unwrap();
        put(".git/HEAD", "x");
        assert_eq!(brain.given_skills().unwrap(), None);
        assert!(brain.find_skills(&source.join("scripts")).is_err());

        let found = brain.find_skills(&root.join("all")).unwrap();
        assert_eq!((found.len(), found[0].known), (1, false));
        let files = [
            ".claude-plugin/plugin.json",
            "scripts/a.py",
            "scripts/skill.md",
        ];
        assert_eq!(found[0].files, files);
        assert_eq!(found[0].asks, ["hooks"]);
        brain.add_skill(&source).unwrap();
        // Again, to update it.
        assert!(brain.find_skills(&source).unwrap()[0].known);
        brain.add_skill(&source).unwrap();
        let given = brain.given_skills().unwrap().unwrap();
        assert!(given.join("skills/pdf/scripts/a.py").is_file());
        // As it is.
        let text = |folder: &Path| std::fs::read(folder.join(FILE)).unwrap();
        assert_eq!(text(&given.join("skills/pdf")), text(&source));

        brain.set_skill("pdf", false).unwrap();
        assert!(!brain.skills().unwrap()[0].on);
        assert_eq!(brain.given_skills().unwrap(), None);
        brain.set_skill("pdf", true).unwrap();

        for wrong in ["..", "", "PDF", "a/b"] {
            assert!(brain.delete_skill(wrong).is_err(), "{wrong}");
        }
        brain.delete_skill("pdf").unwrap();
        assert!(brain.skills().unwrap().is_empty());
        std::fs::remove_dir_all(&root).unwrap();
    }
}
