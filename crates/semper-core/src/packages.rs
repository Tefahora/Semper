//! What links SEMPER to an agent, when it is made of npm packages: npm brings them to this computer at the first use,
//! from where their makers publish them. SEMPER ships only their list, which names the version and the hash of each.
//! A newer version that the ACP registry names comes beside it, and serves once the agent has started with it: else the
//! one before stays.

use std::{
    path::{Path, PathBuf},
    process::Stdio,
    time::Duration,
};

use anyhow::{Context, Result, bail};
use process_wrap::tokio::CommandWrap;
use serde::Deserialize;
use tokio::{sync::Mutex, time::timeout};

use crate::{config::numbers, connectors::program, process, registry::Package};

const LIST: &str = "package-lock.json";
/// Written last, with the list: without it, or with another one, all is brought again.
const DONE: &str = "done.json";
const LONGEST: Duration = Duration::from_secs(300);

/// Two conversations may begin together.
static BRINGING: Mutex<()> = Mutex::const_new(());

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Packages {
    /// The folder that holds `package.json` and `package-lock.json`.
    pub list: String,
    /// Where they go.
    #[serde(skip)]
    pub folder: PathBuf,
}

impl Packages {
    /// Where a version of the registry goes.
    fn beside(&self, version: &str) -> PathBuf {
        let name = self.folder.file_name().unwrap_or_default();
        self.folder
            .with_file_name(format!("{}@{version}", name.to_string_lossy()))
    }

    /// The version of this package that SEMPER ships.
    fn shipped(&self, package: &str) -> Option<String> {
        let text = std::fs::read_to_string(Path::new(&self.list).join("package.json")).ok()?;
        let told: serde_json::Value = serde_json::from_str(&text).ok()?;
        Some(told["dependencies"][package].as_str()?.into())
    }

    /// The last version that worked, unless ours is newer. The others are removed: no agent runs yet.
    pub(crate) fn followed(&self, package: &str) -> Option<PathBuf> {
        let ours = numbers(&self.shipped(package)?);
        let start = format!("{}@", self.folder.file_name()?.to_string_lossy());
        let all = std::fs::read_dir(self.folder.parent()?).ok()?.flatten();
        let mut all: Vec<_> = all
            .filter_map(|entry| {
                let name = entry.file_name().into_string().ok()?;
                let good = entry.path().join(DONE).is_file();
                let version = numbers(name.strip_prefix(&start)?).filter(|_| good);
                Some((version, entry.path()))
            })
            .collect();
        all.sort();
        let last = all.pop_if(|(version, _)| *version >= ours);
        for (_, old) in all {
            let _ = std::fs::remove_dir_all(old);
        }
        last.map(|(_, folder)| folder)
    }

    /// Whether the registry has a newer one than SEMPER ships.
    pub(crate) fn is_newer(&self, package: &Package) -> bool {
        numbers(&package.version) > numbers(&self.shipped(&package.name).unwrap_or_default())
    }

    /// Brings the version of the registry, if it is newer than the one in use.
    pub(crate) async fn bring_newer(
        &self,
        package: &Package,
        used: Option<&Path>,
    ) -> Result<Option<PathBuf>> {
        let folder = self.beside(&package.version);
        if !self.is_newer(package) || used == Some(&*folder) || numbers(&package.version).is_none()
        {
            return Ok(None);
        }
        let _alone = BRINGING.lock().await;
        if folder.exists() {
            std::fs::remove_dir_all(&folder)?;
        }
        std::fs::create_dir_all(&folder)?;
        std::fs::write(folder.join("package.json"), r#"{ "private": true }"#)?;
        let wanted = format!("{}@{}", package.name, package.version);
        npm(&folder, &["install", "--save-exact", &wanted]).await?;
        Ok(Some(folder))
    }

    fn are_there(&self) -> bool {
        let list = std::fs::read(Path::new(&self.list).join(LIST));
        let done = std::fs::read(self.folder.join(DONE));
        matches!((list, done), (Ok(list), Ok(done)) if list == done)
    }

    /// Dropping the future stops npm, and the next one starts over.
    pub(crate) async fn bring(&self) -> Result<()> {
        if self.are_there() {
            return Ok(());
        }
        let _alone = BRINGING.lock().await;
        if self.are_there() {
            return Ok(());
        }
        let list = Path::new(&self.list);
        std::fs::create_dir_all(&self.folder)?;
        let done = self.folder.join(DONE);
        if done.exists() {
            std::fs::remove_file(&done)?;
        }
        for name in ["package.json", LIST] {
            std::fs::copy(list.join(name), self.folder.join(name))
                .with_context(|| format!("cannot copy {name}"))?;
        }
        // It takes the exact versions of the list, and refuses a package that is not the one it names.
        npm(&self.folder, &["ci"]).await?;
        std::fs::copy(list.join(LIST), done)?;
        Ok(())
    }
}

/// The agent started with it.
pub(crate) fn works(folder: &Path) -> Result<()> {
    Ok(std::fs::write(folder.join(DONE), "{}")?)
}

/// Another one takes its place, whatever its number: this one goes at the next start.
pub(crate) fn leave(folder: &Path) -> Result<()> {
    match std::fs::remove_file(folder.join(DONE)) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.into()),
        _ => Ok(()),
    }
}

pub(crate) fn is_ready(folder: &Path) -> bool {
    folder.join(DONE).is_file()
}

async fn npm(folder: &Path, what: &[&str]) -> Result<()> {
    let Ok(program) = program("npm") else {
        bail!("npm: link_failed");
    };
    let mut command = CommandWrap::with_new(program, |command| {
        command
            // The optional ones are a second copy of the agent: the user has theirs.
            .args(what)
            .args(["--omit=optional", "--ignore-scripts"])
            .args(["--no-audit", "--no-fund"])
            // By default, it takes more than a minute to say that there is no Internet.
            .args(["--fetch-retries=2", "--fetch-retry-mintimeout=1000"])
            .arg("--fetch-retry-maxtimeout=3000")
            .current_dir(folder)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
    });
    process::hold(&mut command);
    let mut child = command.spawn().context("npm could not be started")?;
    match timeout(LONGEST, child.wait()).await {
        Ok(Ok(status)) if status.success() => Ok(()),
        _ => bail!("npm: link_failed"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_last_version_that_worked_is_followed() {
        let base = std::env::temp_dir().join(format!("semper-followed-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let packages = Packages {
            list: base.join("list").to_string_lossy().into_owned(),
            folder: base.join("packages/one"),
        };
        std::fs::create_dir_all(&packages.list).unwrap();
        let ship = |version: &str| {
            let text = format!(r#"{{ "dependencies": {{ "@a/one": "{version}" }} }}"#);
            std::fs::write(base.join("list/package.json"), text).unwrap();
        };
        ship("0.9.0");
        std::fs::create_dir_all(&packages.folder).unwrap();
        for (version, good) in [("0.10.0", true), ("0.9.5", true), ("0.11.0", false)] {
            let folder = packages.beside(version);
            std::fs::create_dir_all(&folder).unwrap();
            if good {
                works(&folder).unwrap();
            }
        }
        let last = packages.beside("0.10.0");
        assert_eq!(packages.followed("@a/one"), Some(last.clone()));
        // Its maker took it back: an older one serves, although its number is lower.
        let older = packages.beside("0.9.7");
        std::fs::create_dir_all(&older).unwrap();
        works(&older).unwrap();
        leave(&last).unwrap();
        assert_eq!(packages.followed("@a/one"), Some(older));
        std::fs::create_dir_all(&last).unwrap();
        works(&last).unwrap();
        assert!(last.exists() && packages.folder.exists());
        assert!(!packages.beside("0.9.5").exists() && !packages.beside("0.11.0").exists());
        // SEMPER ships a newer one.
        ship("0.12.0");
        assert_eq!(packages.followed("@a/one"), None);
        assert!(!last.exists());
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[tokio::test]
    async fn packages_are_brought_once_and_again_when_the_list_changes() {
        let base = std::env::temp_dir().join(format!("semper-packages-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let list = base.join("list");
        let packages = Packages {
            list: list.to_string_lossy().into_owned(),
            folder: base.join("deep/there"),
        };
        std::fs::create_dir_all(&list).unwrap();
        // A list of nothing: npm asks the Internet for nothing.
        let write = |version: &str| {
            let head = format!(r#""name":"a","version":"{version}""#);
            let lock = format!(
                r#"{{{head},"lockfileVersion":3,"requires":true,"packages":{{"":{{{head}}}}}}}"#
            );
            std::fs::write(list.join("package.json"), format!("{{{head}}}")).unwrap();
            std::fs::write(list.join(LIST), lock).unwrap();
        };
        write("1.0.0");
        assert!(!packages.are_there());
        packages.bring().await.unwrap();
        assert!(packages.are_there());
        write("2.0.0");
        assert!(!packages.are_there());
        packages.bring().await.unwrap();
        assert!(packages.are_there());
        // What failed is not taken for done.
        std::fs::write(list.join(LIST), "{").unwrap();
        let error = packages.bring().await.unwrap_err().to_string();
        assert_eq!(error, "npm: link_failed");
        assert!(!packages.are_there());
        std::fs::remove_dir_all(&base).unwrap();
    }
}
