//! Brings the commits of a separate copy into the project. Everything is worked
//! out first, without touching a file: the merge only runs if it can be whole, in
//! every repository. If one fails all the same, the others go back as they were.

use std::path::{Path, PathBuf};

use anyhow::{Context, Result, bail};
use serde::Serialize;

use crate::worktree::{self, SeparateCopy, Worktree, git, run};

/// What bringing the work of a copy into the project would do, in one repository.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct MergePlan {
    /// The root of the repository.
    pub folder: String,
    /// The branch of the project that would receive the work.
    pub into: String,
    /// The branch the copy started from, when it is another one: its commits come too.
    pub started: Option<String>,
    /// Its commit now, and the one to bring. The merge is refused if one moved.
    pub from: String,
    pub to: String,
    pub commits: usize,
    /// What would change in the project.
    pub files: Vec<MergeFile>,
    /// Files changed differently on both sides. Then `files` is empty.
    pub conflicts: Vec<String>,
    /// Files of the project with work outside Git that the merge would touch.
    pub blocked: Vec<String>,
    /// Files of the copy that are in no commit, so not brought.
    pub uncommitted: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct MergeFile {
    pub path: String,
    /// Lines. `None` for a file that is not text.
    pub added: Option<usize>,
    pub removed: Option<usize>,
}

impl MergePlan {
    fn is_stuck(&self) -> bool {
        !self.conflicts.is_empty() || !self.blocked.is_empty()
    }
}

/// One for each repository of the copy.
pub async fn plan(copy: &SeparateCopy) -> Result<Vec<MergePlan>> {
    let mut plans = Vec::new();
    for worktree in &copy.worktrees {
        plans.push(plan_one(worktree, copy).await?);
    }
    Ok(plans)
}

async fn plan_one(copy: &Worktree, whole: &SeparateCopy) -> Result<MergePlan> {
    let top = top(copy).await?;
    let into = git(&top, &["symbolic-ref", "--short", "-q", "HEAD"], b"").await;
    let from = commit(&top, "HEAD").await?;
    // The agent may have changed branch in its copy.
    let to = match copy.root.exists() {
        true => commit(&copy.root, "HEAD").await?,
        false => match commit(&top, &format!("refs/heads/{}", copy.branch)).await {
            Ok(tip) => tip,
            // Removed with its copy, as nothing was committed there.
            Err(_) => from.clone(),
        },
    };
    let range = format!("{from}..{to}");
    let commits = git(&top, &["rev-list", "--count", &range], b"").await?;
    let commits = commits.parse()?;
    let into = match into {
        Ok(into) => into,
        // Nothing would change there: it does not matter.
        Err(_) if commits == 0 => from.chars().take(7).collect(),
        Err(_) => bail!("{} is not on a branch", top.display()),
    };
    let mut plan = MergePlan {
        folder: top.to_string_lossy().into_owned(),
        started: copy.from.clone().filter(|from| *from != into),
        into,
        commits,
        files: Vec::new(),
        conflicts: Vec::new(),
        blocked: Vec::new(),
        uncommitted: worktree::unsaved_in(copy, whole).await?.files,
        from,
        to,
    };
    if plan.commits == 0 {
        return Ok(plan);
    }

    // Merges in memory. Answers 1 when there are conflicts.
    let args = [
        "merge-tree",
        "--write-tree",
        "--name-only",
        "--no-messages",
        "-z",
        &plan.from,
        &plan.to,
    ];
    let merged = run(&top, &args, b"").await?;
    if !matches!(merged.status.code(), Some(0 | 1)) {
        bail!("{}", String::from_utf8_lossy(&merged.stderr).trim());
    }
    let output = String::from_utf8(merged.stdout)?;
    let mut parts = output.split('\0').filter(|part| !part.is_empty());
    let tree = parts.next().context("Git gave no result")?.to_string();
    if !merged.status.success() {
        plan.conflicts = parts.map(Into::into).collect();
        return Ok(plan);
    }

    let args = [
        "diff",
        "--numstat",
        "-z",
        "--no-renames",
        "--no-ext-diff",
        "--no-relative",
        &plan.from,
        &tree,
    ];
    let changes = git(&top, &args, b"").await?;
    for line in changes.split('\0').filter(|line| !line.is_empty()) {
        let mut parts = line.splitn(3, '\t');
        let mut next = || parts.next().context("unreadable answer from Git");
        let (added, removed) = (next()?.parse().ok(), next()?.parse().ok());
        plan.files.push(MergeFile {
            path: next()?.into(),
            added,
            removed,
        });
    }
    plan.blocked = blocked(&top, &plan).await?;
    Ok(plan)
}

/// Files of the project that a merge would overwrite, or that make Git refuse.
async fn blocked(top: &Path, plan: &MergePlan) -> Result<Vec<String>> {
    let forward = ["merge-base", "--is-ancestor", &plan.from, &plan.to];
    let forward = run(top, &forward, b"").await?.status.success();
    let args = ["status", "--porcelain", "-z", "--no-renames", "-uall"];
    let status = git(top, &args, b"").await?;
    let mut blocked: Vec<String> = Vec::new();
    for line in status.split('\0').filter(|line| line.len() > 3) {
        let path = &line[3..];
        let staged = !line.starts_with([' ', '?']);
        if (staged && !forward) || plan.files.iter().any(|file| file.path == path) {
            blocked.push(path.into());
        }
    }
    // Git overwrites ignored files without a word: a new file must be new.
    let args = [
        "ls-tree",
        "-r",
        "-z",
        "--name-only",
        "--full-tree",
        &plan.from,
    ];
    let known = git(top, &args, b"").await?;
    let known: std::collections::HashSet<_> = known.split('\0').collect();
    for file in &plan.files {
        let new = !known.contains(file.path.as_str());
        if new
            && !blocked.contains(&file.path)
            && std::fs::symlink_metadata(top.join(&file.path)).is_ok()
        {
            blocked.push(file.path.clone());
        }
        // So does a file where the work has a folder.
        let parents = file.path.match_indices('/').map(|(at, _)| &file.path[..at]);
        let taken = parents.into_iter().find(|parent| {
            let data = std::fs::symlink_metadata(top.join(parent));
            data.is_ok_and(|data| !data.is_dir()) && !known.contains(parent)
        });
        if let Some(taken) = taken.filter(|_| new)
            && !blocked.iter().any(|one| one == taken)
        {
            blocked.push(taken.into());
        }
    }
    Ok(blocked)
}

/// Does what `plan` said, for the same commits, `from` and `to` of each. Fails
/// with `moved` when the plan is no longer true. The project is then as it was.
pub async fn merge(copy: &SeparateCopy, agreed: &[(String, String)]) -> Result<()> {
    let plans = plan(copy).await?;
    let same = |(plan, (from, to)): (&MergePlan, &(String, String))| {
        plan.from == *from && plan.to == *to && !plan.is_stuck()
    };
    if plans.len() != agreed.len()
        || !plans.iter().zip(agreed).all(same)
        || plans.iter().all(|plan| plan.commits == 0)
    {
        bail!("moved");
    }
    let work: Vec<_> = plans
        .iter()
        .zip(&copy.worktrees)
        .filter(|(plan, _)| plan.commits > 0)
        .collect();
    for (plan, _) in &work {
        if merging(Path::new(&plan.folder)).await {
            bail!("a merge is already in progress in {}", plan.folder);
        }
    }
    for (index, (plan, worktree)) in work.iter().enumerate() {
        let Err(mut error) = merge_one(worktree, plan).await else {
            continue;
        };
        for (done, _) in work[..index].iter().rev() {
            if let Err(kept) = go_back(done).await {
                error = error.context(format!(
                    "{} has the work, and could not go back: {kept:#}",
                    done.folder
                ));
            }
        }
        return Err(error.context(format!("{} could not be merged", plan.folder)));
    }
    Ok(())
}

async fn merge_one(copy: &Worktree, plan: &MergePlan) -> Result<()> {
    let top = Path::new(&plan.folder);
    let message = format!("Merge branch '{}'", copy.branch);
    let args = [
        "merge",
        "--ff",
        "--no-squash",
        "--commit",
        "--no-edit",
        "--no-autostash",
        "-m",
        &message,
        &plan.to,
    ];
    if let Err(error) = git(top, &args, b"").await {
        // A hook, or a missing name for the commit, can stop it halfway.
        if merging(top).await {
            git(top, &["merge", "--abort"], b"")
                .await
                .with_context(|| format!("{error:#}. The merge could not be undone"))?;
        }
        return Err(error);
    }
    Ok(())
}

/// Undoes a merge that was just made. The user's own work in other files stays,
/// staged or not, and Git refuses if it is in the way.
async fn go_back(plan: &MergePlan) -> Result<()> {
    let top = Path::new(&plan.folder);
    let now = commit(top, "HEAD").await?;
    // Only what was merged: someone may have committed since.
    let ours = now == plan.to || commit(top, "HEAD^2").await.is_ok_and(|tip| tip == plan.to);
    if !ours {
        bail!("it has a new commit");
    }
    git(top, &["read-tree", "-m", "-u", &now, &plan.from], b"").await?;
    git(top, &["update-ref", "HEAD", &plan.from, &now], b"").await?;
    Ok(())
}

async fn merging(top: &Path) -> bool {
    commit(top, "MERGE_HEAD").await.is_ok()
}

async fn top(copy: &Worktree) -> Result<PathBuf> {
    let project = Path::new(&copy.project);
    let top = git(project, &["rev-parse", "--show-toplevel"], b"").await?;
    Ok(top.into())
}

async fn commit(folder: &Path, name: &str) -> Result<String> {
    let name = format!("{name}^{{commit}}");
    git(folder, &["rev-parse", "--verify", "-q", &name], b"").await
}

#[cfg(test)]
mod tests {
    use super::*;

    async fn ok(folder: &Path, args: &[&str]) -> String {
        git(folder, args, b"").await.unwrap()
    }

    async fn save(folder: &Path, name: &str, text: &str) {
        std::fs::write(folder.join(name), text).unwrap();
        ok(folder, &["add", "-f", name]).await;
        ok(folder, &["commit", "-qm", name]).await;
    }

    async fn state(project: &Path) -> (String, String) {
        let status = ok(project, &["status", "--porcelain"]).await;
        (ok(project, &["rev-parse", "HEAD"]).await, status)
    }

    #[tokio::test]
    async fn merges_whole_or_not_at_all() {
        let base = std::env::temp_dir().join(format!("semper-merge-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let project = base.join("project");
        std::fs::create_dir_all(&project).unwrap();
        ok(&project, &["init", "-q", "-b", "main"]).await;
        for (name, value) in [
            ("user.name", "t"),
            ("user.email", "t@example.com"),
            ("core.autocrlf", "false"),
        ] {
            ok(&project, &["config", name, value]).await;
        }
        save(&project, ".gitignore", "*.env\n").await;
        save(&project, "a.txt", "one\n").await;
        save(&project, "b.txt", "one\n").await;
        let root = base.join("copies");
        let mut copy = worktree::create(
            &root,
            &[project.to_str().unwrap().into()],
            1,
            &Default::default(),
        )
        .await
        .unwrap();
        let work = PathBuf::from(&copy.folders[0].to);
        let plan = async |copy: &SeparateCopy| -> Result<MergePlan> {
            super::plan(copy).await.map(|mut plans| plans.remove(0))
        };
        let merge = async |copy: &SeparateCopy, from: &String, to: &String| {
            super::merge(copy, &[(from.clone(), to.clone())]).await
        };

        // Nothing committed: nothing to bring, but it is said.
        std::fs::write(work.join("a.txt"), "two\n").unwrap();
        let empty = plan(&copy).await.unwrap();
        assert_eq!((empty.commits, empty.uncommitted), (0, 1));
        assert!(merge(&copy, &empty.from, &empty.to).await.is_err());

        // Straight ahead, beside the user's own work on another file.
        save(&work, "a.txt", "two\n").await;
        save(&work, "é.txt", "new\n").await;
        std::fs::write(project.join("b.txt"), "mine\n").unwrap();
        let first = plan(&copy).await.unwrap();
        assert_eq!((first.into.as_str(), first.commits), ("main", 2));
        let files: Vec<_> = first.files.iter().map(|f| (&*f.path, f.added)).collect();
        assert_eq!(files, [("a.txt", Some(1)), ("é.txt", Some(1))]);
        assert!(first.blocked.is_empty() && first.conflicts.is_empty());
        merge(&copy, &first.from, &first.to).await.unwrap();
        assert_eq!(
            std::fs::read_to_string(project.join("a.txt")).unwrap(),
            "two\n"
        );
        assert_eq!(
            std::fs::read_to_string(project.join("b.txt")).unwrap(),
            "mine\n"
        );
        assert_eq!(plan(&copy).await.unwrap().commits, 0);

        // The user's work on the same file, or a file Git ignores, is in the way.
        save(&work, "b.txt", "two\n").await;
        save(&work, "x.env", "agent\n").await;
        std::fs::write(project.join("x.env"), "secret\n").unwrap();
        let before = state(&project).await;
        let second = plan(&copy).await.unwrap();
        assert_eq!(second.blocked, ["b.txt", "x.env"]);
        let refused = merge(&copy, &second.from, &second.to).await.unwrap_err();
        assert_eq!(refused.to_string(), "moved");
        assert_eq!(state(&project).await, before);
        std::fs::remove_file(project.join("x.env")).unwrap();
        ok(&project, &["checkout", "-q", "b.txt"]).await;

        // The project moved: a real merge. What was agreed to no longer holds.
        save(&project, "c.txt", "mine\n").await;
        let refused = merge(&copy, &second.from, &second.to).await.unwrap_err();
        assert_eq!(refused.to_string(), "moved");
        std::fs::write(project.join("c.txt"), "staged\n").unwrap();
        ok(&project, &["add", "c.txt"]).await;
        let third = plan(&copy).await.unwrap();
        assert_eq!(third.blocked, ["c.txt"]);
        ok(&project, &["reset", "-q", "--hard"]).await;

        // A hook that refuses leaves nothing behind.
        let hook = project.join(".git/hooks/pre-merge-commit");
        std::fs::create_dir_all(hook.parent().unwrap()).unwrap();
        std::fs::write(&hook, "#!/bin/sh\nexit 1\n").unwrap();
        let before = state(&project).await;
        assert!(merge(&copy, &third.from, &third.to).await.is_err());
        assert_eq!(state(&project).await, before);
        assert!(!merging(&project).await);
        std::fs::remove_file(hook).unwrap();
        // From the branch alone too, once the copy is archived.
        assert!(worktree::remove(&copy, false, true).await.unwrap());
        merge(&copy, &third.from, &third.to).await.unwrap();
        assert!(project.join("x.env").exists() && project.join("c.txt").exists());
        worktree::bring_back(&mut copy).await.unwrap();

        // Both changed the same line.
        save(&work, "a.txt", "agent\n").await;
        save(&project, "a.txt", "user\n").await;
        let before = state(&project).await;
        let last = plan(&copy).await.unwrap();
        assert_eq!(last.conflicts, ["a.txt"]);
        assert!(merge(&copy, &last.from, &last.to).await.is_err());
        assert_eq!(state(&project).await, before);
        std::fs::remove_dir_all(base).unwrap();
    }

    #[tokio::test]
    async fn an_ignored_file_is_never_replaced_by_a_folder() {
        let base = std::env::temp_dir().join(format!("semper-merge-dir-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let project = base.join("project");
        std::fs::create_dir_all(&project).unwrap();
        ok(&project, &["init", "-q", "-b", "main"]).await;
        ok(&project, &["config", "user.name", "t"]).await;
        ok(&project, &["config", "user.email", "t@example.com"]).await;
        save(&project, ".gitignore", "/notes\n").await;
        let folders = [project.to_str().unwrap().into()];
        let copy = worktree::create(&base.join("copies"), &folders, 1, &Default::default())
            .await
            .unwrap();
        let work = PathBuf::from(&copy.folders[0].to);
        std::fs::create_dir(work.join("notes")).unwrap();
        save(&work, "notes/x.txt", "work\n").await;
        std::fs::write(project.join("notes"), "mine").unwrap();
        assert_eq!(plan(&copy).await.unwrap()[0].blocked, ["notes"]);
        std::fs::remove_file(project.join("notes")).unwrap();
        assert!(plan(&copy).await.unwrap()[0].blocked.is_empty());
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[tokio::test]
    async fn several_repositories_are_merged_together_or_not_at_all() {
        let base = std::env::temp_dir().join(format!("semper-merge-all-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let mut folders = Vec::new();
        for name in ["a", "b", "c"] {
            let folder = base.join(name);
            std::fs::create_dir_all(&folder).unwrap();
            ok(&folder, &["init", "-q", "-b", "main"]).await;
            for (name, value) in [
                ("user.name", "t"),
                ("user.email", "t@example.com"),
                ("core.autocrlf", "false"),
            ] {
                ok(&folder, &["config", name, value]).await;
            }
            save(&folder, "f.txt", "one\n").await;
            save(&folder, "mine.txt", "one\n").await;
            folders.push(folder.to_string_lossy().into_owned());
        }
        let at = |index: usize| PathBuf::from(&folders[index]);
        let copy = worktree::create(&base.join("copies"), &folders, 1, &Default::default())
            .await
            .unwrap();
        let work: Vec<PathBuf> = copy.folders.iter().map(|one| (&one.to).into()).collect();
        let agreed = |plans: &[MergePlan]| -> Vec<(String, String)> {
            let of = |plan: &MergePlan| (plan.from.clone(), plan.to.clone());
            plans.iter().map(of).collect()
        };
        for index in [0, 1] {
            save(&work[index], "f.txt", "two\n").await;
            save(&work[index], "new.txt", "new\n").await;
        }
        // Nothing to bring in the third one, whatever its state.
        ok(&at(2), &["checkout", "-q", "--detach"]).await;
        // The first one goes straight ahead, the second one needs a real merge.
        save(&at(1), "other.txt", "x\n").await;
        std::fs::write(at(0).join("mine.txt"), "staged\n").unwrap();
        ok(&at(0), &["add", "mine.txt"]).await;
        std::fs::write(at(0).join("loose.txt"), "loose\n").unwrap();

        let plans = plan(&copy).await.unwrap();
        let commits: Vec<usize> = plans.iter().map(|plan| plan.commits).collect();
        assert_eq!(commits, [2, 2, 0]);
        let before = [state(&at(0)).await, state(&at(1)).await];

        // Refused in the second one: the first one goes back, with what the user did.
        let hook = at(1).join(".git/hooks/pre-merge-commit");
        std::fs::create_dir_all(hook.parent().unwrap()).unwrap();
        std::fs::write(&hook, "#!/bin/sh\nexit 1\n").unwrap();
        assert!(merge(&copy, &agreed(&plans)).await.is_err());
        assert_eq!([state(&at(0)).await, state(&at(1)).await], before);
        assert_eq!(
            ok(&at(0), &["symbolic-ref", "HEAD"]).await,
            "refs/heads/main"
        );
        assert!(!at(0).join("new.txt").exists());
        assert_eq!(
            std::fs::read_to_string(at(0).join("f.txt")).unwrap(),
            "one\n"
        );
        std::fs::remove_file(hook).unwrap();

        // In the way in the second one: the first one does not move either.
        std::fs::write(at(1).join("f.txt"), "mine\n").unwrap();
        let stuck = plan(&copy).await.unwrap();
        assert_eq!(stuck[1].blocked, ["f.txt"]);
        let refused = merge(&copy, &agreed(&stuck)).await.unwrap_err();
        assert_eq!(refused.to_string(), "moved");
        assert_eq!(state(&at(0)).await, before[0]);
        ok(&at(1), &["checkout", "-q", "f.txt"]).await;

        merge(&copy, &agreed(&plans)).await.unwrap();
        for index in [0, 1] {
            assert!(at(index).join("new.txt").exists());
        }
        assert!(
            ok(&at(0), &["status", "--porcelain"])
                .await
                .contains("M  mine.txt")
        );
        assert!(
            merge(&copy, &agreed(&plan(&copy).await.unwrap()))
                .await
                .is_err()
        );
        std::fs::remove_dir_all(base).unwrap();
    }
}
