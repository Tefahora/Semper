//! The official list of the agents that speak ACP: what each one is called, how to start it, and its last version. SEMPER ships a
//! copy, and asks for the new one when there is the Internet. `extra.json` adds the little that it does not say.

use std::{
    collections::BTreeMap,
    path::{Path, PathBuf},
    time::Duration,
};

use anyhow::{Context, Result, bail};
use serde::Deserialize;
use serde_json::Value;

use crate::config::{AgentConfig, OwnSettings};

const ADDRESS: &str = "https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json";
const PATIENCE: Duration = Duration::from_secs(20);
const HERE: &str = "windows-x86_64";

/// What the registry does not say, by its name in there.
#[derive(Debug, Clone, Default, PartialEq, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub(crate) struct Extra {
    brand: Option<String>,
    /// When its name cannot be told from the registry, or when it has other installers.
    program: Option<String>,
    /// For who does not come from npm. The user runs it.
    install: Option<String>,
    /// The program of the user, when the registry names only what links it to ACP.
    behind: Option<String>,
    /// The npm package of that program, if the link does not bring it.
    with: Option<String>,
    /// Only files found in the official documentation.
    pub own_settings: Option<OwnSettings>,
}

/// What npm installs, and the version that the registry gives.
#[derive(Debug, Clone, PartialEq)]
pub struct Package {
    pub name: String,
    pub version: String,
}

/// One of the registry.
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Listed {
    pub id: String,
    pub name: String,
    pub brand: Option<String>,
    program: String,
    pub args: Vec<String>,
    env: BTreeMap<String, String>,
    pub package: Option<Package>,
    pub install: Option<String>,
    pub site: Option<String>,
    pub behind: Option<String>,
    own_settings: Option<OwnSettings>,
}

#[derive(Deserialize)]
struct Entry {
    id: String,
    name: String,
    website: Option<String>,
    repository: Option<String>,
    distribution: Distribution,
}

#[derive(Deserialize)]
struct Distribution {
    #[serde(default)]
    binary: BTreeMap<String, Start>,
    npx: Option<Start>,
    uvx: Option<Start>,
}

#[derive(Deserialize)]
struct Start {
    /// `name@version`, or `name==version`.
    #[serde(default)]
    package: String,
    #[serde(default)]
    cmd: String,
    #[serde(default)]
    args: Vec<String>,
    #[serde(default)]
    env: BTreeMap<String, String>,
}

impl Listed {
    /// The program that starts it: what its package says once it is installed.
    pub fn program(&self) -> String {
        let installed = self.package.as_ref().and_then(Package::program);
        installed.unwrap_or_else(|| self.program.clone())
    }

    pub fn config(&self) -> AgentConfig {
        AgentConfig {
            name: self.name.clone(),
            brand: self.brand.clone(),
            command: self.program(),
            args: self.args.clone(),
            env: self.env.clone(),
            own_settings: self.own_settings.clone(),
            package: self.package.clone(),
            ..Default::default()
        }
    }
}

impl Package {
    /// The names go in a command: nothing else than a name and a version passes.
    fn read(text: &str) -> Option<Self> {
        let cut = text
            .split_once("==")
            .or_else(|| text.rsplit_once('@').filter(|(name, _)| !name.is_empty()));
        let (name, version) = cut.unwrap_or((text, ""));
        let good = |c: char| c.is_ascii_alphanumeric() || "@/._-+".contains(c);
        let starts = name.starts_with(|c: char| c.is_ascii_alphanumeric() || c == '@');
        // It is also the name of a folder.
        let starts = starts && !version.contains('/');
        (starts && text.chars().all(|c| good(c) || c == '=')).then(|| Self {
            name: name.into(),
            version: version.into(),
        })
    }

    /// Without the `@maker/`.
    fn short(&self) -> &str {
        self.name.rsplit('/').next().unwrap_or(&self.name)
    }

    /// What its own file says, where npm keeps what is installed for the user: beside the programs.
    fn told(&self) -> Option<Value> {
        let path = std::env::var_os("PATH")?;
        let mut files = std::env::split_paths(&path)
            .filter(|folder| folder.is_absolute())
            .map(|folder| folder.join("node_modules").join(&self.name))
            .map(|folder| folder.join("package.json"));
        let text = files.find_map(|file| std::fs::read_to_string(file).ok())?;
        serde_json::from_str(&text).ok()
    }

    pub(crate) fn installed(&self) -> Option<String> {
        Some(self.told()?["version"].as_str()?.into())
    }

    /// As npx chooses it: the only one, or the one with the name of the package.
    fn program(&self) -> Option<String> {
        match &self.told()?["bin"] {
            Value::String(_) => Some(self.short().into()),
            Value::Object(all) if all.len() == 1 => all.keys().next().cloned(),
            Value::Object(all) => all.contains_key(self.short()).then(|| self.short().into()),
            _ => None,
        }
    }
}

/// The name that a downloaded program has once installed: `./x/pool-windows-amd64.exe` is `pool`.
fn plain(cmd: &str) -> String {
    let name = cmd.rsplit(['/', '\\']).next().unwrap_or_default();
    let name = name.trim_end_matches(".exe").trim_end_matches(".cmd");
    let end = name.find("-win").or_else(|| name.find("_win"));
    name[..end.unwrap_or(name.len())].into()
}

fn listed(entry: Entry, extra: &Extra) -> Option<Listed> {
    let Distribution { binary, npx, uvx } = entry.distribution;
    let npm = npx.as_ref().and_then(|start| Package::read(&start.package));
    let uv = uvx.as_ref().and_then(|start| Package::read(&start.package));
    let mut binary = binary;
    let binary = binary.remove(HERE).or_else(|| binary.into_values().next());
    let install = match (&npm, &uv) {
        (Some(npm), _) => {
            let with = extra.with.iter().map(String::as_str);
            let all: Vec<_> = with.chain([&*npm.name]).collect();
            Some(format!("npm install -g {}", all.join(" ")))
        }
        (_, Some(uv)) => Some(format!("uv tool install {}", uv.name)),
        _ => None,
    };
    let guess = match npm.as_ref().or(uv.as_ref()) {
        Some(package) => package.short().into(),
        None => plain(&binary.as_ref()?.cmd),
    };
    let program = extra.program.clone().unwrap_or(guess);
    if program.is_empty() || program.contains(['/', '\\', ':', ' ']) {
        return None;
    }
    let start = npx.or(uvx).or(binary)?;
    let web = |site: &String| site.starts_with("https://");
    Some(Listed {
        id: entry.id,
        name: entry.name,
        brand: extra.brand.clone(),
        program,
        args: start.args,
        env: start.env,
        package: npm,
        install: extra.install.clone().or(install),
        site: entry.website.or(entry.repository).filter(web),
        behind: extra.behind.clone(),
        own_settings: extra.own_settings.clone(),
    })
}

/// One that SEMPER cannot read is left out, the others stay.
pub(crate) fn read(text: &str, extras: &BTreeMap<String, Extra>) -> Result<Vec<Listed>> {
    let none = Extra::default();
    let all: Vec<_> = entries(&serde_json::from_str(text)?)?
        .iter()
        .filter_map(|entry| serde_json::from_value::<Entry>(entry.clone()).ok())
        .filter_map(|entry| {
            let extra = extras.get(&entry.id).unwrap_or(&none);
            listed(entry, extra)
        })
        .collect();
    if all.is_empty() {
        bail!("no agent in the registry");
    }
    Ok(all)
}

fn entries(registry: &Value) -> Result<&Vec<Value>> {
    registry["agents"].as_array().context("not a registry")
}

/// The one of now. Those of `used` that it no longer has stay as `old` tells of them: the user works with them.
pub(crate) async fn fetch(old: &str, used: &[String]) -> Result<String> {
    let client = reqwest::Client::builder().timeout(PATIENCE).build()?;
    let answer = client.get(ADDRESS).send().await?.error_for_status()?;
    with_used(&answer.bytes().await?, old, used)
}

fn with_used(new: &[u8], old: &str, used: &[String]) -> Result<String> {
    let mut new: Value = serde_json::from_slice(new)?;
    let old: Value = serde_json::from_str(old)?;
    let there = |id: &Value| entries(&new).is_ok_and(|all| all.iter().any(|it| it["id"] == *id));
    let gone = entries(&old)?.iter().filter(|it| {
        let id = &it["id"];
        used.iter().any(|used| id == used) && !there(id)
    });
    let gone: Vec<_> = gone.cloned().collect();
    let all = new["agents"].as_array_mut().context("not a registry")?;
    all.extend(gone);
    Ok(serde_json::to_string(&new)?)
}

/// The last one that came, or the one that SEMPER ships.
pub(crate) fn kept(came: &Path, shipped: &PathBuf) -> Result<String> {
    let good = |text: &String| read(text, &BTreeMap::new()).is_ok();
    match std::fs::read_to_string(came).ok().filter(good) {
        Some(text) => Ok(text),
        None => std::fs::read_to_string(shipped)
            .with_context(|| format!("cannot read {}", shipped.display())),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_program_is_told_from_the_registry() {
        let text = r#"{ "agents": [
            { "id": "a", "name": "A", "website": "https://a.b", "distribution": {
                "npx": { "package": "@a/tool@1.2.3", "args": ["--acp"], "env": { "X": "1" } } } },
            { "id": "b", "name": "B", "distribution": { "binary": {
                "linux-x86_64": { "cmd": "./b" },
                "windows-x86_64": { "cmd": "./x\\b-tool-windows-amd64.exe", "args": ["acp"] } } } },
            { "id": "c", "name": "C", "distribution": { "uvx": { "package": "c-acp==0.1" } } },
            { "id": "d", "name": "D", "distribution": { "npx": { "package": "d & calc" } } },
            { "id": "e", "surprise": true }
        ] }"#;
        let extra = r#"{ "a": { "with": "a-cli", "behind": "a" } }"#;
        let all = read(text, &serde_json::from_str(extra).unwrap()).unwrap();
        let told = |at: usize| (&*all[at].program, all[at].install.as_deref());
        assert_eq!(told(0), ("tool", Some("npm install -g a-cli @a/tool")));
        assert_eq!((&*all[0].args[0], &*all[0].env["X"]), ("--acp", "1"));
        assert_eq!(all[0].package.as_ref().unwrap().version, "1.2.3");
        assert_eq!(told(1), ("b-tool", None));
        assert_eq!(told(2), ("c-acp", Some("uv tool install c-acp")));
        assert_eq!(all.len(), 3);
        assert!(read(r#"{ "agents": [] }"#, &BTreeMap::new()).is_err());
    }

    #[test]
    fn an_agent_in_use_does_not_go_with_the_registry() {
        let old = r#"{ "agents": [{ "id": "a" }, { "id": "b" }, { "id": "c" }] }"#;
        let new = br#"{ "agents": [{ "id": "c", "new": 1 }] }"#;
        let text = with_used(new, old, &["a".into(), "c".into()]).unwrap();
        let all: Value = serde_json::from_str(&text).unwrap();
        assert_eq!(
            all["agents"],
            serde_json::json!([{ "id": "c", "new": 1 }, { "id": "a" }])
        );
    }
}
