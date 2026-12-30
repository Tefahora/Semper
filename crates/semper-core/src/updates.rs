//! A newer version of an agent. It is the user's own program: SEMPER tells of it, and has the agent, or npm, update it when the
//! user says so. The engine sees that nobody works with it meanwhile. And a newer version of SEMPER: it only tells where it is.

use std::{process::Stdio, time::Duration};

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use tokio::{process::Command, time::timeout};

use crate::{
    config::{AgentConfig, numbers},
    connectors::program,
    process::CREATE_NO_WINDOW,
};

const ASKING: Duration = Duration::from_secs(30);
const RELEASES: Duration = Duration::from_secs(20);
const LONGEST: Duration = Duration::from_secs(600);

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct UpdateHints {
    /// The npm package that tells the latest version, however it was installed.
    pub package: String,
    /// What its program takes to update itself. `#` is the version.
    pub args: Vec<String>,
}

/// One that the user can have.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct AgentUpdate {
    pub agent: String,
    pub version: String,
}

/// A newer SEMPER, and the page that says what it brings.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Release {
    pub version: String,
    pub page: String,
}

/// `repository` is on GitHub. While it is private, GitHub says that it does not exist: nothing is offered.
pub async fn newer_release(repository: &str, installed: &str) -> Result<Option<Release>> {
    let name = repository
        .strip_prefix("https://github.com/")
        .context("not on GitHub")?;
    // Not `latest`, which leaves out what is marked as a trial.
    let address = format!("https://api.github.com/repos/{name}/releases?per_page=1");
    let client = reqwest::Client::builder().timeout(RELEASES).build()?;
    // GitHub wants a name.
    let asked = client.get(address).header("User-Agent", "semper");
    let answer = asked.send().await?;
    if answer.status() == reqwest::StatusCode::NOT_FOUND {
        return Ok(None);
    }
    let answer = answer.error_for_status()?.bytes().await?;
    Ok(release(repository, installed, &answer))
}

fn release(repository: &str, installed: &str, answer: &[u8]) -> Option<Release> {
    let answer: serde_json::Value = serde_json::from_slice(answer).ok()?;
    let tag = answer[0]["tag_name"].as_str()?;
    // It goes in an address that the user opens.
    let good = |c: char| c.is_ascii_alphanumeric() || ".-_".contains(c);
    let latest = version_in(tag).filter(|_| tag.chars().all(good))?;
    Some(Release {
        version: offered(installed, latest)?,
        page: format!("{repository}/releases/tag/{tag}"),
    })
}

/// The version to offer.
pub(crate) async fn newer(config: &AgentConfig) -> Result<Option<String>> {
    if let Some(package) = &config.package {
        let installed = package.installed().context("not from npm")?;
        return Ok(offered(&installed, package.version.clone()));
    }
    let Some(hints) = &config.update else {
        return Ok(None);
    };
    let (installed, latest) = tokio::try_join!(installed(config), latest(&hints.package))?;
    Ok(offered(&installed, latest))
}

fn offered(installed: &str, latest: String) -> Option<String> {
    (numbers(&latest) > numbers(installed)).then_some(latest)
}

pub(crate) async fn update(config: &AgentConfig, version: &str) -> Result<()> {
    if numbers(version).is_none() {
        bail!("update_failed");
    }
    // Another window may have done it.
    if numbers(&installed(config).await?) >= numbers(version) {
        return Ok(());
    }
    let mut command = if let Some(package) = &config.package {
        let mut npm = quiet("npm")?;
        npm.args(["install", "-g", &format!("{}@{version}", package.name)]);
        npm
    } else {
        let hints = config.update.as_ref().context("update_failed")?;
        let mut own = quiet(&config.usual_program())?;
        own.args(hints.args.iter().map(|arg| arg.replace('#', version)));
        own
    };
    command.stdout(Stdio::null());
    // Not held as the others are: stopped halfway, it would leave the user without the agent.
    let mut child = command.spawn().context("update_failed")?;
    let _ = timeout(LONGEST, child.wait()).await;
    // It may say that all went well and have done nothing.
    match installed(config).await {
        Ok(now) if numbers(&now) >= numbers(version) => Ok(()),
        _ => bail!("{}: update_failed", config.name),
    }
}

async fn installed(config: &AgentConfig) -> Result<String> {
    if let Some(package) = &config.package {
        return package.installed().context("not from npm");
    }
    told(quiet(&config.usual_program())?.arg("--version")).await
}

async fn latest(package: &str) -> Result<String> {
    told(quiet("npm")?.args(["view", package, "version"])).await
}

/// The first version in what a program says.
async fn told(command: &mut Command) -> Result<String> {
    let output = timeout(ASKING, command.kill_on_drop(true).output()).await??;
    version_in(&String::from_utf8_lossy(&output.stdout)).context("no version")
}

fn version_in(text: &str) -> Option<String> {
    let mut words = text.split_whitespace();
    let version = words.find(|word| word.contains('.') && numbers(word).is_some())?;
    Some(version.trim_start_matches('v').into())
}

fn quiet(name: &str) -> Result<Command> {
    let mut command = Command::new(program(name)?);
    command
        // Nothing of a project may change what it does.
        .current_dir(std::env::temp_dir())
        .creation_flags(CREATE_NO_WINDOW)
        .stdin(Stdio::null())
        .stderr(Stdio::null());
    Ok(command)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_version_is_found_in_what_a_program_says() {
        let found = |text| version_in(text);
        assert_eq!(found("2.1.352 (Claude Code)").unwrap(), "2.1.352");
        assert_eq!(found("opencode v2.6.7\n").unwrap(), "2.6.7");
        assert_eq!(found("no 1 here..."), None);
    }

    #[test]
    fn a_newer_semper_is_told_with_its_page() {
        let found = |answer: &str| release("https://github.com/a/b", "0.1.5", answer.as_bytes());
        let one = found(r#"[{ "tag_name": "v0.1.10" }]"#).unwrap();
        assert_eq!(one.version, "0.1.10");
        assert_eq!(one.page, "https://github.com/a/b/releases/tag/v0.1.10");
        for none in [
            r#"[{ "tag_name": "v0.1.5" }]"#,
            r#"[{ "tag_name": "v0.1.6/../../c" }]"#,
            r#"{ "message": "Not Found" }"#,
            "[]",
            "",
        ] {
            assert_eq!(found(none), None, "{none}");
        }
    }

    #[test]
    fn only_a_newer_version_is_offered() {
        let offer = |installed, latest: &str| offered(installed, latest.into());
        assert_eq!(offer("2.9.0", "2.10.0").unwrap(), "2.10.0");
        assert_eq!(offer("2.10.0", "2.10.0"), None);
        assert_eq!(offer("2.11.0", "2.10.0"), None);
    }
}
