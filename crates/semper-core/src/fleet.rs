//! The agents: those of the ACP registry, and any other that speaks ACP. None is connected until the user asks for it. And
//! what the user set for each. Nothing is installed here: an agent is a program of the user.

use std::{
    collections::{BTreeMap, BTreeSet},
    io::ErrorKind,
    path::{Path, PathBuf},
    sync::{Arc, Mutex, PoisonError},
};

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};

use crate::{
    config::{AgentConfig, matches},
    connectors::program,
    engine::Engine,
    files::write_whole,
    packages,
    registry::{self, Extra, Listed, Package},
    skills::slug,
    vault,
};

/// The agents that the user connected.
const FILE: &str = "connected.json";
/// The secrets of the vault are named after it, although it is no longer there.
const OLD_FILE: &str = "agents.json";
/// The one that SEMPER ships is next to the agent files, with what it does not say.
const REGISTRY: &str = "registry.json";
const EXTRA: &str = "extra.json";
const LONGEST_NAME: usize = 40;
/// What SEMPER itself sets for an agent.
const OURS: [&str; 1] = ["SEMPER*"];

/// An agent that the user can connect, whatever SEMPER knows of it.
#[derive(Debug, Clone, Serialize)]
pub struct Offered {
    pub id: String,
    pub name: String,
    pub brand: Option<String>,
    pub program: String,
    /// Null when SEMPER decides of them.
    pub args: Option<Vec<String>>,
    pub install: Option<String>,
    pub site: Option<String>,
    /// The program is on this computer.
    pub found: bool,
    /// It is there, but not what links SEMPER to it.
    pub half: bool,
}

/// What the user set, in a file. The values of the variables are in the vault.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
struct Kept {
    /// The agent it is made from. Without it, only its program is known.
    base: Option<String>,
    name: Option<String>,
    on: bool,
    /// In place of the usual one.
    program: Option<String>,
    args: Option<Vec<String>>,
    variables: Vec<String>,
    start: BTreeMap<String, String>,
}

/// All that the user can see and change of an agent.
#[derive(Debug, Clone, Serialize)]
pub struct AgentSheet {
    pub id: String,
    pub base: Option<String>,
    pub name: String,
    pub brand: Option<String>,
    /// The web page of its account.
    pub account: Option<String>,
    /// Those of who sells its models.
    pub accounts: BTreeMap<String, String>,
    pub on: bool,
    pub found: bool,
    /// The one of the user, or nothing.
    pub program: Option<String>,
    pub usual: String,
    /// Null when SEMPER decides of them.
    pub args: Option<Vec<String>>,
    pub variables: Vec<String>,
    /// How its conversations begin, by setting.
    pub start: BTreeMap<String, String>,
    pub install: Option<String>,
    /// npm brings what links it to SEMPER.
    pub links: bool,
    pub site: Option<String>,
    /// The files where the user sets it up, for SEMPER and outside it.
    pub own_files: Vec<PathBuf>,
}

/// As the user leaves it. A variable without a value keeps the one it has.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct AgentDraft {
    pub name: String,
    pub program: Option<String>,
    pub args: Option<Vec<String>>,
    pub variables: BTreeMap<String, Option<String>>,
    pub start: BTreeMap<String, String>,
}

#[derive(Clone)]
struct Link {
    package: Package,
    folder: Option<PathBuf>,
}

pub struct Fleet {
    /// Those with a file of their own: SEMPER knows more of them than how to start them.
    ours: BTreeMap<String, AgentConfig>,
    /// Those of the registry, without `ours`.
    listed: Mutex<Arc<Vec<Listed>>>,
    /// For `ours`, what the registry links them by, and the folder of the version that is followed.
    links: Mutex<BTreeMap<String, Link>>,
    /// The versions of these that were tried since SEMPER started.
    tried: tokio::sync::Mutex<BTreeSet<(String, String)>>,
    extras: BTreeMap<String, Extra>,
    shipped: PathBuf,
    /// The registry that came last from the Internet.
    came: PathBuf,
    file: PathBuf,
    old_file: PathBuf,
    /// Held while the file changes.
    writing: Mutex<()>,
}

impl Fleet {
    /// `root` holds the folder `agents`, `data` what the user set, and `heavy` what is
    /// brought from the Internet. Also returns what could not be read.
    pub fn load(root: &Path, data: &Path, heavy: &Path) -> (Self, Vec<String>) {
        let mut fleet = Self {
            ours: BTreeMap::new(),
            listed: Mutex::default(),
            links: Mutex::default(),
            tried: tokio::sync::Mutex::default(),
            extras: BTreeMap::new(),
            shipped: root.join("agents").join(REGISTRY),
            came: heavy.join(REGISTRY),
            file: data.join(FILE),
            old_file: data.join(OLD_FILE),
            writing: Mutex::default(),
        };
        let folder = root.join("agents");
        let files = match std::fs::read_dir(&folder) {
            Ok(files) => files,
            Err(error) => return (fleet, vec![format!("{}: {error}", folder.display())]),
        };
        let mut problems = Vec::new();
        for path in files.flatten().map(|file| file.path()) {
            if path.extension().is_none_or(|extension| extension != "toml") {
                continue;
            }
            let id = path.file_stem().unwrap_or_default().to_string_lossy();
            match AgentConfig::load(&path, root, heavy) {
                Ok(agent) => {
                    fleet.ours.insert(id.into_owned(), agent);
                }
                Err(error) => problems.push(format!("{error:#}")),
            }
        }
        let extra = folder.join(EXTRA);
        let extras = std::fs::read_to_string(&extra)
            .map_err(anyhow::Error::from)
            .and_then(|text| Ok(serde_json::from_str(&text)?));
        match extras {
            Ok(extras) => fleet.extras = extras,
            Err(error) => problems.push(format!("{}: {error:#}", extra.display())),
        }
        for own in fleet
            .extras
            .values_mut()
            .filter_map(|it| it.own_settings.as_mut())
        {
            if let Err(error) = own.expand(&|name| std::env::var(name).ok()) {
                problems.push(format!("{error:#}"));
            }
        }
        let kept = registry::kept(&fleet.came, &fleet.shipped);
        if let Err(error) = kept.and_then(|text| fleet.list(&text)) {
            problems.push(format!("{error:#}"));
        }
        (fleet, problems)
    }

    fn list(&self, registry: &str) -> Result<()> {
        let mut all = registry::read(registry, &self.extras)?;
        for (id, agent) in &self.ours {
            let of_it = |listed: &&Listed| agent.registry.contains(&listed.id);
            let package = all.iter().find(of_it).and_then(|it| it.package.clone());
            if let (Some(package), Some(packages)) = (package, &agent.packages) {
                let mut links = self.links.lock().unwrap_or_else(PoisonError::into_inner);
                match links.get_mut(id) {
                    Some(link) => link.package = package,
                    None => {
                        let folder = packages.followed(&package.name);
                        links.insert(id.clone(), Link { package, folder });
                    }
                }
            }
        }
        let ours = |id: &String| self.ours.values().any(|agent| agent.registry.contains(id));
        all.retain(|agent| !ours(&agent.id));
        *self.listed.lock().unwrap_or_else(PoisonError::into_inner) = Arc::new(all);
        Ok(())
    }

    fn listed(&self) -> Arc<Vec<Listed>> {
        let listed = self.listed.lock();
        listed.unwrap_or_else(PoisonError::into_inner).clone()
    }

    fn listed_one(&self, id: &str) -> Option<Listed> {
        self.listed().iter().find(|agent| agent.id == id).cloned()
    }

    /// The version of the registry for what links SEMPER to an agent, once the agent has started with it.
    /// Says whether something changed.
    pub async fn follow(&self, engine: &Engine) -> Result<bool> {
        // One at a time, and each version once: without that, one that does not start would come back at every look.
        let mut tried = self.tried.lock().await;
        let links = self
            .links
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone();
        let mut changed = false;
        for (id, kept) in self.kept()?.into_iter().filter(|(_, kept)| kept.on) {
            let base = kept.base.clone().unwrap_or_default();
            let (Some(link), Some(ours)) = (links.get(&base), self.ours.get(&base)) else {
                continue;
            };
            let Some(packages) = &ours.packages else {
                continue;
            };
            // Its maker took back the version in use.
            if let Some(old) = &link.folder
                && !packages.is_newer(&link.package)
            {
                packages::leave(old)?;
                let mut links = self.links.lock().unwrap_or_else(PoisonError::into_inner);
                if let Some(link) = links.get_mut(&base) {
                    link.folder = None;
                }
                changed = true;
                continue;
            }
            // One of its accounts is enough to know.
            let version = (base.clone(), link.package.version.clone());
            if tried.contains(&version) {
                continue;
            }
            let used = link.folder.as_deref();
            let Some(folder) = packages.bring_newer(&link.package, used).await? else {
                continue;
            };
            tried.insert(version);
            let config = self.config_by(&id, &kept, Some(&folder))?;
            if engine.works(&config).await {
                packages::works(&folder)?;
                if let Some(old) = used {
                    packages::leave(old)?;
                }
                let mut links = self.links.lock().unwrap_or_else(PoisonError::into_inner);
                if let Some(link) = links.get_mut(&base) {
                    link.folder = Some(folder);
                }
                changed = true;
            }
        }
        Ok(changed)
    }

    /// Asks for the registry of now. New agents, commands and versions come with it.
    pub async fn refresh(&self) -> Result<()> {
        let used = self.kept()?.into_values().filter_map(|kept| kept.base);
        let old = registry::kept(&self.came, &self.shipped)?;
        let new = registry::fetch(&old, &used.collect::<Vec<_>>()).await?;
        self.list(&new)?;
        Ok(write_whole(&self.came, new.as_bytes())?)
    }

    /// Every agent of the user, ready to start or not, and why some are missing.
    pub fn configs(&self) -> (BTreeMap<String, AgentConfig>, Vec<String>) {
        let mut problems = Vec::new();
        let kept = self.kept().unwrap_or_else(|error| {
            problems.push(format!("{error:#}"));
            BTreeMap::new()
        });
        let mut configs = BTreeMap::new();
        for (id, kept) in &kept {
            match self.config(id, kept) {
                Ok(config) => {
                    configs.insert(id.clone(), config);
                }
                Err(error) => problems.push(format!("{}: {error:#}", self.name(id, kept))),
            }
        }
        (configs, problems)
    }

    /// The agents of the user, then those that they could have.
    pub(crate) fn all(&self) -> Vec<AgentConfig> {
        let (mut all, _) = self.configs();
        for (id, ours) in &self.ours {
            all.entry(id.clone()).or_insert_with(|| ours.clone());
        }
        for listed in self.listed().iter() {
            all.entry(listed.id.clone())
                .or_insert_with(|| listed.config());
        }
        all.into_values().collect()
    }

    /// All those that can be connected, by name, with whether their program is there.
    pub fn offered(&self) -> Vec<Offered> {
        let ours = self.ours.iter().map(|(id, agent)| Offered {
            id: id.clone(),
            name: agent.name.clone(),
            brand: agent.brand.clone(),
            found: program(&agent.usual_program()).is_ok(),
            half: false,
            program: agent.usual_program(),
            args: None,
            install: agent.install.clone(),
            site: agent.site.clone(),
        });
        let listed = self.listed();
        let listed = listed.iter().map(|agent| {
            let usual = agent.program();
            let found = program(&usual).is_ok();
            let behind = agent.behind.as_deref();
            Offered {
                id: agent.id.clone(),
                name: agent.name.clone(),
                brand: agent.brand.clone(),
                found,
                half: !found && behind.is_some_and(|behind| program(behind).is_ok()),
                program: usual,
                args: Some(agent.args.clone()),
                install: agent.install.clone(),
                site: agent.site.clone(),
            }
        });
        let mut all: Vec<_> = ours.chain(listed).collect();
        all.sort_by_key(|agent| agent.name.to_lowercase());
        all
    }

    pub fn sheets(&self) -> Result<Vec<AgentSheet>> {
        let kept = self.kept()?;
        Ok(kept.iter().map(|(id, kept)| self.sheet(id, kept)).collect())
    }

    fn sheet(&self, id: &str, kept: &Kept) -> AgentSheet {
        let base = kept.base.as_deref().unwrap_or_default();
        let ours = self.ours.get(base);
        let known = self.listed_one(base);
        let known = known.as_ref();
        let usual = match (ours, known) {
            (Some(ours), _) => ours.usual_program(),
            (_, Some(known)) => known.program(),
            _ => String::new(),
        };
        let args = match (ours, known) {
            (Some(_), _) => None,
            (_, Some(known)) => Some(kept.args.clone().unwrap_or_else(|| known.args.clone())),
            _ => Some(kept.args.clone().unwrap_or_default()),
        };
        AgentSheet {
            id: id.into(),
            base: kept.base.clone(),
            name: self.name(id, kept),
            brand: ours
                .and_then(|agent| agent.brand.clone())
                .or_else(|| known.and_then(|agent| agent.brand.clone())),
            account: ours.and_then(|agent| agent.account.clone()),
            accounts: ours.map_or_default(|agent| agent.accounts.clone()),
            on: kept.on,
            found: program(kept.program.as_ref().unwrap_or(&usual)).is_ok(),
            program: kept.program.clone(),
            usual,
            args,
            variables: kept.variables.clone(),
            start: kept.start.clone(),
            install: ours
                .and_then(|agent| agent.install.clone())
                .or_else(|| known.and_then(|agent| agent.install.clone())),
            links: ours.is_some_and(|agent| agent.packages.is_some()),
            site: ours
                .and_then(|agent| agent.site.clone())
                .or_else(|| known.and_then(|agent| agent.site.clone())),
            own_files: self
                .config(id, kept)
                .map_or_default(|config| config.own_files()),
        }
    }

    /// One of the files where the user sets up an agent. No other can be asked for.
    pub fn own_file(&self, id: &str, path: &Path) -> Result<PathBuf> {
        let kept = self.kept()?;
        let config = self.config(id, kept.get(id).context("no_agent")?)?;
        let mut files = config.own_files().into_iter();
        files
            .find(|file| file == path)
            .context("not one of its files")
    }

    /// Connects an agent made from `base`, one that SEMPER knows or one the user has, or
    /// only from its program. Returns its id.
    pub fn add(&self, base: Option<&str>, draft: &AgentDraft) -> Result<String> {
        let _writing = self.writing.lock().unwrap_or_else(PoisonError::into_inner);
        let mut all = self.kept()?;
        // A copy of a copy is made from the same agent.
        let base = base.and_then(|base| match all.get(base) {
            Some(kept) => kept.base.clone(),
            None => Some(base.into()),
        });
        let start = match &base {
            Some(base) => base.clone(),
            None => slug(&draft.name),
        };
        if start.is_empty() {
            bail!("bad_name");
        }
        let taken = |id: &str| {
            all.contains_key(id)
                || base.as_deref() != Some(id)
                    && (self.ours.contains_key(id) || self.listed_one(id).is_some())
        };
        let numbered = (2..).map(|number| format!("{start}-{number}"));
        let mut ids = std::iter::once(start.clone()).chain(numbered);
        let id = ids.find(|id| !taken(id)).context("bad_name")?;
        let kept = Kept {
            base,
            on: true,
            ..Default::default()
        };
        self.keep(&mut all, &id, kept, draft)?;
        Ok(id)
    }

    pub fn save(&self, id: &str, draft: &AgentDraft) -> Result<()> {
        let _writing = self.writing.lock().unwrap_or_else(PoisonError::into_inner);
        let mut all = self.kept()?;
        let kept = all.get(id).context("no_agent")?.clone();
        self.keep(&mut all, id, kept, draft)
    }

    fn keep(
        &self,
        all: &mut BTreeMap<String, Kept>,
        id: &str,
        old: Kept,
        draft: &AgentDraft,
    ) -> Result<()> {
        let written = |text: &Option<String>| {
            let text = text.as_deref().unwrap_or_default().trim();
            (!text.is_empty()).then(|| text.to_string())
        };
        let base = old.base.as_deref().unwrap_or_default();
        let ours = self.ours.get(base);
        // Those that are not changed follow the registry.
        let usual = self.listed_one(base).map(|agent| agent.args);
        let name = draft.name.trim();
        if name.is_empty() || name.chars().count() > LONGEST_NAME {
            bail!("bad_name");
        }
        let kept = Kept {
            name: Some(name.into()),
            program: written(&draft.program),
            args: draft
                .args
                .clone()
                .filter(|args| ours.is_none() && usual.as_ref() != Some(args)),
            variables: draft.variables.keys().cloned().collect(),
            start: draft.start.clone(),
            base: old.base,
            on: old.on,
        };
        if kept.base.is_none() && kept.program.is_none() {
            bail!("program_missing");
        }
        if let Some(name) = &kept.program {
            program(name)?;
        }
        if kept.args.iter().flatten().any(|arg| arg.contains('\0')) {
            bail!("bad_command");
        }
        for (name, value) in &draft.variables {
            let good = |c: char| c.is_ascii_alphanumeric() || c == '_';
            let value = value.as_deref().unwrap_or_default();
            if name.is_empty() || !name.chars().all(good) || value.contains(char::is_control) {
                bail!("bad_variable");
            }
        }
        self.check_variables(&kept)?;
        // Fails before anything changes if one is missing.
        let values = draft.variables.iter().map(|(name, value)| {
            let value = match value {
                Some(value) => value.clone(),
                None => vault::read(&self.secret(id, name))?,
            };
            Ok((name, value))
        });
        for (name, value) in values.collect::<Result<Vec<_>>>()? {
            vault::keep(&self.secret(id, name), &value)?;
        }
        let gone = old.variables.into_iter();
        let gone: Vec<_> = gone.filter(|it| !kept.variables.contains(it)).collect();
        all.insert(id.into(), kept);
        self.write(all)?;
        for name in gone {
            vault::forget(&self.secret(id, &name));
        }
        Ok(())
    }

    pub fn set(&self, id: &str, on: bool) -> Result<()> {
        let _writing = self.writing.lock().unwrap_or_else(PoisonError::into_inner);
        let mut all = self.kept()?;
        all.get_mut(id).context("no_agent")?.on = on;
        self.write(&all)
    }

    /// Its conversations stay, to be read or given to another agent.
    pub fn remove(&self, id: &str) -> Result<()> {
        let _writing = self.writing.lock().unwrap_or_else(PoisonError::into_inner);
        let mut all = self.kept()?;
        let gone = all.remove(id).context("no_agent")?;
        self.write(&all)?;
        for name in gone.variables {
            vault::forget(&self.secret(id, &name));
        }
        Ok(())
    }

    fn name(&self, id: &str, kept: &Kept) -> String {
        let base = kept.base.as_deref().unwrap_or_default();
        let ours = self.ours.get(base).map(|agent| &agent.name);
        let name = kept.name.as_ref().or(ours).cloned();
        name.or_else(|| Some(self.listed_one(base)?.name))
            .unwrap_or_else(|| id.into())
    }

    fn config(&self, id: &str, kept: &Kept) -> Result<AgentConfig> {
        let base = kept.base.as_deref().unwrap_or_default();
        let links = self.links.lock().unwrap_or_else(PoisonError::into_inner);
        let folder = links.get(base).and_then(|link| link.folder.clone());
        drop(links);
        let folder = folder.filter(|folder| packages::is_ready(folder));
        self.config_by(id, kept, folder.as_deref())
    }

    /// `link`: the folder of the packages that link it, when they are not those of SEMPER.
    fn config_by(&self, id: &str, kept: &Kept, link: Option<&Path>) -> Result<AgentConfig> {
        let base = kept.base.as_deref().unwrap_or_default();
        let mut config = match self.ours.get(base) {
            Some(ours) => match link {
                Some(folder) => ours.clone().linked_by(folder),
                None => ours.clone(),
            },
            None => match self.listed_one(base) {
                Some(listed) => listed.config(),
                None if kept.base.is_none() => AgentConfig::default(),
                None => bail!("no_agent"),
            },
        };
        config.name = self.name(id, kept);
        config.off = !kept.on;
        config.start.clone_from(&kept.start);
        self.check_variables(kept)?;
        for name in &kept.variables {
            // Without its own account, it would use another one.
            let value = vault::read(&self.secret(id, name))?;
            config.env.insert(name.clone(), value);
        }
        if let Some(args) = &kept.args {
            config.args.clone_from(args);
        }
        if let Some(chosen) = &kept.program {
            config.command_or_variable(chosen);
            // npm would update another one.
            config.package = None;
        } else if !config.elsewhere.is_empty() {
            let usual = config.usual_program();
            config.command_or_variable(&usual);
        }
        Ok(config)
    }

    /// What holds an agent stays as SEMPER set it.
    fn check_variables(&self, kept: &Kept) -> Result<()> {
        let ours = kept.base.as_ref().and_then(|base| self.ours.get(base));
        for name in &kept.variables {
            let taken = OURS.iter().any(|pattern| matches(pattern, name));
            if taken || ours.is_some_and(|agent| agent.holds(name)) {
                bail!("variable_taken");
            }
        }
        Ok(())
    }

    /// Another copy of SEMPER has its own.
    fn secret(&self, agent: &str, name: &str) -> String {
        format!("Semper {} {agent} {name}", self.old_file.display())
    }

    fn kept(&self) -> Result<BTreeMap<String, Kept>> {
        read(&self.file)
    }

    fn write(&self, all: &BTreeMap<String, Kept>) -> Result<()> {
        write_whole(&self.file, serde_json::to_string_pretty(all)?.as_bytes())
            .with_context(|| format!("cannot write {}", self.file.display()))
    }
}

fn read(file: &Path) -> Result<BTreeMap<String, Kept>> {
    match std::fs::read_to_string(file) {
        // What a power cut can leave of it.
        Ok(text) if text.trim_matches(['\0', ' ', '\n']).is_empty() => Ok(BTreeMap::new()),
        Ok(text) => {
            serde_json::from_str(&text).with_context(|| format!("invalid {}", file.display()))
        }
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(BTreeMap::new()),
        Err(error) => Err(error).with_context(|| format!("cannot read {}", file.display())),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fleet(name: &str) -> (Fleet, PathBuf) {
        let folder = std::env::temp_dir().join(format!("semper-fleet-{name}"));
        let _ = std::fs::remove_dir_all(&folder);
        std::fs::create_dir_all(folder.join("agents")).unwrap();
        let ours = "name='Held'\ncommand='node'\nprogram_variable='EXE'\n\
                    registry=['held-acp']\n\
                    [env]\nEXE='cmd'\nRULE='1'";
        std::fs::write(folder.join("agents/held.toml"), ours).unwrap();
        let registry = r#"{ "agents": [
            { "id": "shell", "name": "Shell", "distribution": { "binary": {
                "windows-x86_64": { "cmd": "./cmd.exe", "args": ["acp"] } } } },
            { "id": "gone", "name": "Gone", "distribution": { "npx": { "package": "no-such-program@1.0" } } },
            { "id": "held-acp", "name": "Held", "distribution": { "npx": { "package": "held@1.0" } } }
        ] }"#;
        let extra = r#"{}"#;
        for (name, text) in [(REGISTRY, registry), (EXTRA, extra)] {
            std::fs::write(folder.join("agents").join(name), text).unwrap();
        }
        let (fleet, problems) = Fleet::load(&folder, &folder, &folder);
        assert!(problems.is_empty(), "{problems:?}");
        (fleet, folder)
    }

    fn draft(name: &str) -> AgentDraft {
        AgentDraft {
            name: name.into(),
            ..Default::default()
        }
    }

    #[test]
    fn the_list_of_agents_is_right() {
        let root = Path::new(env!("CARGO_MANIFEST_DIR")).ancestors().nth(2);
        let (fleet, problems) =
            Fleet::load(root.unwrap(), Path::new("nowhere"), Path::new("nowhere"));
        assert!(problems.is_empty(), "{problems:?}");
        let listed = fleet.listed();
        assert!(listed.len() > 40);
        for agent in listed.iter() {
            assert!(
                agent.install.is_some() || agent.site.is_some(),
                "{}",
                agent.id
            );
        }
        // What is added is about an agent that is there.
        for id in fleet.extras.keys() {
            assert!(fleet.listed_one(id).is_some(), "{id}");
        }
    }

    #[test]
    fn agents_are_added_changed_and_removed() {
        let (fleet, folder) = fleet("changes");
        let configs = || fleet.configs().0;
        // Nothing is connected by itself, and all are offered the same way.
        assert!(configs().is_empty());
        let offered: Vec<_> = fleet.offered().into_iter().map(|it| it.id).collect();
        assert_eq!(offered, ["gone", "held", "shell"]);
        assert_eq!(fleet.add(Some("held"), &draft("Held")).unwrap(), "held");

        // From the list, twice: two accounts.
        assert_eq!(fleet.add(Some("shell"), &draft("Work")).unwrap(), "shell");
        let mut home = draft("Home");
        home.variables = BTreeMap::from([("ACCOUNT".into(), Some("home".into()))]);
        assert_eq!(fleet.add(Some("shell"), &home).unwrap(), "shell-2");
        let agent = configs()["shell-2"].clone();
        assert_eq!(agent.command, "cmd");
        assert_eq!((&*agent.args[0], &*agent.env["ACCOUNT"]), ("acp", "home"));
        assert_eq!(agent.name, "Home");
        let text = std::fs::read_to_string(folder.join(FILE)).unwrap();
        assert!(text.contains("ACCOUNT") && !text.contains("\"home\""));

        // A value that is not written again stays.
        home.variables.insert("ACCOUNT".into(), None);
        home.args = Some(vec!["other".into()]);
        fleet.save("shell-2", &home).unwrap();
        let agent = configs()["shell-2"].clone();
        assert_eq!((&*agent.args[0], &*agent.env["ACCOUNT"]), ("other", "home"));

        // One of the user, and a copy of one of SEMPER, held like it.
        assert!(fleet.add(None, &draft("Mine")).is_err());
        let mut mine = draft("Mine");
        mine.program = Some("cmd".into());
        assert_eq!(fleet.add(None, &mine).unwrap(), "mine");
        let copy = fleet.add(Some("held"), &draft("Held 2")).unwrap();
        assert_eq!(configs()[&copy].command, "node");
        fleet.set("held", false).unwrap();
        assert!(configs()["held"].off);
        for id in ["held", "shell", "shell-2", "mine", &copy] {
            fleet.remove(id).unwrap();
        }
        assert!(vault::read(&fleet.secret("shell-2", "ACCOUNT")).is_err());
        assert!(configs().is_empty());

        // The name of one that SEMPER knows is not taken by another.
        let mut other = draft("Held");
        other.program = Some("cmd".into());
        assert_eq!(fleet.add(None, &other).unwrap(), "held-2");
    }

    #[test]
    fn what_holds_an_agent_cannot_be_changed() {
        let (fleet, _) = fleet("held");
        fleet.add(Some("held"), &draft("Held")).unwrap();
        for name in ["RULE", "rule", "EXE", "SEMPER_ROOT"] {
            let mut held = draft("Held");
            held.variables.insert(name.into(), Some("x".into()));
            let error = fleet.save("held", &held).unwrap_err().to_string();
            assert_eq!(error, "variable_taken", "{name}");
        }
        let mut held = draft("Held");
        held.program = Some("cmd".into());
        held.args = Some(vec!["--yes".into()]);
        fleet.save("held", &held).unwrap();
        let config = fleet.configs().0.remove("held").unwrap();
        assert_eq!((&*config.command, &*config.env["EXE"]), ("node", "cmd"));
        assert!(config.args.is_empty());
        let found = |id| fleet.offered().iter().any(|it| it.id == id && it.found);
        assert!(!found("gone") && found("shell"));
    }
}
