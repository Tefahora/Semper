//! How a project lives, as its Git tells it: its version, and when it changed.

use std::{
    collections::HashMap,
    path::Path,
    time::{SystemTime, UNIX_EPOCH},
};

use serde::Serialize;

use crate::{files::text_inside, places::Places, worktree::git};

const MONTH: u64 = 30 * 24 * 60 * 60;

#[derive(Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Pulse {
    /// The latest tag, or what its first folder says of itself.
    pub version: Option<String>,
    /// Commits of the last 30 days.
    pub month: usize,
    /// When the last one was made, in milliseconds since 1970. `None` without Git.
    pub last: Option<u64>,
}

pub(crate) async fn pulse(places: &Places) -> Pulse {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let mut pulse = Pulse {
        version: version(places.main()).await,
        ..Pulse::default()
    };
    let others = places.others().iter().map(String::as_str);
    // The folders of one repository count together: a commit in two of them is one.
    let mut repositories = HashMap::<String, (&Path, Vec<String>)>::new();
    for root in std::iter::once("").chain(others) {
        let folder = places.folder(root);
        let place = ["rev-parse", "--show-toplevel", "--show-prefix"];
        let place = git(folder, &place, b"").await.unwrap_or_default();
        let (top, prefix) = place.split_once('\n').unwrap_or((&place, ""));
        let last = [
            "log",
            "-1",
            "--no-show-signature",
            "--format=%ct",
            "--",
            ".",
        ];
        // No Git here, or no commit yet.
        let Ok(last) = git(folder, &last, b"").await else {
            continue;
        };
        let last = last.parse().ok().map(|last: u64| last * 1000);
        pulse.last = pulse.last.max(last);
        let own = repositories.entry(top.into());
        let (_, paths) = own.or_insert((folder, Vec::new()));
        paths.push(format!(":(top,literal){prefix}"));
    }
    let since = format!("--since={}", now.saturating_sub(MONTH));
    for (folder, paths) in repositories.values() {
        let mut count = vec!["rev-list", "--count", "--no-merges", &since, "HEAD", "--"];
        count.extend(paths.iter().map(String::as_str));
        let count = git(folder, &count, b"").await.unwrap_or_default();
        pulse.month += count.parse::<usize>().unwrap_or_default();
    }
    pulse
}

async fn version(folder: &Path) -> Option<String> {
    let tag = ["describe", "--tags", "--abbrev=0"];
    if let Ok(tag) = git(folder, &tag, b"").await
        && tag.contains(|letter: char| letter.is_ascii_digit())
    {
        return Some(tag);
    }
    let read = |file: &str| text_inside(folder, file).ok();
    // What tools write before anybody chooses one.
    let chosen = |version: &str| (version != "0.0.0").then(|| version.to_string());
    let package = read("package.json")
        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
        .and_then(|value| chosen(value.get("version")?.as_str()?));
    let toml = |file: &str, places: &[&[&str]]| {
        let value: toml::Value = toml::from_str(&read(file)?).ok()?;
        let find = |place: &&[&str]| {
            let found = place.iter().try_fold(&value, |value, key| value.get(key));
            chosen(found?.as_str()?)
        };
        places.iter().find_map(find)
    };
    package
        .or_else(|| {
            let places: [&[&str]; 2] = [
                &["package", "version"],
                &["workspace", "package", "version"],
            ];
            toml("Cargo.toml", &places)
        })
        .or_else(|| toml("pyproject.toml", &[&["project", "version"]]))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn tells_what_changed_and_the_version() {
        let folder = std::env::temp_dir().join(format!("semper-pulse-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&folder);
        let app = folder.join("app");
        std::fs::create_dir_all(&app).unwrap();
        let places = Places::new(&app, &[]);
        std::fs::write(app.join("package.json"), r#"{"version":"0.0.0"}"#).unwrap();
        assert_eq!(pulse(&places).await, Pulse::default());

        std::fs::write(app.join("package.json"), r#"{"version":"1.2.0"}"#).unwrap();
        let run = async |args: &[&str]| git(&folder, args, b"").await.unwrap();
        run(&["init", "-q", "-b", "main"]).await;
        run(&["config", "user.name", "t"]).await;
        run(&["config", "user.email", "t@example.com"]).await;
        for (turn, file) in ["app/a.rs", "app/b.rs", "outside.rs"].iter().enumerate() {
            std::fs::write(folder.join(file), turn.to_string()).unwrap();
            run(&["add", "."]).await;
            run(&["commit", "-qm", "one"]).await;
        }
        let told = pulse(&places).await;
        assert_eq!(told.version.as_deref(), Some("1.2.0"));
        // Only those of its folder.
        assert_eq!(told.month, 2);
        assert!(told.last.is_some());
        // A commit in two folders of the project is one.
        let whole = Places::new(&app, &[folder.to_string_lossy().into()]);
        assert_eq!(pulse(&whole).await.month, 3);
        std::fs::remove_file(app.join("package.json")).unwrap();
        let cargo = "[package]\nversion.workspace = true\n[workspace.package]\nversion = \"3.1.0\"";
        std::fs::write(app.join("Cargo.toml"), cargo).unwrap();
        assert_eq!(pulse(&places).await.version.as_deref(), Some("3.1.0"));
        run(&["tag", "v2.0"]).await;
        assert_eq!(pulse(&places).await.version.as_deref(), Some("v2.0"));
        let _ = std::fs::remove_dir_all(&folder);
    }
}
