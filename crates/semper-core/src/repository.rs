//! Projects taken from the web. They go where the user wants, as Git itself would do it.

use std::{
    path::{Path, PathBuf},
    time::Duration,
};

use anyhow::{Context, Result, bail};

use process_wrap::tokio::CommandWrap;

use crate::{process, worktree};

const LONGEST: Duration = Duration::from_secs(15 * 60);
/// Sites where a repository is always an owner and a name. What follows in the
/// address is a page about it.
const TWO_PARTS: [&str; 3] = ["github.com", "codeberg.org", "bitbucket.org"];

#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Address {
    pub url: String,
    /// The user gave the address that uses their key.
    ssh: bool,
    /// Where it goes: the site, then the path there.
    parts: Vec<String>,
}

impl Address {
    /// Understands what people copy: the address of a page, the one that Git
    /// takes, or `owner/name` for GitHub.
    pub(crate) fn read(text: &str) -> Result<Self> {
        let text = text.trim();
        let ssh = text.starts_with("git@") || text.starts_with("ssh://");
        let text = match text.strip_prefix("git@") {
            Some(rest) => rest.replacen(':', "/", 1),
            None => match text.split_once("://") {
                Some(("https" | "http" | "ssh", rest)) => {
                    rest.strip_prefix("git@").unwrap_or(rest).into()
                }
                Some(_) => bail!("bad_address"),
                None => text.into(),
            },
        };
        let text = text.split(['?', '#']).next().unwrap_or_default();
        let text = text.split("/-/").next().unwrap_or_default();
        let mut parts: Vec<String> = text
            .split('/')
            .filter(|part| !part.is_empty())
            .map(Into::into)
            .collect();
        if parts.len() == 2 && !parts[0].contains('.') {
            parts.insert(0, TWO_PARTS[0].into());
        }
        if let Some(site) = parts.first_mut() {
            *site = site.to_lowercase();
            if let Some(short) = site.strip_prefix("www.") {
                *site = short.into();
            }
        }
        if parts.first().is_some_and(|s| TWO_PARTS.contains(&&**s)) {
            parts.truncate(3);
        }
        if let Some(name) = parts.last_mut()
            && let Some(short) = name.strip_suffix(".git")
        {
            *name = short.into();
        }
        // They become an address and a folder: nothing that could mean more.
        let plain = |part: &String| {
            part.starts_with(|c: char| c.is_ascii_alphanumeric() || c == '_')
                && !part.ends_with('.')
                && !part.contains("..")
                && part
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || "-_.~+".contains(c))
        };
        let site = parts.first().is_some_and(|site| site.contains('.'));
        if !site || !(3..=8).contains(&parts.len()) || !parts.iter().all(plain) {
            bail!("bad_address");
        }
        Ok(Self {
            url: format!("https://{}", parts.join("/")),
            ssh,
            parts,
        })
    }

    /// To work on it, the user signs in to the site as they usually do.
    pub(crate) fn url_to_work(&self) -> String {
        match self.ssh {
            true => format!("ssh://git@{}", self.parts.join("/")),
            false => self.url.clone(),
        }
    }

    pub(crate) fn name(&self) -> &str {
        self.parts.last().map_or_default(String::as_str)
    }
}

async fn complete(command: tokio::process::Command) -> Result<()> {
    // Git leaves the download to other programs: they must end with it.
    let mut command = CommandWrap::from(command);
    process::hold(&mut command);
    let child = command.spawn().context("Git could not be started")?;
    let output = tokio::time::timeout(LONGEST, Box::into_pin(child.wait_with_output()))
        .await
        .context("too_long")??;
    if !output.status.success() {
        let text = String::from_utf8_lossy(&output.stderr);
        let reason = text.lines().rfind(|line| line.contains("fatal:"));
        bail!("{}", reason.unwrap_or(&text).trim());
    }
    Ok(())
}

/// Takes a whole repository into `folder`, which must not exist, with the settings
/// of the user's Git, and its own window if the site asks who they are.
pub(crate) async fn clone(url: &str, folder: &Path) -> Result<()> {
    clone_with(url, folder, &[]).await
}

pub(crate) async fn clone_with(url: &str, folder: &Path, more: &[&str]) -> Result<()> {
    if folder.exists() {
        bail!("exists");
    }
    let parent = folder.parent().context("no folder")?;
    std::fs::create_dir_all(parent)?;
    let part = unfinished(folder)?;
    remove(&part)?;
    let mut args = vec![
        "-c",
        "protocol.allow=never",
        "-c",
        "protocol.https.allow=always",
        "-c",
        "protocol.ssh.allow=always",
    ];
    if cfg!(test) {
        args.extend(["-c", "protocol.file.allow=always"]);
    }
    let name = part.file_name().and_then(|name| name.to_str());
    args.extend(["clone", "-q"]);
    args.extend(more);
    args.extend(["--", url, name.context("no name")?]);
    if let Err(error) = complete(worktree::command(parent, &args)).await {
        let _ = remove(&part);
        return Err(error);
    }
    // Another program may be looking at the new files.
    for tries in 0.. {
        match std::fs::rename(&part, folder) {
            Err(_) if tries < 20 && !folder.exists() => {
                tokio::time::sleep(Duration::from_millis(100)).await;
            }
            Err(error) => {
                let _ = remove(&part);
                return Err(error).context("in_use");
            }
            Ok(()) => break,
        }
    }
    Ok(())
}

/// Where `clone` works. The name cannot be one of the user.
pub(crate) fn unfinished(folder: &Path) -> Result<PathBuf> {
    let name = folder.file_name().context("no name")?.to_string_lossy();
    Ok(folder.with_file_name(format!(".{name}.semper-download")))
}

/// Makes the folder of a new project.
pub(crate) fn make(parent: &Path, name: &str) -> Result<PathBuf> {
    const DEVICES: [&str; 4] = ["con", "prn", "aux", "nul"];
    let name = name.trim();
    let stem = name.split('.').next().unwrap_or_default().to_lowercase();
    let numbered = ["com", "lpt"].iter().any(|port| {
        let number = stem.strip_prefix(port);
        number.is_some_and(|number| number.chars().count() == 1)
    });
    if name.is_empty()
        || name.ends_with('.')
        || name.len() > 100
        || name.contains(|c: char| c.is_control() || r#"<>:"/\|?*"#.contains(c))
        || DEVICES.contains(&&*stem)
        || numbered
    {
        bail!("bad_name");
    }
    std::fs::create_dir_all(parent)?;
    let folder = parent.join(name);
    match std::fs::create_dir(&folder) {
        Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => bail!("exists"),
        other => other.with_context(|| folder.display().to_string())?,
    }
    Ok(folder)
}

/// Like `make`, with a name taken from what the user wrote: its first words, and a
/// number if there is one already.
pub(crate) fn make_from(parent: &Path, words: &str) -> Result<PathBuf> {
    const LONGEST: usize = 30;
    let mut name = String::new();
    let letters = |c: char| {
        if c.is_alphanumeric() || "'’-_".contains(c) {
            c
        } else {
            ' '
        }
    };
    let plain: String = words.chars().map(letters).collect();
    for word in plain.split_whitespace() {
        if name.chars().count() + word.chars().count() >= LONGEST {
            break;
        }
        if !name.is_empty() {
            name.push(' ');
        }
        name.push_str(word);
    }
    for number in 1.. {
        let numbered = match number {
            // What Windows refuses alone, it accepts with a number.
            1 => name.clone(),
            _ => format!(
                "{} {number}",
                if name.is_empty() { "Semper" } else { &name }
            ),
        };
        match make(parent, &numbered) {
            Err(error)
                if ["exists", "bad_name"].contains(&&*error.to_string()) && number < 1000 => {}
            other => return other,
        }
    }
    unreachable!()
}

/// Removes what a stopped download left.
pub(crate) async fn give_up(part: &Path) {
    // Git ends a little after it is told to.
    for _ in 0..20 {
        tokio::time::sleep(Duration::from_millis(100)).await;
        if remove(part).is_ok() {
            return;
        }
    }
}

/// Git marks its files as read-only, which `remove_dir_all` deals with.
pub(crate) fn remove(folder: &Path) -> Result<()> {
    match std::fs::remove_dir_all(folder) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => {
            Err(error).with_context(|| format!("cannot remove {}", folder.display()))
        }
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_addresses_that_people_copy() {
        for text in [
            "https://github.com/Owner/the.name",
            " https://www.GitHub.com/Owner/the.name.git ",
            "http://github.com/Owner/the.name/tree/main/src?tab=readme#top",
            "git@github.com:Owner/the.name.git",
            "ssh://git@github.com/Owner/the.name.git",
            "github.com/Owner/the.name/",
            "Owner/the.name",
        ] {
            let address = Address::read(text).unwrap();
            assert_eq!(address.url, "https://github.com/Owner/the.name", "{text}");
        }
        let nested = Address::read("https://gitlab.com/a/b/c/-/tree/main").unwrap();
        assert_eq!(nested.url, "https://gitlab.com/a/b/c");
        for text in [
            "",
            "name",
            "https://github.com/owner",
            "file:///c:/x/y",
            "ext::sh -c calc",
            "https://user:secret@github.com/a/b",
            "https://github.com/a/..",
            "https://github.com/../b",
            "https://github.com/a/--upload-pack=x",
            "https://github.com/a/b c",
            "https://github.com:8080/a/b",
            "C:\\a\\b",
        ] {
            assert!(Address::read(text).is_err(), "{text}");
        }
    }

    #[test]
    fn keeps_the_key_of_the_user_and_refuses_names_windows_cannot_have() {
        let address = Address::read("git@github.com:me/mine.git").unwrap();
        assert_eq!(address.url_to_work(), "ssh://git@github.com/me/mine");
        assert_eq!(address.name(), "mine");
        let address = Address::read("me/mine").unwrap();
        assert_eq!(address.url_to_work(), "https://github.com/me/mine");

        let base = std::env::temp_dir().join(format!("semper-new-{}", std::process::id()));
        let made = make(&base, " Mon projet ").unwrap();
        assert!(made.is_dir() && made.ends_with("Mon projet"));
        assert_eq!(make(&base, "mon projet").unwrap_err().to_string(), "exists");
        for name in ["", "..", "a/b", "a\\b", "c:", "nul", "COM1.txt", "a.", "a?"] {
            let error = make(&base, name).unwrap_err();
            assert_eq!(error.to_string(), "bad_name", "{name}");
        }
        remove(&base).unwrap();
    }

    #[tokio::test]
    async fn clones_a_whole_repository() {
        let base = std::env::temp_dir().join(format!("semper-repo-{}", std::process::id()));
        let _ = remove(&base);
        let source = base.join("source");
        std::fs::create_dir_all(&source).unwrap();
        let run = async |args: &[&str]| crate::worktree::git(&source, args, b"").await.unwrap();
        run(&["init", "-q", "-b", "main"]).await;
        run(&["config", "user.name", "t"]).await;
        run(&["config", "user.email", "t@example.com"]).await;
        std::fs::write(source.join("a.txt"), "one").unwrap();
        std::fs::create_dir(source.join("sub")).unwrap();
        std::fs::write(source.join("sub/Git.EXE"), "").unwrap();
        run(&["add", "-A"]).await;
        run(&["commit", "-qm", "one"]).await;

        let url = format!("file:///{}", source.display()).replace('\\', "/");
        // All its history and its programs, and never over a folder.
        let mine = base.join("mine/name");
        clone(&url, &mine).await.unwrap();
        assert!(mine.join("sub/Git.EXE").exists());
        let count = crate::worktree::git(&mine, &["rev-list", "--count", "HEAD"], b"").await;
        assert_eq!(count.unwrap(), "1");
        let again = clone(&url, &mine).await.unwrap_err();
        assert_eq!(again.to_string(), "exists");
        let nowhere = clone(&format!("{url}-nowhere"), &base.join("mine/no")).await;
        assert!(nowhere.is_err());
        assert_eq!(std::fs::read_dir(base.join("mine")).unwrap().count(), 1);

        remove(&base).unwrap();
    }
}
