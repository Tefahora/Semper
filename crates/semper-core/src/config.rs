//! The file of an agent: how to start it, and what is special about it.

use std::{
    collections::BTreeMap,
    path::{Path, PathBuf},
};

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};

use crate::{connectors::program, packages::Packages, registry::Package, updates::UpdateHints};

/// One agent = one TOML file.
#[derive(Debug, Clone, Default, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AgentConfig {
    pub name: String,
    /// Whose models it runs, when they are all of the same maker. The interface shows its mark
    /// when the name of the model does not tell.
    pub brand: Option<String>,
    /// Its names in the ACP registry: this file takes their place.
    #[serde(default)]
    pub registry: Vec<String>,
    pub command: String,
    #[serde(default)]
    pub args: Vec<String>,
    /// The npm packages that link SEMPER to it, brought at the first use.
    /// `${SEMPER_PACKAGES}` is where they are.
    pub packages: Option<Packages>,
    /// Variables set for the agent, applied after `env_remove`.
    #[serde(default)]
    pub env: BTreeMap<String, String>,
    /// Inherited variables hidden from the agent. A trailing `*` matches a prefix.
    #[serde(default)]
    pub env_remove: Vec<String>,
    /// Sent as `_meta` when a session opens, for what ACP does not cover.
    #[serde(default)]
    pub meta: serde_json::Map<String, serde_json::Value>,
    /// How to know a command that goes on in the background.
    #[serde(default)]
    pub background: BackgroundHints,
    /// The tool that holds the list of tasks, when the agent does not send a plan.
    pub tasks: Option<TaskHints>,
    /// Whether the cost it tells is what the user pays. It is not with a subscription.
    #[serde(default)]
    pub tells_cost: bool,
    /// It sends several answers to choose from by itself, over ACP: it needs no tool for that, and
    /// two ways to do the same thing confuse a model. Not for one that only sends one suggestion.
    #[serde(default)]
    pub offers_choices: bool,
    /// It answers that a `/` command is over before it begins, and never tells the real end.
    #[serde(default)]
    pub early_commands: bool,
    /// How it gets the skills of the user. Without it, it has none of them.
    pub skills: Option<SkillHints>,
    /// Where the user set it up, outside SEMPER.
    pub own_settings: Option<OwnSettings>,
    /// The variable that names the program of the user, when `command` is only
    /// what links SEMPER to it.
    pub program_variable: Option<String>,
    /// Where its program can also be, when it is not at its usual place: it has several installers.
    #[serde(default)]
    pub elsewhere: Vec<String>,
    /// What npm updates, for an agent of the registry.
    #[serde(skip)]
    pub package: Option<Package>,
    /// How it is updated.
    pub update: Option<UpdateHints>,
    /// The command that installs it, for the user to run.
    pub install: Option<String>,
    pub site: Option<String>,
    /// The web page where the user sees what the account used, or its bill.
    pub account: Option<String>,
    /// The same when several sell its models: by the word before the `/` in the id of a model.
    /// Its name then begins with the one of its seller, before a `/` too.
    #[serde(default)]
    pub accounts: BTreeMap<String, String>,
    /// The user does not want it now.
    #[serde(skip)]
    pub off: bool,
    /// How the user wants its conversations to begin, by setting.
    #[serde(skip)]
    pub start: BTreeMap<String, String>,
}

/// The numbers of a version. What follows a `-` or a `+` is left out.
pub(crate) fn numbers(version: &str) -> Option<Vec<u64>> {
    let version = version.trim().trim_start_matches('v');
    let version = version.split(['-', '+']).next()?;
    version.split('.').map(|part| part.parse().ok()).collect()
}

/// Added when there are skills to give. `${SEMPER_SKILLS}` is a folder that holds
/// one named `skills`, and nothing else. It is written with `/`. In
/// `${SEMPER_SKILLS_UNIX}`, the drive is a folder: `/c/Users`.
#[derive(Debug, Clone, Default, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SkillHints {
    #[serde(default)]
    pub env: BTreeMap<String, String>,
    #[serde(default)]
    pub meta: serde_json::Map<String, serde_json::Value>,
}

/// What the user set up for an agent, outside SEMPER. The agent reads it by itself.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct OwnSettings {
    /// Names another folder, for another account.
    pub variable: Option<String>,
    pub folder: String,
    /// Those the user may change, the settings first. `a|b`: the first that exists, or the last.
    pub files: Vec<String>,
    /// Folders of skills. Like those below, inside the folder or with a whole path.
    #[serde(default)]
    pub skills: Vec<String>,
    /// Files that name MCP servers.
    #[serde(default)]
    pub connectors: Vec<String>,
}

impl OwnSettings {
    pub(crate) fn expand(&mut self, lookup: &impl Fn(&str) -> Option<String>) -> Result<()> {
        self.folder = expand(&self.folder, lookup)?;
        let places = self.skills.iter_mut().chain(&mut self.connectors);
        for value in places {
            *value = expand(value, lookup)?;
        }
        Ok(())
    }
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TaskHints {
    /// The title of its actions.
    pub tool: String,
    /// The list, as a JSON pointer in the raw input.
    pub list: String,
}

/// Where an action tells about its command. ACP says nothing of it.
#[derive(Debug, Clone, Default, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct BackgroundHints {
    /// Its output file, as a JSON pointer in `_meta`.
    pub output: Option<String>,
    /// Or the words before the path of this file, at the start of a line of the result.
    pub output_after: Option<String>,
    /// Its process, as a JSON pointer in the raw result. Needed when it does not
    /// write to the file itself.
    pub process: Option<String>,
    /// The actions, by title, after which the agent goes on by itself later. Stopping it
    /// would undo them.
    #[serde(default)]
    pub later: Vec<String>,
}

impl AgentConfig {
    /// Loads a config, expanding `${NAME}` from the environment.
    /// `${SEMPER_ROOT}` is `root`. `heavy` is for what is brought from the Internet.
    pub fn load(path: &Path, root: &Path, heavy: &Path) -> Result<Self> {
        let text = std::fs::read_to_string(path)
            .with_context(|| format!("cannot read {}", path.display()))?;
        let mut config: Self =
            toml::from_str(&text).with_context(|| format!("invalid {}", path.display()))?;
        let name = path.file_stem().unwrap_or_default();
        let packages = heavy.join("packages").join(name);
        let lookup = |name: &str| match name {
            "SEMPER_ROOT" => Some(root.to_string_lossy().into_owned()),
            "SEMPER_PACKAGES" => Some(packages.to_string_lossy().into_owned()),
            _ => std::env::var(name).ok(),
        };
        if let Some(brought) = &mut config.packages {
            brought.list = expand(&brought.list, &lookup)?;
            brought.folder = packages.clone();
        }
        config.command = expand(&config.command, &lookup)?;
        let values = config.args.iter_mut().chain(config.env.values_mut());
        for value in values.chain(&mut config.elsewhere) {
            *value = expand(value, &lookup)?;
        }
        for value in config.meta.values_mut() {
            expand_all(value, &lookup)?;
        }
        if let Some(own) = &mut config.own_settings {
            own.expand(&lookup)?;
        }
        Ok(config)
    }

    /// The same agent, linked by the packages of this folder, which are there.
    pub(crate) fn linked_by(mut self, folder: &Path) -> Self {
        if let Some(packages) = self.packages.take() {
            let (old, new) = (packages.folder.to_string_lossy(), folder.to_string_lossy());
            for arg in &mut self.args {
                *arg = arg.replace(&*old, &new);
            }
        }
        self
    }

    /// The same agent, with the skills of this folder.
    pub(crate) fn with_skills(&self, folder: &Path) -> Result<Self> {
        let mut config = self.clone();
        let Some(mut hints) = config.skills.take() else {
            return Ok(config);
        };
        let path = folder.to_string_lossy().replace('\\', "/");
        let unix = match path.split_once(':') {
            Some((drive, rest)) => format!("/{}{rest}", drive.to_ascii_lowercase()),
            None => path.clone(),
        };
        let lookup = |name: &str| match name {
            "SEMPER_SKILLS" => Some(path.clone()),
            "SEMPER_SKILLS_UNIX" => Some(unix.clone()),
            _ => std::env::var(name).ok(),
        };
        for value in hints.env.values_mut() {
            *value = expand(value, &lookup)?;
        }
        for value in hints.meta.values_mut() {
            expand_all(value, &lookup)?;
        }
        config.env.extend(hints.env);
        merge(&mut config.meta, hints.meta);
        Ok(config)
    }

    /// The files where the user sets it up, there or not.
    pub fn own_files(&self) -> Vec<PathBuf> {
        self.own_paths(|own| &own.files)
    }

    pub(crate) fn own_paths(&self, which: impl Fn(&OwnSettings) -> &Vec<String>) -> Vec<PathBuf> {
        let Some(own) = &self.own_settings else {
            return Vec::new();
        };
        let name = own.variable.as_ref();
        let inherited = |name: &String| std::env::var(name).ok().filter(|_| !self.hides(name));
        let other = name.and_then(|name| self.env.get(name).cloned().or_else(|| inherited(name)));
        let folder = other.unwrap_or_else(|| own.folder.clone());
        // One way to write the separators.
        let folder: PathBuf = Path::new(&folder).components().collect();
        let files = which(own).iter().filter_map(|names| {
            let mut paths = names.split('|').map(|name| folder.join(name));
            paths
                .clone()
                .find(|path| path.is_file())
                .or(paths.next_back())
        });
        files.collect()
    }

    /// The program of the user, as this file names it, or where it is.
    pub(crate) fn usual_program(&self) -> String {
        let variable = self.program_variable.as_ref();
        let named = variable.and_then(|name| self.env.get(name));
        let named = named.unwrap_or(&self.command);
        if program(named).is_ok() {
            return named.clone();
        }
        let mut others = self.elsewhere.iter().filter(|path| program(path).is_ok());
        others.next().unwrap_or(named).clone()
    }

    pub(crate) fn command_or_variable(&mut self, program: &str) {
        match &self.program_variable {
            Some(name) => {
                self.env.insert(name.clone(), program.into());
            }
            None => self.command = program.into(),
        }
    }

    /// Whether this file decides of a variable.
    pub(crate) fn holds(&self, variable: &str) -> bool {
        let skills = self.skills.iter().flat_map(|skills| skills.env.keys());
        let mut names = self.env.keys().chain(skills);
        names.any(|name| name.eq_ignore_ascii_case(variable))
    }

    pub(crate) fn hides(&self, variable: &str) -> bool {
        self.env_remove
            .iter()
            .any(|pattern| matches(pattern, variable))
    }
}

/// A trailing `*` matches a prefix. Windows variable names are case-insensitive.
pub(crate) fn matches(pattern: &str, variable: &str) -> bool {
    let (pattern, variable) = (pattern.to_ascii_uppercase(), variable.to_ascii_uppercase());
    match pattern.strip_suffix('*') {
        Some(prefix) => variable.starts_with(prefix),
        None => variable == pattern,
    }
}

/// Objects are merged, the rest is replaced.
fn merge(
    into: &mut serde_json::Map<String, serde_json::Value>,
    from: serde_json::Map<String, serde_json::Value>,
) {
    for (key, value) in from {
        match (into.get_mut(&key), value) {
            (Some(serde_json::Value::Object(old)), serde_json::Value::Object(new)) => {
                merge(old, new);
            }
            (_, value) => {
                into.insert(key, value);
            }
        }
    }
}

fn expand_all(
    value: &mut serde_json::Value,
    lookup: &dyn Fn(&str) -> Option<String>,
) -> Result<()> {
    match value {
        serde_json::Value::String(text) => *text = expand(text, lookup)?,
        serde_json::Value::Array(items) => {
            for item in items {
                expand_all(item, lookup)?;
            }
        }
        serde_json::Value::Object(fields) => {
            for field in fields.values_mut() {
                expand_all(field, lookup)?;
            }
        }
        _ => {}
    }
    Ok(())
}

fn expand(text: &str, lookup: &dyn Fn(&str) -> Option<String>) -> Result<String> {
    let mut out = String::new();
    let mut rest = text;
    while let Some(start) = rest.find("${") {
        out.push_str(&rest[..start]);
        let after = &rest[start + 2..];
        let Some(end) = after.find('}') else {
            bail!("unclosed variable in {text:?}");
        };
        let name = &after[..end];
        out.push_str(&lookup(name).with_context(|| format!("unknown variable {name}"))?);
        rest = &after[end + 1..];
    }
    out.push_str(rest);
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn expands_known_variables_and_rejects_unknown_ones() {
        let lookup = |name: &str| (name == "A").then(|| "x".to_string());
        assert_eq!(expand("1${A}2${A}", &lookup).unwrap(), "1x2x");
        assert!(expand("${B}", &lookup).is_err());
        assert!(expand("${A", &lookup).is_err());
        let mut meta = serde_json::json!({ "list": ["${A}/b", 1] });
        expand_all(&mut meta, &lookup).unwrap();
        assert_eq!(meta, serde_json::json!({ "list": ["x/b", 1] }));
    }

    #[test]
    fn skills_are_given_as_the_agent_wants_them() {
        let config: AgentConfig = toml::from_str(
            "name='a'\ncommand='b'\n[skills]\nenv.S='[\"${SEMPER_SKILLS}/skills\"]'\n\
             meta.o=['${SEMPER_SKILLS}','${SEMPER_SKILLS_UNIX}']",
        )
        .unwrap();
        let config = config.with_skills(Path::new("C:\\a\\b")).unwrap();
        assert_eq!(config.env["S"], "[\"C:/a/b/skills\"]");
        assert_eq!(config.meta["o"], serde_json::json!(["C:/a/b", "/c/a/b"]));
    }

    #[test]
    fn an_agent_is_found_where_its_other_installer_puts_it() {
        let here = std::env::current_exe()
            .unwrap()
            .to_string_lossy()
            .into_owned();
        let mut config = AgentConfig {
            program_variable: Some("P".into()),
            env: BTreeMap::from([("P".into(), r"C:\no\such.cmd".into())]),
            elsewhere: vec![r"C:\no\other.exe".into(), here.clone()],
            ..Default::default()
        };
        assert_eq!(config.usual_program(), here);
        // Nowhere: its usual place is the one to tell.
        config.elsewhere.pop();
        assert_eq!(config.usual_program(), r"C:\no\such.cmd");
    }

    #[test]
    fn the_settings_of_the_user_are_those_of_the_account() {
        let base = std::env::temp_dir().join(format!("semper-own-{}", std::process::id()));
        let mut config = AgentConfig {
            own_settings: Some(OwnSettings {
                variable: Some("HOME_OF".into()),
                folder: base.join("a").to_string_lossy().into_owned(),
                files: vec!["s.jsonc|s.json".into(), "R.md".into()],
                ..Default::default()
            }),
            ..Default::default()
        };
        let files = |folder: &str, name: &str| {
            let folder = base.join(folder);
            vec![folder.join(name), folder.join("R.md")]
        };
        assert_eq!(config.own_files(), files("a", "s.json"));
        std::fs::create_dir_all(base.join("a")).unwrap();
        std::fs::write(base.join("a/s.jsonc"), "{}").unwrap();
        assert_eq!(config.own_files(), files("a", "s.jsonc"));
        let other = base.join("b").to_string_lossy().into_owned();
        config.env.insert("HOME_OF".into(), other);
        assert_eq!(config.own_files(), files("b", "s.json"));
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn hides_exact_names_and_prefixes() {
        let config: AgentConfig =
            toml::from_str("name='a'\ncommand='b'\nenv_remove=['FOO_*','BAR']").unwrap();
        assert!(config.hides("foo_token"));
        assert!(config.hides("BAR"));
        assert!(!config.hides("BARN"));
    }
}
