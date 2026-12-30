//! The Git branches of a project: the one it is on, and going to another.

use std::path::{Path, PathBuf};

use anyhow::{Context, Result, bail};
use serde::Serialize;

use crate::{
    store::folder_key,
    worktree::{git, starting_point},
};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Branch {
    pub name: String,
    /// Open in another folder, such as a separate copy: Git lets nobody else go to it.
    pub elsewhere: bool,
    /// Not here yet: going to it makes one here, that follows it.
    pub online: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Branches {
    /// Or the commit, when it is on none. `None` where no copy can be made: no Git,
    /// no commit yet, or a folder Git ignores.
    pub current: Option<String>,
    /// The latest used first. One that is only online has the name of its site before it.
    pub all: Vec<Branch>,
}

pub async fn branches(folder: &Path) -> Branches {
    let current = starting_point(folder).await;
    let all = match current {
        Some(_) => list(folder).await.unwrap_or_default(),
        None => Vec::new(),
    };
    Branches { current, all }
}

/// The branch a folder is on, even before its first commit.
pub async fn current(folder: &Path) -> Option<String> {
    let args = ["symbolic-ref", "--short", "-q", "HEAD"];
    git(folder, &args, b"").await.ok()
}

async fn list(folder: &Path) -> Result<Vec<Branch>> {
    let args = [
        "for-each-ref",
        "--sort=-committerdate",
        "--format=%(refname)%09%(symref)%09%(worktreepath)",
        "refs/heads",
        "refs/remotes",
    ];
    let here = folder_key(&top(folder).await?.to_string_lossy());
    let found = git(folder, &args, b"").await?;
    let mut own = Vec::new();
    let mut online = Vec::new();
    for line in found.lines() {
        let mut parts = line.splitn(3, '\t');
        let mut next = || parts.next().unwrap_or_default();
        let (reference, link, path) = (next(), next(), next().replace('/', "\\"));
        if let Some(name) = reference.strip_prefix("refs/heads/") {
            own.push(Branch {
                name: name.into(),
                elsewhere: !path.is_empty() && folder_key(&path) != here,
                online: false,
            });
        } else if let Some(name) = reference.strip_prefix("refs/remotes/")
            && link.is_empty()
        {
            online.push(Branch {
                name: name.into(),
                elsewhere: false,
                online: true,
            });
        }
    }
    // One that is here too is the same for the user.
    online.retain(|branch| {
        let name = branch.name.split_once('/').map(|(_, name)| name);
        !own.iter().any(|known| Some(known.name.as_str()) == name)
    });
    own.append(&mut online);
    Ok(own)
}

/// The root of the repository that holds a folder.
pub(crate) async fn top(folder: &Path) -> Result<PathBuf> {
    let top = git(folder, &["rev-parse", "--show-toplevel"], b"").await?;
    Ok(top.replace('/', "\\").into())
}

/// Goes to another branch, with the changes that are not committed. Fails with
/// `changes`, and nothing is touched, if they are in the way. Nor is a file that
/// Git ignores here and has there, such as a `.env`.
pub async fn switch(folder: &Path, name: &str) -> Result<()> {
    let known = list(folder).await?;
    known
        .iter()
        .find(|branch| branch.name == name)
        .with_context(|| format!("there is no branch {name}"))?;
    let own = format!("refs/heads/{name}");
    let own = git(folder, &["show-ref", "--verify", "-q", &own], b"").await;
    let args: &[&str] = match own {
        Ok(_) => &["switch", "--no-overwrite-ignore", "--no-guess", name],
        Err(_) => &["switch", "--no-overwrite-ignore", "--track", name],
    };
    if let Err(error) = git(folder, args, b"").await {
        let status = git(folder, &["status", "--porcelain"], b"").await?;
        if !status.is_empty() {
            bail!("changes");
        }
        return Err(error);
    }
    Ok(())
}

/// Makes a branch where the folder is now, and goes to it. No file changes, and what
/// is not committed comes along. Fails with `bad_name`, or with `exists`.
pub async fn create(folder: &Path, name: &str) -> Result<()> {
    // Git also reads things such as `@{-1}` here, and answers with the branch it stands for.
    let args = ["check-ref-format", "--branch", name];
    if git(folder, &args, b"").await.ok().as_deref() != Some(name) {
        bail!("bad_name");
    }
    // Windows makes no difference between `Fix` and `fix`, and Git keeps them in files.
    let same = |branch: &Branch| {
        let known = match branch.name.split_once('/') {
            Some((_, known)) if branch.online => known,
            _ => &branch.name,
        };
        known.to_lowercase() == name.to_lowercase()
    };
    if list(folder).await?.iter().any(same) {
        bail!("exists");
    }
    git(folder, &["switch", "--no-track", "-c", name], b"").await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    async fn run(folder: &Path, args: &[&str]) {
        git(folder, args, b"").await.unwrap();
    }

    async fn names(folder: &Path) -> Vec<(String, bool)> {
        let all = branches(folder).await.all;
        let mut all: Vec<_> = all.into_iter().map(|it| (it.name, it.elsewhere)).collect();
        all.sort();
        all
    }

    async fn refused(folder: &Path, name: &str) -> String {
        create(folder, name).await.unwrap_err().to_string()
    }

    #[tokio::test]
    async fn goes_from_one_branch_to_another_without_losing_work() {
        let base = std::env::temp_dir().join(format!("semper-branch-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let project = base.join("project");
        std::fs::create_dir_all(&project).unwrap();
        assert_eq!(branches(&project).await, Branches::default());
        assert_eq!(current(&project).await, None);

        run(&project, &["init", "-q", "-b", "main"]).await;
        for (name, value) in [("user.name", "t"), ("user.email", "t@example.com")] {
            run(&project, &["config", name, value]).await;
        }
        assert_eq!(branches(&project).await, Branches::default());
        std::fs::write(project.join("a.txt"), "one").unwrap();
        run(&project, &["add", "."]).await;
        run(&project, &["commit", "-qm", "first"]).await;
        run(&project, &["switch", "-qc", "other"]).await;
        std::fs::write(project.join("a.txt"), "two").unwrap();
        run(&project, &["commit", "-qam", "second"]).await;
        let copy = base.join("copy");
        let copy = copy.to_str().unwrap();
        run(&project, &["worktree", "add", "-qb", "taken", copy]).await;
        let known = |name: &str, elsewhere| (name.to_string(), elsewhere);
        let all = [
            known("main", false),
            known("other", false),
            known("taken", true),
        ];
        assert_eq!(names(&project).await, all);

        // Work that would be lost stops it. What is not in the way comes along.
        std::fs::write(project.join("a.txt"), "three").unwrap();
        let error = switch(&project, "main").await.unwrap_err();
        assert_eq!(error.to_string(), "changes");
        assert_eq!(current(&project).await.as_deref(), Some("other"));
        run(&project, &["restore", "a.txt"]).await;
        std::fs::write(project.join("new.txt"), "new").unwrap();
        switch(&project, "main").await.unwrap();
        assert_eq!(
            std::fs::read_to_string(project.join("a.txt")).unwrap(),
            "one"
        );
        assert!(project.join("new.txt").exists());
        assert!(switch(&project, "taken").await.is_err());
        assert!(switch(&project, "--detach").await.is_err());

        // Ignored here, tracked there.
        let secret = project.join("secret.env");
        run(&project, &["switch", "-qc", "old"]).await;
        std::fs::write(&secret, "theirs").unwrap();
        run(&project, &["add", "secret.env"]).await;
        run(&project, &["commit", "-qm", "secret"]).await;
        run(&project, &["switch", "-q", "main"]).await;
        std::fs::write(project.join(".git/info/exclude"), "*.env\n").unwrap();
        std::fs::write(&secret, "mine").unwrap();
        assert!(switch(&project, "old").await.is_err());
        assert_eq!(std::fs::read_to_string(&secret).unwrap(), "mine");
        assert_eq!(current(&project).await.as_deref(), Some("main"));
        run(&project, &["branch", "-qD", "old"]).await;

        // A new one takes along what is not committed.
        for name in ["", "-", "-f", "two words", "@{-1}", "a..b", "HEAD"] {
            assert_eq!(refused(&project, name).await, "bad_name", "{name}");
        }
        assert_eq!(refused(&project, "OTHER").await, "exists");
        std::fs::write(project.join("a.txt"), "mine").unwrap();
        create(&project, "fix/été").await.unwrap();
        assert_eq!(current(&project).await.as_deref(), Some("fix/été"));
        let text = std::fs::read_to_string(project.join("a.txt")).unwrap();
        assert_eq!(text, "mine");
        run(&project, &["restore", "a.txt"]).await;
        switch(&project, "main").await.unwrap();
        run(&project, &["branch", "-qD", "fix/été"]).await;

        // Downloaded, it has the others online only.
        let clone = base.join("clone");
        let (from, to) = (project.to_str().unwrap(), clone.to_str().unwrap());
        run(&base, &["clone", "-q", from, to]).await;
        let all = [
            known("main", false),
            known("origin/other", false),
            known("origin/taken", false),
        ];
        assert_eq!(names(&clone).await, all);
        // The same as one that is only online would be mistaken for it.
        assert_eq!(refused(&clone, "Taken").await, "exists");
        switch(&clone, "origin/other").await.unwrap();
        assert_eq!(current(&clone).await.as_deref(), Some("other"));
        std::fs::remove_dir_all(&base).unwrap();
    }
}
