//! What the user already gave to one agent, outside SEMPER, and could give to all:
//! its skills and its MCP servers. Only looked at, never changed. Where they are is
//! in the file of the agent.

use std::{collections::BTreeMap, path::Path};

use anyhow::{Context, Result};
use serde::Serialize;
use serde_json::{Map, Value};

use crate::{
    brain::Brain,
    config::AgentConfig,
    connectors::{ConnectorDraft, LONGEST_NAME, Reach},
    fleet::Fleet,
    skills::{SkillView, slug},
};

/// An agent may keep more than its settings in the same file.
const LONGEST: u64 = 50_000_000;

#[derive(Debug, PartialEq, Serialize)]
pub struct FoundSkill {
    /// Name of the agent that has it.
    pub agent: String,
    #[serde(flatten)]
    pub skill: SkillView,
}

/// Without the values of its secrets: they go from the file to the vault, and the
/// interface never has them.
#[derive(Debug, PartialEq, Serialize)]
pub struct FoundConnector {
    pub agent: String,
    pub name: String,
    pub reach: Reach,
    pub secrets: Vec<String>,
}

impl Brain {
    /// Those that the user does not keep yet, once each.
    pub fn found_skills(&self, fleet: &Fleet) -> Vec<FoundSkill> {
        let mut found: Vec<FoundSkill> = Vec::new();
        for agent in fleet.all() {
            for folder in agent.own_skills() {
                for skill in self.find_skills(&folder).unwrap_or_default() {
                    if !skill.known && !found.iter().any(|it| it.skill.name == skill.name) {
                        let agent = agent.name.clone();
                        found.push(FoundSkill { agent, skill });
                    }
                }
            }
        }
        found
    }

    pub fn found_connectors(&self, fleet: &Fleet) -> Result<Vec<FoundConnector>> {
        let drafts = self.drafts(fleet)?.into_iter();
        let found = drafts.map(|(agent, draft)| FoundConnector {
            agent,
            name: draft.name,
            reach: draft.reach,
            secrets: draft.secrets.into_keys().collect(),
        });
        Ok(found.collect())
    }

    /// Keeps one of those found. `reach` is what the user saw: the file may have
    /// changed meanwhile.
    pub fn add_found_connector(&self, fleet: &Fleet, name: &str, reach: &Reach) -> Result<()> {
        let mut drafts = self.drafts(fleet)?.into_iter().map(|(_, draft)| draft);
        let draft = drafts.find(|draft| draft.name == name && draft.reach == *reach);
        self.save_connector(&draft.context("no_connector")?, false)
    }

    fn drafts(&self, fleet: &Fleet) -> Result<Vec<(String, ConnectorDraft)>> {
        let kept = self.connectors()?;
        let mut found: Vec<(String, ConnectorDraft)> = Vec::new();
        for agent in fleet.all() {
            for draft in agent.own_connectors().iter().flat_map(|file| read(file)) {
                let same = |name: &str, reach: &Reach| draft.name == name || draft.reach == *reach;
                let known = kept.iter().any(|it| same(&it.name, &it.reach))
                    || found.iter().any(|(_, it)| same(&it.name, &it.reach));
                if !known {
                    found.push((agent.name.clone(), draft));
                }
            }
        }
        Ok(found)
    }
}

impl AgentConfig {
    fn own_skills(&self) -> Vec<std::path::PathBuf> {
        self.own_paths(|own| &own.skills)
    }

    fn own_connectors(&self) -> Vec<std::path::PathBuf> {
        self.own_paths(|own| &own.connectors)
    }
}

/// The servers of a file, or none if it is not there or cannot be read.
fn read(file: &Path) -> Vec<ConnectorDraft> {
    if std::fs::metadata(file).map_or(true, |data| data.len() > LONGEST) {
        return Vec::new();
    }
    let text = std::fs::read_to_string(file).unwrap_or_default();
    let all: Option<Value> = match file.extension().is_some_and(|it| it == "toml") {
        true => toml::from_str(&text).ok(),
        false => serde_json::from_str(&plain(&text)).ok(),
    };
    all.map_or_default(|all| servers(&all, &|name| std::env::var(name).ok()))
}

/// JSON without what some agents allow in it: comments, and commas before an end.
fn plain(text: &str) -> String {
    let text = text.trim_start_matches('\u{feff}');
    let mut plain = String::with_capacity(text.len());
    let mut letters = text.chars().peekable();
    let mut quoted = false;
    while let Some(letter) = letters.next() {
        match letter {
            '\\' if quoted => {
                plain.push(letter);
                plain.extend(letters.next());
                continue;
            }
            '"' => quoted = !quoted,
            '/' if !quoted && letters.peek() == Some(&'/') => {
                while letters.next_if(|letter| *letter != '\n').is_some() {}
                continue;
            }
            '/' if !quoted && letters.peek() == Some(&'*') => {
                letters.next();
                let mut last = ' ';
                for letter in letters.by_ref() {
                    if (last, letter) == ('*', '/') {
                        break;
                    }
                    last = letter;
                }
                continue;
            }
            ']' | '}' if !quoted => {
                let end = plain.trim_end();
                if end.ends_with(',') {
                    plain.truncate(end.len() - 1);
                }
            }
            _ => {}
        }
        plain.push(letter);
    }
    plain
}

/// Agents write the same servers in nearly the same words.
fn servers(all: &Value, variable: &impl Fn(&str) -> Option<String>) -> Vec<ConnectorDraft> {
    let first = |from: &Value, names: &[&str]| {
        let mut found = names.iter().filter_map(|name| from.get(name));
        found.next().cloned().unwrap_or_default()
    };
    let list = match first(all, &["mcpServers", "mcp_servers", "mcp"]) {
        Value::Object(list) => list.into_iter().collect(),
        Value::Array(list) => list
            .into_iter()
            .map(|it| (it["name"].as_str().unwrap_or_default().to_string(), it))
            .collect::<Vec<_>>(),
        _ => Vec::new(),
    };
    let texts = |value: &Value| -> Vec<String> {
        let list = value.as_array().into_iter().flatten();
        list.filter_map(|it| it.as_str().map(Into::into)).collect()
    };
    let values = |value: Value| -> Map<String, Value> {
        match value {
            Value::Object(values) => values,
            _ => Map::new(),
        }
    };
    let made = list.into_iter().filter_map(|(name, server)| {
        let url = first(&server, &["url", "httpUrl"]);
        let mut secrets = BTreeMap::new();
        let reach = if let Some(url) = url.as_str() {
            for (name, value) in values(first(&server, &["headers", "http_headers"])) {
                secrets.insert(name, value.as_str()?.to_string());
            }
            for (name, value) in values(first(&server, &["env_http_headers"])) {
                secrets.insert(name, variable(value.as_str()?).unwrap_or_default());
            }
            if let Some(name) = server["bearer_token_env_var"].as_str() {
                let key = variable(name).unwrap_or_default();
                secrets.insert("Authorization".into(), format!("Bearer {key}"));
            }
            Reach::Address { url: url.into() }
        } else {
            for (name, value) in values(first(&server, &["env", "environment"])) {
                let value = value.as_str().map_or(value.to_string(), Into::into);
                secrets.insert(name, value);
            }
            let (command, args) = match &server["command"] {
                Value::String(command) => (command.clone(), texts(&server["args"])),
                command => {
                    let mut words = texts(command).into_iter();
                    (words.next()?, words.collect())
                }
            };
            Reach::Program { command, args }
        };
        let name = slug(&name);
        let name = name[..name.len().min(LONGEST_NAME)].trim_end_matches('-');
        let secrets = secrets.into_iter();
        Some(ConnectorDraft {
            name: name.into(),
            reach,
            secrets: secrets
                .map(|(name, value)| (name, Some(filled(&value, variable))))
                .collect(),
            account: false,
        })
    });
    made.filter(|draft| !draft.name.is_empty()).collect()
}

/// `${NAME}`, `${NAME:-other}` and `{env:NAME}` give the value of a variable. One
/// that is not set stays as it is written.
fn filled(text: &str, variable: &impl Fn(&str) -> Option<String>) -> String {
    let mut done = String::new();
    let mut rest = text;
    while let Some(at) = rest.find("${").into_iter().chain(rest.find("{env:")).min() {
        let start = if rest[at..].starts_with("${") { 2 } else { 5 };
        let Some(end) = rest[at..].find('}') else {
            break;
        };
        let inside = &rest[at + start..at + end];
        let (name, other) = match inside.split_once(":-") {
            Some((name, other)) => (name, Some(other.to_string())),
            None => (inside, None),
        };
        done.push_str(&rest[..at]);
        match variable(name).or(other) {
            Some(value) => done.push_str(&value),
            None => done.push_str(&rest[at..=at + end]),
        }
        rest = &rest[at + end + 1..];
    }
    done + rest
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Its name, what it is, and its secrets.
    type Shown = (String, String, Vec<(String, String)>);

    fn drafts(all: &Value) -> Vec<Shown> {
        let variable = |name: &str| (name == "KEY").then(|| "k".to_string());
        let shown = servers(all, &variable).into_iter().map(|draft| {
            let reach = match draft.reach {
                Reach::Program { command, args } => [vec![command], args].concat().join(" "),
                Reach::Address { url } => url,
            };
            let secrets = draft.secrets.into_iter();
            let secrets = secrets.map(|(name, value)| (name, value.unwrap()));
            (draft.name, reach, secrets.collect())
        });
        shown.collect()
    }

    fn one(name: &str, reach: &str, secrets: &[(&str, &str)]) -> Shown {
        let secrets = secrets.iter().map(|(a, b)| (a.to_string(), b.to_string()));
        (name.into(), reach.into(), secrets.collect())
    }

    #[test]
    fn each_way_to_write_a_server_is_read() {
        let json = r#"{ // mine
            "mcpServers": {
                "My_Notes": { "command": "npx", "args": ["-y", "a//b",], "env": { "K": "${KEY}", "P": 8080 } },
                /* far */ "far": { "type": "http", "url": "https://a.b/mcp", "headers": { "X": "Bearer ${NO}", "Y": "${NO:-d}" } },
                "gone": { "disabled": true },
            }, "other": "}, \" // kept", }"#;
        let all: Value = serde_json::from_str(&plain(json)).unwrap();
        assert_eq!(all["other"], "}, \" // kept");
        let notes = one("my-notes", "npx -y a//b", &[("K", "k"), ("P", "8080")]);
        let far = one(
            "far",
            "https://a.b/mcp",
            &[("X", "Bearer ${NO}"), ("Y", "d")],
        );
        let mut read = drafts(&all);
        read.sort();
        assert_eq!(read, [far, notes]);

        let words = r#"{"mcp": {"a": {"type": "local", "command": ["bun", "x"], "environment": {"K": "{env:KEY}!"}}}}"#;
        let all = serde_json::from_str(words).unwrap();
        assert_eq!(drafts(&all), [one("a", "bun x", &[("K", "k!")])]);

        let table = "[mcp_servers.a]\nurl = 'https://a.b'\nbearer_token_env_var = 'KEY'\n";
        let all = toml::from_str(table).unwrap();
        let bearer = [("Authorization", "Bearer k")];
        assert_eq!(drafts(&all), [one("a", "https://a.b", &bearer)]);

        let list =
            "[[mcp_servers]]\nname = 'a'\ntransport = 'stdio'\ncommand = 'uvx'\nargs = ['b']\n";
        let all = toml::from_str(list).unwrap();
        assert_eq!(drafts(&all), [one("a", "uvx b", &[])]);
        assert!(drafts(&Value::Null).is_empty());
    }

    #[test]
    fn what_an_agent_has_is_offered_until_it_is_kept() {
        let root = std::env::temp_dir().join(format!("semper-found-{}", std::process::id()));
        let own = root.join("own");
        std::fs::create_dir_all(own.join("skills/tidy")).unwrap();
        std::fs::create_dir_all(root.join("agents")).unwrap();
        let skill = "---\nname: tidy\ndescription: d\nallowed-tools: Bash\n---\nDo.\n";
        std::fs::write(own.join("skills/tidy/SKILL.md"), skill).unwrap();
        let start = serde_json::json!({ "npx": { "package": "one@1.0" } });
        let registry = serde_json::json!({ "agents": [{ "id": "one", "name": "One", "distribution": start }] });
        std::fs::write(root.join("agents/registry.json"), registry.to_string()).unwrap();
        let place = serde_json::json!({ "one": { "own_settings": {
            "folder": own, "files": ["s.json"], "skills": ["skills"], "connectors": ["s.json"],
        } } });
        std::fs::write(root.join("agents/extra.json"), place.to_string()).unwrap();
        let settings = r#"{"login": "private", "mcpServers": {"far": {"url": "https://a.b"}}}"#;
        std::fs::write(own.join("s.json"), settings).unwrap();
        let (fleet, problems) = Fleet::load(&root, &root.join("data"), &root);
        assert!(problems.is_empty(), "{problems:?}");
        let brain = Brain::new(root.join("brain"));

        let skills = brain.found_skills(&fleet);
        assert_eq!((&*skills[0].agent, &*skills[0].skill.name), ("One", "tidy"));
        assert_eq!(skills[0].skill.asks, ["allowed-tools"]);
        brain.add_skill(&skills[0].skill.folder).unwrap();
        assert!(brain.found_skills(&fleet).is_empty());

        let found = brain.found_connectors(&fleet).unwrap();
        assert_eq!((found.len(), &*found[0].name), (1, "far"));
        let other = Reach::Address {
            url: "https://c.d".into(),
        };
        assert!(brain.add_found_connector(&fleet, "far", &other).is_err());
        brain
            .add_found_connector(&fleet, "far", &found[0].reach)
            .unwrap();
        assert!(brain.found_connectors(&fleet).unwrap().is_empty());
        // The agent keeps its own.
        assert_eq!(
            std::fs::read_to_string(own.join("s.json")).unwrap(),
            settings
        );
        std::fs::remove_dir_all(&root).unwrap();
    }
}
